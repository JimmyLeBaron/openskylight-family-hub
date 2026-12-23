import { randomUUID } from 'node:crypto'
import { currentMonth, daysInMonth, parseYearMonth, subtractDaysIso, todayIso } from '../shared/dates'
import type { ScriptureMonthDto, ScriptureTrackDto, ScriptureTrackMonthDto, TempleMonthDto } from '../shared/types'
import type { FamilyHubClient } from './familyHubClient'
import type { FamilyHubStore, ScriptureTrackRow, TempleCacheRow } from './store'

const DEFAULT_FAMILY_TRACK_ID = 'family-study'
const DEFAULT_FAMILY_TRACK_COLOR = '#12A594'
const DEFAULT_MEMBER_COLOR = '#0091FF'

interface TempleMonthApiResponse {
  month: string
  opted_in: boolean
  my_target: number | null
  my_completed: number
  last_month_target: number | null
  pooled_target: number | null
  pooled_completed: number | null
}

export function computeStreak(loggedDates: ReadonlySet<string>, today: string): number {
  let cursor = today
  if (!loggedDates.has(today)) {
    cursor = subtractDaysIso(today, 1)
  }
  let streak = 0
  while (loggedDates.has(cursor)) {
    streak += 1
    cursor = subtractDaysIso(cursor, 1)
  }
  return streak
}

function toTrackDto(row: ScriptureTrackRow, peopleColors: ReadonlyMap<string, string>): ScriptureTrackDto {
  const liveColor = row.personId ? peopleColors.get(row.personId) : undefined
  return {
    id: row.id,
    label: row.label,
    personId: row.personId ?? null,
    color: liveColor ?? row.color,
    sortOrder: row.sortOrder,
    active: row.active
  }
}

function cacheRowToDto(row: TempleCacheRow, opts: { connected: boolean; offline?: boolean }): TempleMonthDto {
  return {
    month: row.month,
    connected: opts.connected,
    optedIn: row.optedIn,
    myTarget: row.myTarget ?? null,
    myCompleted: row.myCompleted,
    lastMonthTarget: row.lastMonthTarget ?? null,
    pooledTarget: row.pooledTarget ?? null,
    pooledCompleted: row.pooledCompleted ?? null,
    syncedAt: row.syncedAt,
    ...(opts.offline ? { offline: true } : {})
  }
}

export function createGoalsModule(deps: {
  store: FamilyHubStore
  hub: FamilyHubClient
  getPeople: () => { id: string; color: string }[]
  getTimezone: () => string | undefined
}) {
  const { store, hub, getPeople, getTimezone } = deps

  function upsertTempleCache(api: TempleMonthApiResponse): TempleCacheRow {
    const row: TempleCacheRow = {
      month: api.month,
      optedIn: api.opted_in,
      myTarget: api.my_target,
      myCompleted: api.my_completed,
      lastMonthTarget: api.last_month_target,
      pooledTarget: api.pooled_target,
      pooledCompleted: api.pooled_completed,
      syncedAt: new Date().toISOString()
    }
    store.data.templeCache[api.month] = row
    store.save()
    return row
  }

  async function getTempleMonth(month: string): Promise<TempleMonthDto> {
    if (!hub.getCredentials()) {
      return {
        month,
        connected: false,
        optedIn: false,
        myTarget: null,
        myCompleted: 0,
        lastMonthTarget: null,
        pooledTarget: null,
        pooledCompleted: null,
        syncedAt: null
      }
    }

    try {
      const api = await hub.request<TempleMonthApiResponse>(`/api/v1/temple/months/${encodeURIComponent(month)}`)
      const saved = upsertTempleCache(api)
      hub.markSyncResult(true)
      return cacheRowToDto(saved, { connected: true })
    } catch (err) {
      hub.markSyncResult(false, err instanceof Error ? err.message : 'Unable to sync temple goal')
      const cached = store.data.templeCache[month]
      if (cached) return cacheRowToDto(cached, { connected: true, offline: true })
      throw err
    }
  }

  async function setTempleGoal(month: string, targetCount: number): Promise<TempleMonthDto> {
    const api = await hub.request<TempleMonthApiResponse>(`/api/v1/temple/months/${encodeURIComponent(month)}/goal`, {
      method: 'PUT',
      body: JSON.stringify({ target_count: targetCount })
    })
    const saved = upsertTempleCache(api)
    hub.markSyncResult(true)
    return cacheRowToDto(saved, { connected: true })
  }

  async function adjustTempleCount(month: string, delta: 1 | -1): Promise<TempleMonthDto> {
    const api = await hub.request<TempleMonthApiResponse>(
      `/api/v1/temple/months/${encodeURIComponent(month)}/adjust`,
      {
        method: 'POST',
        body: JSON.stringify({ delta })
      }
    )
    const saved = upsertTempleCache(api)
    hub.markSyncResult(true)
    return cacheRowToDto(saved, { connected: true })
  }

  async function syncCurrentMonth(): Promise<boolean> {
    if (!hub.getCredentials()) return false
    const month = currentMonth(getTimezone())
    const before = store.data.templeCache[month]
    const api = await hub.request<TempleMonthApiResponse>(`/api/v1/temple/months/${encodeURIComponent(month)}`)
    upsertTempleCache(api)
    hub.markSyncResult(true)

    if (!before) return true
    return (
      before.optedIn !== api.opted_in ||
      (before.myTarget ?? null) !== api.my_target ||
      before.myCompleted !== api.my_completed ||
      (before.lastMonthTarget ?? null) !== api.last_month_target ||
      (before.pooledTarget ?? null) !== api.pooled_target ||
      (before.pooledCompleted ?? null) !== api.pooled_completed
    )
  }

  function ensureDefaultTrack(): void {
    if (store.data.scriptureTracks.length > 0) return
    store.data.scriptureTracks.push({
      id: DEFAULT_FAMILY_TRACK_ID,
      label: 'Family Study',
      personId: null,
      color: DEFAULT_FAMILY_TRACK_COLOR,
      sortOrder: 0,
      active: true,
      createdAt: new Date().toISOString()
    })
    store.save()
  }

  function getPeopleColorMap(): Map<string, string> {
    return new Map(getPeople().map((p) => [p.id, p.color]))
  }

  function sortTracks(tracks: ScriptureTrackRow[]): ScriptureTrackRow[] {
    return [...tracks].sort((a, b) =>
      a.sortOrder !== b.sortOrder ? a.sortOrder - b.sortOrder : a.createdAt.localeCompare(b.createdAt)
    )
  }

  function listScriptureTracks(): ScriptureTrackDto[] {
    ensureDefaultTrack()
    const peopleColors = getPeopleColorMap()
    return sortTracks(store.data.scriptureTracks).map((r) => toTrackDto(r, peopleColors))
  }

  function getScriptureMonth(month: string): ScriptureMonthDto {
    ensureDefaultTrack()
    if (!parseYearMonth(month)) {
      throw new Error('Invalid month format (expected YYYY-MM)')
    }
    const dim = daysInMonth(month)
    const startIso = `${month}-01`
    const endIso = `${month}-${String(dim).padStart(2, '0')}`
    const today = todayIso(getTimezone())

    const activeTracks = sortTracks(store.data.scriptureTracks.filter((t) => t.active))
    const logsByTrack = new Map<string, Set<string>>()
    const monthByTrack = new Map<string, string[]>()

    for (const log of store.data.scriptureLogs) {
      let set = logsByTrack.get(log.trackId)
      if (!set) {
        set = new Set<string>()
        logsByTrack.set(log.trackId, set)
      }
      set.add(log.dateIso)
      if (log.dateIso >= startIso && log.dateIso <= endIso) {
        const list = monthByTrack.get(log.trackId) ?? []
        list.push(log.dateIso)
        monthByTrack.set(log.trackId, list)
      }
    }

    const peopleColors = getPeopleColorMap()
    const tracks: ScriptureTrackMonthDto[] = activeTracks.map((t) => {
      const dates = (monthByTrack.get(t.id) ?? []).sort()
      const allDates = logsByTrack.get(t.id) ?? new Set<string>()
      return {
        ...toTrackDto(t, peopleColors),
        dates,
        monthCount: dates.length,
        streak: computeStreak(allDates, today),
        completedToday: allDates.has(today)
      }
    })

    return { month, today, daysInMonth: dim, tracks }
  }

  function createScriptureTrack(input: {
    label: string
    personId?: string | null
    color?: string
  }): ScriptureTrackDto {
    ensureDefaultTrack()
    const label = input.label.trim()
    if (!label) throw new Error('Track label is required')

    const personId = input.personId ?? null
    const peopleColors = getPeopleColorMap()
    let color = input.color
    if (personId) {
      color = peopleColors.get(personId) ?? color ?? DEFAULT_MEMBER_COLOR
    }
    if (!color) color = DEFAULT_FAMILY_TRACK_COLOR

    const maxSort = store.data.scriptureTracks.reduce((max, r) => Math.max(max, r.sortOrder), -1)
    const row: ScriptureTrackRow = {
      id: randomUUID(),
      label,
      personId,
      color,
      sortOrder: maxSort + 1,
      active: true,
      createdAt: new Date().toISOString()
    }
    store.data.scriptureTracks.push(row)
    store.save()
    return toTrackDto(row, peopleColors)
  }

  function updateScriptureTrack(input: {
    id: string
    label?: string
    color?: string
    active?: boolean
    sortOrder?: number
  }): ScriptureTrackDto {
    const existing = store.data.scriptureTracks.find((t) => t.id === input.id)
    if (!existing) throw new Error('Scripture track not found')

    if (input.label !== undefined) {
      const trimmed = input.label.trim()
      if (!trimmed) throw new Error('Track label cannot be empty')
      existing.label = trimmed
    }
    if (input.color !== undefined) existing.color = input.color
    if (input.active !== undefined) existing.active = input.active
    if (input.sortOrder !== undefined) existing.sortOrder = input.sortOrder

    store.save()
    return toTrackDto(existing, getPeopleColorMap())
  }

  function deleteScriptureTrack(id: string): void {
    const idx = store.data.scriptureTracks.findIndex((t) => t.id === id)
    if (idx === -1) throw new Error('Scripture track not found')
    store.data.scriptureTracks.splice(idx, 1)
    store.data.scriptureLogs = store.data.scriptureLogs.filter((l) => l.trackId !== id)
    store.save()
  }

  function toggleScriptureLog(trackId: string, date: string): { completed: boolean } {
    const today = todayIso(getTimezone())
    if (date > today) throw new Error('Cannot log future dates')
    const track = store.data.scriptureTracks.find((t) => t.id === trackId)
    if (!track) throw new Error('Scripture track not found')

    const existingIdx = store.data.scriptureLogs.findIndex((l) => l.trackId === trackId && l.dateIso === date)
    if (existingIdx !== -1) {
      store.data.scriptureLogs.splice(existingIdx, 1)
      store.save()
      return { completed: false }
    }

    store.data.scriptureLogs.push({ trackId, dateIso: date, completedAt: new Date().toISOString() })
    store.save()
    return { completed: true }
  }

  return {
    getTempleMonth,
    setTempleGoal,
    adjustTempleCount,
    syncCurrentMonth,
    listScriptureTracks,
    getScriptureMonth,
    createScriptureTrack,
    updateScriptureTrack,
    deleteScriptureTrack,
    toggleScriptureLog
  }
}
