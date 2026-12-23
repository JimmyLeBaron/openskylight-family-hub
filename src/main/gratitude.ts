import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { currentYear } from '../shared/dates'
import type {
  GratitudeCreateInput,
  GratitudeHouseholdDto,
  GratitudeLeafDto,
  GratitudePrivacyDto,
  GratitudeTreeDto
} from '../shared/types'
import type { ExtensionMainContext, FamilyHubClient } from './familyHubClient'
import type { FamilyHubStore, GratitudeLeafRow } from './store'

const MAX_MEDIA_BYTES = 1_572_864
const MAX_VOICE_DURATION_MS = 31_000
const LOCAL_HOUSEHOLD_ID = 'local'
const KEY_SHARE = 'gratitudeShare'
const KEY_PIN_GATE_ADD = 'gratitudePinGateAdd'

const MIME_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/mp4': 'm4a',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav'
}

function normalizeMime(raw: string): string {
  return raw.split(';', 1)[0].trim().toLowerCase()
}

function parseDataUrl(dataUrl: string): { mimeType: string; buffer: Buffer; ext: string } {
  const match = dataUrl.match(/^data:([^,]+);base64,(.+)$/s)
  if (!match) throw new Error('Invalid media data URL')
  const mimeType = normalizeMime(match[1])
  const ext = MIME_EXT[mimeType]
  if (!ext) throw new Error(`Unsupported media format: ${mimeType}`)
  const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64')
  if (buffer.length === 0 || buffer.length > MAX_MEDIA_BYTES) {
    throw new Error('Media file must be between 1 byte and 1.5 MB')
  }
  return { mimeType, buffer, ext }
}

function rowToDto(row: GratitudeLeafRow): GratitudeLeafDto {
  return {
    id: row.id,
    householdId: row.householdId,
    year: row.year,
    authorMemberId: row.authorMemberId ?? null,
    authorName: row.authorName,
    authorColor: row.authorColor,
    kind: row.kind,
    textBody: row.textBody ?? null,
    caption: row.caption ?? null,
    mediaMime: row.mediaMime ?? null,
    hasMedia: Boolean(row.mediaFile || (row.syncStatus === 'remote' && row.mediaMime)),
    durationMs: row.durationMs ?? null,
    createdAt: row.createdAt
  }
}

interface RemoteHouseholdsApi {
  households: {
    household_id: string
    display_name: string
    is_self: boolean
    is_public: boolean
    leaf_count: number
  }[]
}

interface RemoteLeafApi {
  id: string
  household_id: string
  year: number
  author_member_id: string | null
  author_name: string
  author_color: string
  kind: 'text' | 'drawing' | 'voice'
  text_body: string | null
  caption: string | null
  media_mime: string | null
  has_media: boolean
  duration_ms: number | null
  created_at: string
}

interface RemoteTreeApi {
  household_id: string
  display_name: string
  year: number
  is_self: boolean
  years: number[]
  leaves: RemoteLeafApi[]
}

export function createGratitudeModule(deps: {
  ctx: ExtensionMainContext
  store: FamilyHubStore
  hub: FamilyHubClient
  getTimezone: () => string | undefined
}) {
  const { ctx, store, hub, getTimezone } = deps

  function ensureMediaDir(): void {
    mkdirSync(store.mediaDir, { recursive: true })
  }

  function mediaPathFor(fileName: string): string {
    const root = resolve(store.mediaDir)
    const full = resolve(join(root, fileName))
    if (!full.startsWith(root + sep)) throw new Error('Invalid media file path')
    return full
  }

  function safeUnlink(fileName: string | null): void {
    if (!fileName) return
    try {
      const full = mediaPathFor(fileName)
      if (existsSync(full)) unlinkSync(full)
    } catch {
      // ignore missing cleanup error
    }
  }

  function getPrivacy(): GratitudePrivacyDto {
    return {
      shareWithFamily: ctx.settings.get<boolean>(KEY_SHARE, true) !== false,
      pinGateAdd: ctx.settings.get<boolean>(KEY_PIN_GATE_ADD, false) === true
    }
  }

  async function setPrivacy(patch: Partial<GratitudePrivacyDto>): Promise<GratitudePrivacyDto> {
    if (typeof patch.shareWithFamily === 'boolean') {
      ctx.settings.set(KEY_SHARE, patch.shareWithFamily)
    }
    if (typeof patch.pinGateAdd === 'boolean') {
      ctx.settings.set(KEY_PIN_GATE_ADD, patch.pinGateAdd)
    }
    const next = getPrivacy()
    if (typeof patch.shareWithFamily === 'boolean' && hub.getCredentials()) {
      try {
        await hub.request('/api/v1/gratitude/privacy', {
          method: 'PUT',
          body: JSON.stringify({ public: next.shareWithFamily })
        })
      } catch (err) {
        hub.markSyncResult(false, err instanceof Error ? err.message : 'Unable to sync gratitude privacy')
      }
    }
    return next
  }

  function localLeafCount(year: number): number {
    return store.data.gratitudeLeaves.filter(
      (r) => r.householdId === LOCAL_HOUSEHOLD_ID && r.year === year && !r.deletedAt
    ).length
  }

  function localDisplayName(): string {
    return hub.getStatus().displayName?.trim() || 'Our Family'
  }

  function getLocalYears(): number[] {
    const set = new Set<number>([currentYear(getTimezone())])
    for (const r of store.data.gratitudeLeaves) {
      if (r.householdId === LOCAL_HOUSEHOLD_ID && !r.deletedAt) set.add(r.year)
    }
    return Array.from(set).sort((a, b) => b - a)
  }

  function readCachedRemoteHouseholds(): GratitudeHouseholdDto[] {
    return store.data.gratitudeRemoteHouseholds
      .filter((r) => !r.isSelf)
      .map((r) => ({
        householdId: r.householdId,
        displayName: r.displayName,
        isSelf: false,
        leafCount: r.leafCount
      }))
      .sort((a, b) => a.displayName.localeCompare(b.displayName))
  }

  async function refreshRemoteHouseholds(year: number): Promise<boolean> {
    if (!hub.getCredentials()) return false
    const api = await hub.request<RemoteHouseholdsApi>(`/api/v1/gratitude/households?year=${year}`)
    const now = new Date().toISOString()
    const before = readCachedRemoteHouseholds()
    store.data.gratitudeRemoteHouseholds = api.households.map((hh) => ({
      householdId: hh.household_id,
      displayName: hh.display_name,
      isSelf: hh.is_self,
      leafCount: hh.leaf_count,
      syncedAt: now
    }))
    store.save()
    const after = readCachedRemoteHouseholds()
    return JSON.stringify(before) !== JSON.stringify(after)
  }

  async function listHouseholds(year: number): Promise<GratitudeHouseholdDto[]> {
    const own: GratitudeHouseholdDto = {
      householdId: LOCAL_HOUSEHOLD_ID,
      displayName: localDisplayName(),
      isSelf: true,
      leafCount: localLeafCount(year)
    }
    if (!hub.getCredentials()) return [own]
    try {
      await refreshRemoteHouseholds(year)
      hub.markSyncResult(true)
    } catch (err) {
      hub.markSyncResult(false, err instanceof Error ? err.message : 'Gratitude sync failed')
    }
    return [own, ...readCachedRemoteHouseholds()]
  }

  async function getTree(input: { householdId?: string | null; year: number }): Promise<GratitudeTreeDto> {
    const targetId = input.householdId?.trim() || LOCAL_HOUSEHOLD_ID
    const creds = hub.getCredentials()
    const isLocal = targetId === LOCAL_HOUSEHOLD_ID || (creds?.householdId && targetId === creds.householdId)

    if (isLocal) {
      const rows = store.data.gratitudeLeaves
        .filter((r) => r.householdId === LOCAL_HOUSEHOLD_ID && r.year === input.year && !r.deletedAt)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      const years = Array.from(new Set([...getLocalYears(), input.year])).sort((a, b) => b - a)
      return {
        householdId: LOCAL_HOUSEHOLD_ID,
        displayName: localDisplayName(),
        year: input.year,
        isSelf: true,
        years,
        leaves: rows.map(rowToDto)
      }
    }

    try {
      const api = await hub.request<RemoteTreeApi>(
        `/api/v1/gratitude/trees/${encodeURIComponent(targetId)}?year=${input.year}`
      )
      const incomingIds = new Set(api.leaves.map((l) => l.id))
      const existingById = new Map(store.data.gratitudeLeaves.map((r) => [r.id, r]))

      for (const leaf of api.leaves) {
        const prev = existingById.get(leaf.id)
        if (prev) {
          prev.authorName = leaf.author_name
          prev.authorColor = leaf.author_color
          prev.textBody = leaf.text_body
          prev.caption = leaf.caption
          prev.mediaMime = leaf.media_mime
          prev.durationMs = leaf.duration_ms
          prev.deletedAt = null
          prev.syncStatus = 'remote'
        } else {
          store.data.gratitudeLeaves.push({
            id: leaf.id,
            householdId: targetId,
            year: leaf.year,
            authorMemberId: leaf.author_member_id,
            authorName: leaf.author_name,
            authorColor: leaf.author_color,
            kind: leaf.kind,
            textBody: leaf.text_body,
            caption: leaf.caption,
            mediaFile: null,
            mediaMime: leaf.media_mime,
            durationMs: leaf.duration_ms,
            createdAt: leaf.created_at,
            deletedAt: null,
            syncStatus: 'remote'
          })
        }
      }

      store.data.gratitudeLeaves = store.data.gratitudeLeaves.filter((r) => {
        if (r.householdId === targetId && r.year === input.year && !incomingIds.has(r.id)) {
          safeUnlink(r.mediaFile)
          return false
        }
        return true
      })
      store.save()

      const cached = store.data.gratitudeLeaves
        .filter((r) => r.householdId === targetId && r.year === input.year && !r.deletedAt)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))

      hub.markSyncResult(true)
      return {
        householdId: api.household_id,
        displayName: api.display_name,
        year: api.year,
        isSelf: false,
        years: api.years,
        leaves: cached.map(rowToDto)
      }
    } catch (err) {
      hub.markSyncResult(false, err instanceof Error ? err.message : 'Unable to fetch remote tree')
      const cached = store.data.gratitudeLeaves
        .filter((r) => r.householdId === targetId && r.year === input.year && !r.deletedAt)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      const hh = store.data.gratitudeRemoteHouseholds.find((h) => h.householdId === targetId)
      if (cached.length > 0 || hh) {
        return {
          householdId: targetId,
          displayName: hh?.displayName ?? 'Family Tree',
          year: input.year,
          isSelf: false,
          years: Array.from(new Set([currentYear(getTimezone()), input.year])).sort((a, b) => b - a),
          leaves: cached.map(rowToDto),
          offline: true
        }
      }
      throw err
    }
  }

  async function pushLeaf(row: GratitudeLeafRow): Promise<void> {
    let mediaBase64: string | null = null
    if (row.mediaFile) {
      const full = mediaPathFor(row.mediaFile)
      if (!existsSync(full)) return
      mediaBase64 = readFileSync(full).toString('base64')
    }
    await hub.request('/api/v1/gratitude/leaves', {
      method: 'POST',
      body: JSON.stringify({
        id: row.id,
        year: row.year,
        author_member_id: row.authorMemberId,
        author_name: row.authorName,
        author_color: row.authorColor,
        kind: row.kind,
        text_body: row.textBody,
        caption: row.caption,
        media_base64: mediaBase64,
        media_mime: row.mediaMime,
        duration_ms: row.durationMs,
        created_at: row.createdAt
      })
    })
    row.syncStatus = 'synced'
    store.save()
  }

  async function createLeaf(input: GratitudeCreateInput): Promise<GratitudeLeafDto> {
    const authorName = input.authorName.trim()
    if (!authorName) throw new Error('Author name is required')
    const textBody = input.textBody?.trim() || null
    const caption = input.caption?.trim() || null

    if (input.kind === 'text' && !textBody) throw new Error('Please write a gratitude message')
    if ((input.kind === 'drawing' || input.kind === 'voice') && !input.mediaDataUrl) {
      throw new Error('Drawing or voice recording is required')
    }
    if (input.kind === 'voice' && (input.durationMs ?? 0) > MAX_VOICE_DURATION_MS) {
      throw new Error('Voice recordings are capped at 30 seconds')
    }

    const id = randomUUID()
    let mediaFile: string | null = null
    let mediaMime: string | null = null

    if ((input.kind === 'drawing' || input.kind === 'voice') && input.mediaDataUrl) {
      const parsed = parseDataUrl(input.mediaDataUrl)
      ensureMediaDir()
      mediaFile = `${id}.${parsed.ext}`
      writeFileSync(mediaPathFor(mediaFile), parsed.buffer)
      mediaMime = parsed.mimeType
    }

    const row: GratitudeLeafRow = {
      id,
      householdId: LOCAL_HOUSEHOLD_ID,
      year: input.year,
      authorMemberId: input.authorMemberId ?? null,
      authorName,
      authorColor: input.authorColor,
      kind: input.kind,
      textBody: input.kind === 'text' ? textBody : null,
      caption: input.kind !== 'text' ? caption : null,
      mediaFile,
      mediaMime,
      durationMs: input.kind === 'voice' ? (input.durationMs ?? null) : null,
      createdAt: new Date().toISOString(),
      deletedAt: null,
      syncStatus: 'pending'
    }
    store.data.gratitudeLeaves.push(row)
    store.save()

    if (hub.getCredentials() && getPrivacy().shareWithFamily) {
      try {
        await pushLeaf(row)
        hub.markSyncResult(true)
      } catch (err) {
        hub.markSyncResult(false, err instanceof Error ? err.message : 'Unable to upload leaf')
      }
    }

    return rowToDto(row)
  }

  async function deleteLeaf(id: string): Promise<void> {
    const row = store.data.gratitudeLeaves.find((r) => r.id === id)
    if (!row) throw new Error('Leaf not found')
    if (row.householdId !== LOCAL_HOUSEHOLD_ID) {
      throw new Error('Only your own household leaves can be deleted')
    }

    safeUnlink(row.mediaFile)
    row.deletedAt = new Date().toISOString()
    row.mediaFile = null
    row.syncStatus = 'pending_delete'
    store.save()

    const creds = hub.getCredentials()
    if (creds) {
      try {
        const res = await ctx.fetch(`${creds.serverUrl}/api/v1/gratitude/leaves/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${creds.token}` }
        })
        if (res.ok || res.status === 404) {
          store.data.gratitudeLeaves = store.data.gratitudeLeaves.filter((r) => r.id !== id)
          store.save()
          hub.markSyncResult(true)
        }
      } catch (err) {
        hub.markSyncResult(false, err instanceof Error ? err.message : 'Delete sync pending')
      }
    }
  }

  async function getMedia(leafId: string): Promise<{ mimeType: string; dataUrl: string }> {
    const row = store.data.gratitudeLeaves.find((r) => r.id === leafId && !r.deletedAt)
    if (!row) throw new Error('Media not found')

    if (row.mediaFile) {
      const full = mediaPathFor(row.mediaFile)
      if (existsSync(full)) {
        const buf = readFileSync(full)
        const mimeType = row.mediaMime || 'application/octet-stream'
        return { mimeType, dataUrl: `data:${mimeType};base64,${buf.toString('base64')}` }
      }
    }

    const creds = hub.getCredentials()
    if (!creds) throw new Error('Media file unavailable offline')

    const res = await ctx.fetch(`${creds.serverUrl}/api/v1/gratitude/leaves/${encodeURIComponent(leafId)}/media`, {
      headers: { Authorization: `Bearer ${creds.token}` }
    })
    if (!res.ok) throw new Error('Could not load media')

    const mimeType = normalizeMime(res.headers.get('content-type') || row.mediaMime || 'application/octet-stream')
    const ext = MIME_EXT[mimeType] ?? 'bin'
    const buffer = Buffer.from(await res.arrayBuffer())
    ensureMediaDir()
    const fileName = `${leafId}.${ext}`
    writeFileSync(mediaPathFor(fileName), buffer)
    row.mediaFile = fileName
    row.mediaMime = mimeType
    store.save()
    return { mimeType, dataUrl: `data:${mimeType};base64,${buffer.toString('base64')}` }
  }

  async function sync(): Promise<boolean> {
    const creds = hub.getCredentials()
    if (!creds) return false
    let changed = false

    const sharing = getPrivacy().shareWithFamily
    try {
      await hub.request('/api/v1/gratitude/privacy', {
        method: 'PUT',
        body: JSON.stringify({ public: sharing })
      })
    } catch {
      // ignore transient error
    }

    const pendingDeletes = store.data.gratitudeLeaves.filter((r) => r.syncStatus === 'pending_delete')
    for (const row of pendingDeletes) {
      try {
        const res = await ctx.fetch(`${creds.serverUrl}/api/v1/gratitude/leaves/${encodeURIComponent(row.id)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${creds.token}` }
        })
        if (res.ok || res.status === 404) {
          store.data.gratitudeLeaves = store.data.gratitudeLeaves.filter((r) => r.id !== row.id)
          store.save()
          changed = true
        }
      } catch {
        // retry later
      }
    }

    if (sharing) {
      const pending = store.data.gratitudeLeaves.filter(
        (r) => r.householdId === LOCAL_HOUSEHOLD_ID && r.syncStatus === 'pending' && !r.deletedAt
      )
      for (const row of pending) {
        try {
          await pushLeaf(row)
          changed = true
        } catch {
          // retry later
        }
      }
    }

    try {
      const hhChanged = await refreshRemoteHouseholds(currentYear(getTimezone()))
      changed = changed || hhChanged
      hub.markSyncResult(true)
    } catch (err) {
      hub.markSyncResult(false, err instanceof Error ? err.message : 'Gratitude sync failed')
    }

    return changed
  }

  return {
    listHouseholds,
    getTree,
    createLeaf,
    deleteLeaf,
    getMedia,
    getPrivacy,
    setPrivacy,
    sync
  }
}
