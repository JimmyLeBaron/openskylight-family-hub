import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { resolve, sep } from 'node:path'
import { currentMonth, daysInMonth, isValidIsoDate, parseYearMonth, subtractDaysIso, todayIso } from '../shared/dates'
import type {
  ScriptureMonthDto,
  ScriptureTrackDto,
  ScriptureTrackMonthDto,
  SharedScriptureStreakEntryDto,
  SharedScriptureStreaksDto,
  TempleLatestPhotoDto,
  TempleMonthDto
} from '../shared/types'
import type { FamilyHubClient } from './familyHubClient'
import type {
  FamilyHubStore,
  ScriptureTrackRow,
  SharedScriptureCache,
  TempleCacheRow,
  TemplePhotoCache
} from './store'

const DEFAULT_FAMILY_TRACK_ID = 'family-study'
const DEFAULT_FAMILY_TRACK_COLOR = '#12A594'
const DEFAULT_MEMBER_COLOR = '#0091FF'
const TEMPLE_PHOTO_PREFIX = 'temple-latest-'
const MAX_MEDIA_BYTES = 1_572_864
const PHOTO_MIME_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/webp': 'webp',
  'image/jpeg': 'jpg'
}

interface TempleMonthApiResponse {
  month: string
  opted_in: boolean
  my_target: number | null
  my_completed: number
  last_month_target: number | null
  pooled_target: number | null
  pooled_completed: number | null
}

interface TempleLatestPhotoApiResponse {
  opted_in: boolean
  has_photo: boolean
  photo_id: string | null
  mime_type: string | null
  uploaded_at: string | null
  is_mine: boolean
}

function normalizeMime(raw: string): string {
  return raw.split(';', 1)[0].trim().toLowerCase()
}

function parseTempleDataUrl(dataUrl: string): { mimeType: string; buffer: Buffer; ext: string } {
  const match = dataUrl.match(/^data:([^,]+);base64,(.+)$/s)
  if (!match) throw new Error('Invalid photo data URL')
  const mimeType = normalizeMime(match[1])
  const ext = PHOTO_MIME_EXT[mimeType]
  if (!ext) throw new Error(`Unsupported photo format: ${mimeType}`)
  const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64')
  if (buffer.length === 0 || buffer.length > MAX_MEDIA_BYTES) {
    throw new Error('Photo must be between 1 byte and 1.5 MB')
  }
  return { mimeType, buffer, ext }
}

function safePhotoId(raw: string): string {
  return raw.replace(/[^A-Za-z0-9_-]/g, '') || 'photo'
}

interface ScriptureStreaksApiResponse {
  opted_in: boolean
  my_current_streak: number | null
  my_longest_streak: number | null
  entries: {
    household_id: string
    display_name: string
    is_self: boolean
    current_streak: number
    longest_streak: number
    updated_at: string
  }[]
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

export function computeLongestStreak(loggedDates: ReadonlySet<string>): number {
  const sorted = [...loggedDates].filter((d) => isValidIsoDate(d)).sort()
  if (sorted.length === 0) return 0
  let longest = 1
  let current = 1
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1]!
    const cur = sorted[i]!
    if (prev === subtractDaysIso(cur, 1)) {
      current += 1
      if (current > longest) longest = current
    } else {
      current = 1
    }
  }
  return longest
}

export function latestLoggedDate(loggedDates: ReadonlySet<string>): string | null {
  let latest: string | null = null
  for (const d of loggedDates) {
    if (!isValidIsoDate(d)) continue
    if (!latest || d > latest) latest = d
  }
  return latest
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
  onSharedStreakSynced?: () => void
  onTemplePhotoSynced?: () => void
}) {
  const { store, hub, getPeople, getTimezone, onSharedStreakSynced, onTemplePhotoSynced } = deps

  function resolveMediaPath(fileName: string): string {
    const root = resolve(store.mediaDir)
    const full = resolve(root, fileName)
    if (!full.startsWith(root + sep)) {
      throw new Error('Invalid media path')
    }
    return full
  }

  function unlinkOtherTemplePhotos(keepFileName?: string | null): void {
    try {
      mkdirSync(store.mediaDir, { recursive: true })
      for (const entry of readdirSync(store.mediaDir)) {
        if (!entry.startsWith(TEMPLE_PHOTO_PREFIX)) continue
        if (keepFileName && entry === keepFileName) continue
        try {
          unlinkSync(resolveMediaPath(entry))
        } catch {
          // best-effort cleanup
        }
      }
    } catch {
      // ignore
    }
  }

  function writeTemplePhotoFile(photoId: string, mimeType: string, buffer: Buffer): string {
    const ext = PHOTO_MIME_EXT[mimeType] ?? 'jpg'
    const fileName = `${TEMPLE_PHOTO_PREFIX}${safePhotoId(photoId)}.${ext}`
    mkdirSync(store.mediaDir, { recursive: true })
    writeFileSync(resolveMediaPath(fileName), buffer)
    unlinkOtherTemplePhotos(fileName)
    return fileName
  }

  function readTemplePhotoDataUrl(fileName: string | null, mimeType: string | null): string | null {
    if (!fileName || !mimeType) return null
    try {
      const full = resolveMediaPath(fileName)
      if (!existsSync(full)) return null
      const buf = readFileSync(full)
      if (buf.length === 0) return null
      return `data:${mimeType};base64,${buf.toString('base64')}`
    } catch {
      return null
    }
  }

  function emptyTemplePhotoDto(connected: boolean, optedIn: boolean, syncedAt: string | null = null): TempleLatestPhotoDto {
    return {
      connected,
      optedIn,
      hasPhoto: false,
      photoId: null,
      mimeType: null,
      dataUrl: null,
      uploadedAt: null,
      isMine: false,
      syncedAt
    }
  }

  function cacheToTemplePhotoDto(
    cache: TemplePhotoCache,
    opts: { optedIn: boolean; offline?: boolean }
  ): TempleLatestPhotoDto {
    if (!opts.optedIn) {
      return { ...emptyTemplePhotoDto(true, false, cache.syncedAt), ...(opts.offline ? { offline: true } : {}) }
    }
    const dataUrl = cache.hasPhoto ? readTemplePhotoDataUrl(cache.mediaFile, cache.mimeType) : null
    const hasPhoto = Boolean(cache.hasPhoto && dataUrl)
    return {
      connected: true,
      optedIn: true,
      hasPhoto,
      photoId: hasPhoto ? cache.photoId : null,
      mimeType: hasPhoto ? cache.mimeType : null,
      dataUrl,
      uploadedAt: hasPhoto ? cache.uploadedAt : null,
      isMine: hasPhoto ? cache.isMine : false,
      syncedAt: cache.syncedAt,
      ...(opts.offline ? { offline: true } : {})
    }
  }

  function clearTemplePhotoLocal(): void {
    unlinkOtherTemplePhotos(null)
    store.data.templePhotoCache = null
    store.save()
  }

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
    void syncTemplePhoto()
      .then((changed) => {
        if (changed) onTemplePhotoSynced?.()
      })
      .catch(() => {
        // Ignore background photo sync failures
      })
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

  async function applyTemplePhotoMeta(month: string, api: TempleLatestPhotoApiResponse): Promise<TempleLatestPhotoDto> {
    const now = new Date().toISOString()
    if (!api.opted_in) {
      if (month === currentMonth(getTimezone())) {
        clearTemplePhotoLocal()
      }
      return emptyTemplePhotoDto(true, false, now)
    }

    if (!api.has_photo || !api.photo_id) {
      unlinkOtherTemplePhotos(null)
      const cache: TemplePhotoCache = {
        hasPhoto: false,
        photoId: null,
        mimeType: null,
        uploadedAt: null,
        isMine: false,
        mediaFile: null,
        syncedAt: now
      }
      store.data.templePhotoCache = cache
      store.save()
      return emptyTemplePhotoDto(true, true, now)
    }

    const existing = store.data.templePhotoCache
    if (existing && existing.photoId === api.photo_id && existing.mediaFile && existing.mimeType) {
      const existingDataUrl = readTemplePhotoDataUrl(existing.mediaFile, existing.mimeType)
      if (existingDataUrl) {
        const updated: TemplePhotoCache = {
          hasPhoto: true,
          photoId: api.photo_id,
          mimeType: api.mime_type ?? existing.mimeType,
          uploadedAt: api.uploaded_at ?? existing.uploadedAt,
          isMine: api.is_mine,
          mediaFile: existing.mediaFile,
          syncedAt: now
        }
        store.data.templePhotoCache = updated
        store.save()
        return {
          connected: true,
          optedIn: true,
          hasPhoto: true,
          photoId: updated.photoId,
          mimeType: updated.mimeType,
          dataUrl: existingDataUrl,
          uploadedAt: updated.uploadedAt,
          isMine: updated.isMine,
          syncedAt: now
        }
      }
    }

    const bin = await hub.requestBinary(`/api/v1/temple/photo/media?month=${encodeURIComponent(month)}`)
    const mimeType = bin.mimeType || api.mime_type || 'image/jpeg'
    const fileName = writeTemplePhotoFile(api.photo_id, mimeType, bin.buffer)
    const cache: TemplePhotoCache = {
      hasPhoto: true,
      photoId: api.photo_id,
      mimeType,
      uploadedAt: api.uploaded_at,
      isMine: api.is_mine,
      mediaFile: fileName,
      syncedAt: now
    }
    store.data.templePhotoCache = cache
    store.save()
    return {
      connected: true,
      optedIn: true,
      hasPhoto: true,
      photoId: api.photo_id,
      mimeType,
      dataUrl: `data:${mimeType};base64,${bin.buffer.toString('base64')}`,
      uploadedAt: api.uploaded_at,
      isMine: api.is_mine,
      syncedAt: now
    }
  }

  async function getTemplePhoto(month?: string): Promise<TempleLatestPhotoDto> {
    if (!hub.getCredentials()) {
      return emptyTemplePhotoDto(false, false, null)
    }
    const targetMonth = month ?? currentMonth(getTimezone())
    try {
      const api = await hub.request<TempleLatestPhotoApiResponse>(
        `/api/v1/temple/photo?month=${encodeURIComponent(targetMonth)}`
      )
      const dto = await applyTemplePhotoMeta(targetMonth, api)
      hub.markSyncResult(true)
      return dto
    } catch (err) {
      const cachedMonth = store.data.templeCache[targetMonth]
      if (cachedMonth && !cachedMonth.optedIn) {
        return { ...emptyTemplePhotoDto(true, false, cachedMonth.syncedAt), offline: true }
      }
      if (cachedMonth?.optedIn && store.data.templePhotoCache) {
        return cacheToTemplePhotoDto(store.data.templePhotoCache, { optedIn: true, offline: true })
      }
      throw err
    }
  }

  async function uploadTemplePhoto(input: { month?: string; photoDataUrl: string }): Promise<TempleLatestPhotoDto> {
    if (!hub.getCredentials()) throw new Error('Connect to Family Hub in Settings first')
    const targetMonth = input.month ?? currentMonth(getTimezone())
    const parsed = parseTempleDataUrl(input.photoDataUrl)
    const api = await hub.request<TempleLatestPhotoApiResponse>('/api/v1/temple/photo', {
      method: 'PUT',
      body: JSON.stringify({ month: targetMonth, photo_data_url: input.photoDataUrl })
    })
    const photoId = api.photo_id ?? randomUUID()
    const mimeType = api.mime_type ?? parsed.mimeType
    const fileName = writeTemplePhotoFile(photoId, mimeType, parsed.buffer)
    const now = new Date().toISOString()
    store.data.templePhotoCache = {
      hasPhoto: true,
      photoId,
      mimeType,
      uploadedAt: api.uploaded_at ?? now,
      isMine: true,
      mediaFile: fileName,
      syncedAt: now
    }
    store.save()
    hub.markSyncResult(true)
    return {
      connected: true,
      optedIn: true,
      hasPhoto: true,
      photoId,
      mimeType,
      dataUrl: `data:${mimeType};base64,${parsed.buffer.toString('base64')}`,
      uploadedAt: api.uploaded_at ?? now,
      isMine: true,
      syncedAt: now
    }
  }

  async function deleteTemplePhoto(month?: string): Promise<TempleLatestPhotoDto> {
    if (!hub.getCredentials()) throw new Error('Connect to Family Hub in Settings first')
    const targetMonth = month ?? currentMonth(getTimezone())
    await hub.request<TempleLatestPhotoApiResponse>(`/api/v1/temple/photo?month=${encodeURIComponent(targetMonth)}`, {
      method: 'DELETE'
    })
    const now = new Date().toISOString()
    unlinkOtherTemplePhotos(null)
    store.data.templePhotoCache = {
      hasPhoto: false,
      photoId: null,
      mimeType: null,
      uploadedAt: null,
      isMine: false,
      mediaFile: null,
      syncedAt: now
    }
    store.save()
    hub.markSyncResult(true)
    return emptyTemplePhotoDto(true, true, now)
  }

  async function syncTemplePhoto(): Promise<boolean> {
    if (!hub.getCredentials()) return false
    const month = currentMonth(getTimezone())
    const before = store.data.templePhotoCache
    const beforeKey = before
      ? JSON.stringify([before.hasPhoto, before.photoId, before.isMine, before.uploadedAt])
      : null

    const api = await hub.request<TempleLatestPhotoApiResponse>(
      `/api/v1/temple/photo?month=${encodeURIComponent(month)}`
    )
    const dto = await applyTemplePhotoMeta(month, api)
    hub.markSyncResult(true)

    const after = store.data.templePhotoCache
    const afterKey = after
      ? JSON.stringify([after.hasPhoto, after.photoId, after.isMine, after.uploadedAt])
      : null
    return beforeKey !== afterKey || (!before && dto.hasPhoto)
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
    const sharedTrackId = resolveActiveSharedTrackId()
    const tracks: ScriptureTrackMonthDto[] = activeTracks.map((t) => {
      const dates = (monthByTrack.get(t.id) ?? []).sort()
      const allDates = logsByTrack.get(t.id) ?? new Set<string>()
      return {
        ...toTrackDto(t, peopleColors),
        dates,
        monthCount: dates.length,
        streak: computeStreak(allDates, today),
        longestStreak: computeLongestStreak(allDates),
        completedToday: allDates.has(today),
        isShared: t.id === sharedTrackId
      }
    })

    return { month, today, daysInMonth: dim, sharedTrackId, tracks }
  }

  function resolveActiveSharedTrackId(): string | null {
    const id = store.data.sharedScriptureTrackId
    if (!id) return null
    const track = store.data.scriptureTracks.find((t) => t.id === id && t.active)
    if (!track) {
      store.data.sharedScriptureTrackId = null
      store.save()
      return null
    }
    return track.id
  }

  function getTrackLoggedDates(trackId: string): Set<string> {
    const set = new Set<string>()
    for (const log of store.data.scriptureLogs) {
      if (log.trackId === trackId) set.add(log.dateIso)
    }
    return set
  }

  function computeSharedPayload(trackId: string): {
    current_streak: number
    longest_streak: number
    last_completed_date: string | null
    timezone: string | null
  } {
    const tz = getTimezone() ?? null
    const today = todayIso(tz ?? undefined)
    const dates = getTrackLoggedDates(trackId)
    return {
      current_streak: computeStreak(dates, today),
      longest_streak: computeLongestStreak(dates),
      last_completed_date: latestLoggedDate(dates),
      timezone: tz
    }
  }

  function saveSharedCache(api: ScriptureStreaksApiResponse): SharedScriptureCache {
    const entries: SharedScriptureStreakEntryDto[] = api.entries.map((e) => ({
      householdId: e.household_id,
      displayName: e.display_name,
      isSelf: e.is_self,
      currentStreak: e.current_streak,
      longestStreak: e.longest_streak,
      updatedAt: e.updated_at
    }))
    const cache: SharedScriptureCache = {
      optedIn: api.opted_in,
      myCurrentStreak: api.my_current_streak,
      myLongestStreak: api.my_longest_streak,
      entries,
      syncedAt: new Date().toISOString()
    }
    store.data.sharedScriptureCache = cache
    store.save()
    return cache
  }

  function cacheToSharedDto(
    cache: SharedScriptureCache,
    opts: { connected: boolean; offline?: boolean }
  ): SharedScriptureStreaksDto {
    const sharedTrackId = resolveActiveSharedTrackId()
    const sharedTrack = sharedTrackId ? store.data.scriptureTracks.find((t) => t.id === sharedTrackId) : undefined
    let myCurrent = cache.myCurrentStreak
    let myLongest = cache.myLongestStreak
    let entries = cache.entries

    // When displaying offline cache while opted in, patch own row with fresh local counts.
    if (opts.offline && cache.optedIn && sharedTrackId) {
      const local = computeSharedPayload(sharedTrackId)
      myCurrent = local.current_streak
      myLongest = local.longest_streak
      entries = cache.entries.map((e) =>
        e.isSelf ? { ...e, currentStreak: local.current_streak, longestStreak: local.longest_streak } : e
      )
    }

    return {
      connected: opts.connected,
      optedIn: cache.optedIn,
      sharedTrackId,
      sharedTrackLabel: sharedTrack?.label ?? null,
      myCurrentStreak: myCurrent,
      myLongestStreak: myLongest,
      entries,
      syncedAt: cache.syncedAt,
      ...(opts.offline ? { offline: true } : {})
    }
  }

  function patchSelfCache(trackId: string): void {
    const cache = store.data.sharedScriptureCache
    if (!cache || !cache.optedIn) return
    const local = computeSharedPayload(trackId)
    cache.myCurrentStreak = local.current_streak
    cache.myLongestStreak = local.longest_streak
    cache.entries = cache.entries.map((e) =>
      e.isSelf ? { ...e, currentStreak: local.current_streak, longestStreak: local.longest_streak } : e
    )
    store.save()
  }

  function pushSharedStreakInBackground(trackId: string): void {
    if (!hub.getCredentials()) return
    const payload = computeSharedPayload(trackId)
    void hub
      .request<ScriptureStreaksApiResponse>('/api/v1/scripture/streaks/me', {
        method: 'PUT',
        body: JSON.stringify(payload)
      })
      .then((api) => {
        saveSharedCache(api)
        hub.markSyncResult(true)
        onSharedStreakSynced?.()
      })
      .catch(() => {
        // Keep local check-off successful when offline; periodic sync will catch up.
      })
  }

  function deleteSharedStreakInBackground(): void {
    if (!hub.getCredentials()) return
    void hub
      .request<ScriptureStreaksApiResponse>('/api/v1/scripture/streaks/me', { method: 'DELETE' })
      .then((api) => {
        saveSharedCache(api)
        hub.markSyncResult(true)
        onSharedStreakSynced?.()
      })
      .catch(() => {
        // Ignore offline errors; user's opt-out is already persisted locally.
      })
  }

  async function getSharedScriptureStreaks(): Promise<SharedScriptureStreaksDto> {
    if (!hub.getCredentials()) {
      return {
        connected: false,
        optedIn: false,
        sharedTrackId: null,
        sharedTrackLabel: null,
        myCurrentStreak: null,
        myLongestStreak: null,
        entries: [],
        syncedAt: null
      }
    }

    const sharedTrackId = resolveActiveSharedTrackId()
    try {
      const api = sharedTrackId
        ? await hub.request<ScriptureStreaksApiResponse>('/api/v1/scripture/streaks/me', {
            method: 'PUT',
            body: JSON.stringify(computeSharedPayload(sharedTrackId))
          })
        : await hub.request<ScriptureStreaksApiResponse>('/api/v1/scripture/streaks')
      const cache = saveSharedCache(api)
      hub.markSyncResult(true)
      return cacheToSharedDto(cache, { connected: true })
    } catch (err) {
      hub.markSyncResult(false, err instanceof Error ? err.message : 'Unable to sync shared scripture streaks')
      if (store.data.sharedScriptureCache) {
        return cacheToSharedDto(store.data.sharedScriptureCache, { connected: true, offline: true })
      }
      throw err
    }
  }

  async function setSharedScriptureTrack(trackId: string | null): Promise<SharedScriptureStreaksDto> {
    if (!hub.getCredentials()) {
      throw new Error('Connect to Family Hub first')
    }
    ensureDefaultTrack()

    if (trackId === null) {
      const api = await hub.request<ScriptureStreaksApiResponse>('/api/v1/scripture/streaks/me', {
        method: 'DELETE'
      })
      store.data.sharedScriptureTrackId = null
      const cache = saveSharedCache(api)
      hub.markSyncResult(true)
      return cacheToSharedDto(cache, { connected: true })
    }

    const track = store.data.scriptureTracks.find((t) => t.id === trackId && t.active)
    if (!track) {
      throw new Error('Select an active scripture track to share')
    }
    const api = await hub.request<ScriptureStreaksApiResponse>('/api/v1/scripture/streaks/me', {
      method: 'PUT',
      body: JSON.stringify(computeSharedPayload(trackId))
    })
    store.data.sharedScriptureTrackId = trackId
    const cache = saveSharedCache(api)
    hub.markSyncResult(true)
    return cacheToSharedDto(cache, { connected: true })
  }

  async function syncSharedStreaks(): Promise<boolean> {
    if (!hub.getCredentials()) return false
    const before = store.data.sharedScriptureCache
    const beforeKey = before
      ? JSON.stringify({
          optedIn: before.optedIn,
          myCurrentStreak: before.myCurrentStreak,
          myLongestStreak: before.myLongestStreak,
          entries: before.entries.map((e) => [e.householdId, e.displayName, e.currentStreak, e.longestStreak])
        })
      : null

    const sharedTrackId = resolveActiveSharedTrackId()
    const api = sharedTrackId
      ? await hub.request<ScriptureStreaksApiResponse>('/api/v1/scripture/streaks/me', {
          method: 'PUT',
          body: JSON.stringify(computeSharedPayload(sharedTrackId))
        })
      : await hub.request<ScriptureStreaksApiResponse>('/api/v1/scripture/streaks')
    const after = saveSharedCache(api)
    hub.markSyncResult(true)

    const afterKey = JSON.stringify({
      optedIn: after.optedIn,
      myCurrentStreak: after.myCurrentStreak,
      myLongestStreak: after.myLongestStreak,
      entries: after.entries.map((e) => [e.householdId, e.displayName, e.currentStreak, e.longestStreak])
    })
    return beforeKey !== afterKey
  }

  function clearSharedStreakLocal(): void {
    store.data.sharedScriptureTrackId = null
    store.data.sharedScriptureCache = null
    store.save()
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

    let clearedShared = false
    if (input.active === false && store.data.sharedScriptureTrackId === input.id) {
      store.data.sharedScriptureTrackId = null
      store.data.sharedScriptureCache = {
        optedIn: false,
        myCurrentStreak: null,
        myLongestStreak: null,
        entries: [],
        syncedAt: new Date().toISOString()
      }
      clearedShared = true
    }

    store.save()
    if (clearedShared) deleteSharedStreakInBackground()
    return toTrackDto(existing, getPeopleColorMap())
  }

  function deleteScriptureTrack(id: string): void {
    const idx = store.data.scriptureTracks.findIndex((t) => t.id === id)
    if (idx === -1) throw new Error('Scripture track not found')
    store.data.scriptureTracks.splice(idx, 1)
    store.data.scriptureLogs = store.data.scriptureLogs.filter((l) => l.trackId !== id)
    let clearedShared = false
    if (store.data.sharedScriptureTrackId === id) {
      store.data.sharedScriptureTrackId = null
      store.data.sharedScriptureCache = {
        optedIn: false,
        myCurrentStreak: null,
        myLongestStreak: null,
        entries: [],
        syncedAt: new Date().toISOString()
      }
      clearedShared = true
    }
    store.save()
    if (clearedShared) deleteSharedStreakInBackground()
  }

  function toggleScriptureLog(trackId: string, date: string): { completed: boolean } {
    const today = todayIso(getTimezone())
    if (date > today) throw new Error('Cannot log future dates')
    const track = store.data.scriptureTracks.find((t) => t.id === trackId)
    if (!track) throw new Error('Scripture track not found')

    const existingIdx = store.data.scriptureLogs.findIndex((l) => l.trackId === trackId && l.dateIso === date)
    let completed: boolean
    if (existingIdx !== -1) {
      store.data.scriptureLogs.splice(existingIdx, 1)
      completed = false
    } else {
      store.data.scriptureLogs.push({ trackId, dateIso: date, completedAt: new Date().toISOString() })
      completed = true
    }

    if (store.data.sharedScriptureTrackId === trackId) {
      patchSelfCache(trackId)
      pushSharedStreakInBackground(trackId)
    } else {
      store.save()
    }
    return { completed }
  }

  return {
    getTempleMonth,
    setTempleGoal,
    adjustTempleCount,
    syncCurrentMonth,
    getTemplePhoto,
    uploadTemplePhoto,
    deleteTemplePhoto,
    syncTemplePhoto,
    clearTemplePhotoLocal,
    listScriptureTracks,
    getScriptureMonth,
    createScriptureTrack,
    updateScriptureTrack,
    deleteScriptureTrack,
    toggleScriptureLog,
    getSharedScriptureStreaks,
    setSharedScriptureTrack,
    syncSharedStreaks,
    clearSharedStreakLocal
  }
}
