import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { resolve, sep } from 'node:path'
import type {
  BargainCreateInput,
  BargainFeedDto,
  BargainMode,
  BargainPhotoDto,
  BargainPostDto,
  BargainUpdateInput
} from '../shared/types'
import type { ExtensionMainContext, FamilyHubClient } from './familyHubClient'
import type { BargainRow, FamilyHubStore } from './store'

const MAX_MEDIA_BYTES = 1_572_864
const DEFAULT_EXPIRY_DAYS = 14
const LOCAL_HOUSEHOLD_ID = 'local'

const MIME_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/webp': 'webp',
  'image/jpeg': 'jpg'
}

function normalizeMime(raw: string): string {
  return raw.split(';', 1)[0].trim().toLowerCase()
}

function parseDataUrl(dataUrl: string): { mimeType: string; buffer: Buffer; ext: string } {
  const match = dataUrl.match(/^data:([^,]+);base64,(.+)$/s)
  if (!match) throw new Error('Invalid photo data URL')
  const mimeType = normalizeMime(match[1])
  const ext = MIME_EXT[mimeType]
  if (!ext) throw new Error(`Unsupported photo format: ${mimeType}`)
  const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64')
  if (buffer.length === 0 || buffer.length > MAX_MEDIA_BYTES) {
    throw new Error('Photo must be between 1 byte and 1.5 MB')
  }
  return { mimeType, buffer, ext }
}

function cleanOpt(val: string | null | undefined): string | null {
  if (val === undefined || val === null) return null
  const t = val.trim()
  return t.length > 0 ? t : null
}

function defaultExpiresAt(): string {
  return new Date(Date.now() + DEFAULT_EXPIRY_DAYS * 86_400_000).toISOString()
}

function normalizeExpiresAt(isOngoing: boolean, raw: string | null | undefined, fallbackDefault = true): string | null {
  if (isOngoing) return null
  const text = cleanOpt(raw)
  if (!text) return fallbackDefault ? defaultExpiresAt() : null
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return `${text}T23:59:59Z`
  const ms = Date.parse(text)
  if (Number.isNaN(ms)) throw new Error('Invalid expiration date')
  return new Date(ms).toISOString()
}

function isRowExpired(row: { isOngoing: boolean; expiresAt: string | null; endedAt: string | null }, nowMs: number): boolean {
  if (row.endedAt) return true
  if (row.isOngoing) return false
  if (!row.expiresAt) return false
  const ms = Date.parse(row.expiresAt)
  return !Number.isNaN(ms) && ms < nowMs
}

function validateModeFields(
  mode: BargainMode,
  itemName: string | null,
  storeName: string | null,
  price: string | null,
  bodyText: string | null
): void {
  if (mode === 'structured') {
    if (!itemName || !storeName || !price) {
      throw new Error('Structured deals require an item name, store, and price')
    }
  } else if (!bodyText) {
    throw new Error('Quick notes require a message')
  }
}

function rowToDto(row: BargainRow, nowMs: number): BargainPostDto {
  const expired = isRowExpired(row, nowMs)
  return {
    id: row.id,
    householdId: row.householdId,
    householdName: row.householdName,
    isMine: row.isMine,
    mode: row.mode,
    itemName: row.itemName ?? null,
    store: row.store ?? null,
    price: row.price ?? null,
    couponCode: row.couponCode ?? null,
    notes: row.notes ?? null,
    bodyText: row.bodyText ?? null,
    photoMime: row.photoMime ?? null,
    hasPhoto: Boolean(row.hasPhoto || row.photoFile),
    isOngoing: Boolean(row.isOngoing),
    expiresAt: row.expiresAt ?? null,
    endedAt: row.endedAt ?? null,
    endedByName: row.endedByName ?? null,
    isExpired: expired,
    isActive: !expired,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  }
}

function computeStores(rows: { store: string | null; createdAt: string }[]): string[] {
  const map = new Map<string, { count: number; latest: string; display: string }>()
  for (const r of rows) {
    const s = cleanOpt(r.store)
    if (!s) continue
    const key = s.toLowerCase()
    const prev = map.get(key)
    if (!prev) {
      map.set(key, { count: 1, latest: r.createdAt, display: s })
    } else {
      map.set(key, {
        count: prev.count + 1,
        latest: r.createdAt > prev.latest ? r.createdAt : prev.latest,
        display: prev.display
      })
    }
  }
  return Array.from(map.values())
    .sort((a, b) => (a.latest === b.latest ? b.count - a.count : a.latest < b.latest ? 1 : -1))
    .map((v) => v.display)
}

interface RemoteBargainPostApi {
  id: string
  household_id: string
  household_name: string
  is_mine: boolean
  mode: BargainMode
  item_name: string | null
  store: string | null
  price: string | null
  coupon_code: string | null
  notes: string | null
  body_text: string | null
  photo_mime: string | null
  has_photo: boolean
  is_ongoing: boolean
  expires_at: string | null
  ended_at: string | null
  ended_by_name: string | null
  created_at: string
  updated_at: string
}

interface RemoteBargainListApi {
  posts: RemoteBargainPostApi[]
  stores: string[]
}

export function createBargainsModule(deps: {
  ctx: ExtensionMainContext
  store: FamilyHubStore
  hub: FamilyHubClient
}) {
  const { ctx, store, hub } = deps

  function safeMediaPath(fileName: string): string {
    const root = resolve(store.mediaDir)
    const full = resolve(root, fileName)
    if (!full.startsWith(root + sep)) throw new Error('Invalid media path')
    return full
  }

  function writePhotoFile(fileName: string, buffer: Buffer): void {
    mkdirSync(store.mediaDir, { recursive: true })
    writeFileSync(safeMediaPath(fileName), buffer)
  }

  function readPhotoAsDataUrl(fileName: string, mimeType: string): string | null {
    const full = safeMediaPath(fileName)
    if (!existsSync(full)) return null
    return `data:${mimeType};base64,${readFileSync(full).toString('base64')}`
  }

  function removePhotoFile(fileName: string | null): void {
    if (!fileName) return
    try {
      const full = safeMediaPath(fileName)
      if (existsSync(full)) unlinkSync(full)
    } catch {
      // ignore missing file cleanup
    }
  }

  function localHouseholdName(): string {
    return hub.getStatus().displayName?.trim() || 'Our Family'
  }

  function localHouseholdId(): string {
    return hub.getStatus().householdId || LOCAL_HOUSEHOLD_ID
  }

  function readLocalFeed(offline = false): BargainFeedDto {
    const nowMs = Date.now()
    const rows = store.data.bargains
      .filter((r) => !r.deletedAt)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    return {
      connected: hub.getStatus().connected,
      posts: rows.map((r) => rowToDto(r, nowMs)),
      stores: computeStores(rows),
      ...(offline ? { offline: true } : {})
    }
  }

  async function pushCreate(row: BargainRow): Promise<void> {
    let photoDataUrl: string | undefined
    if (row.photoFile && row.photoMime) {
      const dataUrl = readPhotoAsDataUrl(row.photoFile, row.photoMime)
      if (dataUrl) photoDataUrl = dataUrl
    }
    const res = await hub.request<RemoteBargainPostApi>('/api/v1/bargains/posts', {
      method: 'POST',
      body: JSON.stringify({
        id: row.id,
        mode: row.mode,
        item_name: row.itemName,
        store: row.store,
        price: row.price,
        coupon_code: row.couponCode,
        notes: row.notes,
        body_text: row.bodyText,
        is_ongoing: row.isOngoing,
        expires_at: row.expiresAt,
        photo_data_url: photoDataUrl,
        created_at: row.createdAt
      })
    })
    row.householdId = res.household_id
    row.householdName = res.household_name
    row.isMine = res.is_mine
    row.hasPhoto = res.has_photo
    row.photoMime = res.photo_mime ?? row.photoMime
    row.expiresAt = res.expires_at
    row.updatedAt = res.updated_at
    row.syncStatus = 'synced'
    store.save()
  }

  async function pushUpdate(row: BargainRow): Promise<void> {
    let photoDataUrl: string | undefined
    if (row.photoFile && row.photoMime && row.hasPhoto) {
      const dataUrl = readPhotoAsDataUrl(row.photoFile, row.photoMime)
      if (dataUrl) photoDataUrl = dataUrl
    }
    const res = await hub.request<RemoteBargainPostApi>(`/api/v1/bargains/posts/${encodeURIComponent(row.id)}`, {
      method: 'PUT',
      body: JSON.stringify({
        mode: row.mode,
        item_name: row.itemName,
        store: row.store,
        price: row.price,
        coupon_code: row.couponCode,
        notes: row.notes,
        body_text: row.bodyText,
        is_ongoing: row.isOngoing,
        expires_at: row.expiresAt,
        photo_data_url: photoDataUrl,
        remove_photo: !row.hasPhoto
      })
    })
    row.hasPhoto = res.has_photo
    row.photoMime = res.photo_mime ?? null
    row.expiresAt = res.expires_at
    row.updatedAt = res.updated_at
    row.syncStatus = 'synced'
    store.save()
  }

  async function pushEnd(row: BargainRow): Promise<void> {
    const res = await hub.request<RemoteBargainPostApi>(`/api/v1/bargains/posts/${encodeURIComponent(row.id)}/end`, {
      method: 'POST'
    })
    row.endedAt = res.ended_at
    row.endedByName = res.ended_by_name
    row.updatedAt = res.updated_at
    row.syncStatus = res.is_mine ? 'synced' : 'remote'
    store.save()
  }

  async function pushDelete(row: BargainRow): Promise<void> {
    const creds = hub.getCredentials()
    if (!creds) return
    const res = await ctx.fetch(`${creds.serverUrl}/api/v1/bargains/posts/${encodeURIComponent(row.id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${creds.token}` }
    })
    if (res.ok || res.status === 404) {
      removePhotoFile(row.photoFile)
      store.data.bargains = store.data.bargains.filter((b) => b.id !== row.id)
      store.save()
      return
    }
    throw new Error(`Failed to delete bargain post (HTTP ${res.status})`)
  }

  async function flushPending(): Promise<boolean> {
    if (!hub.getCredentials()) return false
    let changed = false
    for (const row of [...store.data.bargains]) {
      if (row.syncStatus === 'pending' && !row.deletedAt) {
        await pushCreate(row)
        changed = true
      } else if (row.syncStatus === 'pending_update' && !row.deletedAt) {
        await pushUpdate(row)
        changed = true
      } else if (row.syncStatus === 'pending_end' && !row.deletedAt) {
        await pushEnd(row)
        changed = true
      } else if (row.syncStatus === 'pending_delete') {
        await pushDelete(row)
        changed = true
      }
    }
    return changed
  }

  async function pullRemote(): Promise<boolean> {
    if (!hub.getCredentials()) return false
    const feed = await hub.request<RemoteBargainListApi>('/api/v1/bargains/posts')
    const remoteIds = new Set(feed.posts.map((p) => p.id))
    let changed = false

    const existingById = new Map(store.data.bargains.map((r) => [r.id, r]))
    for (const p of feed.posts) {
      const local = existingById.get(p.id)
      if (
        local &&
        (local.syncStatus === 'pending' ||
          local.syncStatus === 'pending_update' ||
          local.syncStatus === 'pending_end' ||
          local.syncStatus === 'pending_delete')
      ) {
        continue
      }
      const nextStatus = p.is_mine ? 'synced' : 'remote'
      if (!local) {
        store.data.bargains.push({
          id: p.id,
          householdId: p.household_id,
          householdName: p.household_name,
          isMine: p.is_mine,
          mode: p.mode,
          itemName: p.item_name,
          store: p.store,
          price: p.price,
          couponCode: p.coupon_code,
          notes: p.notes,
          bodyText: p.body_text,
          photoFile: null,
          photoMime: p.photo_mime,
          hasPhoto: p.has_photo,
          isOngoing: p.is_ongoing,
          expiresAt: p.expires_at,
          endedAt: p.ended_at,
          endedByName: p.ended_by_name,
          createdAt: p.created_at,
          updatedAt: p.updated_at,
          deletedAt: null,
          syncStatus: nextStatus
        })
        changed = true
      } else if (
        local.updatedAt !== p.updated_at ||
        local.householdName !== p.household_name ||
        local.endedAt !== p.ended_at ||
        local.hasPhoto !== p.has_photo ||
        local.syncStatus !== nextStatus
      ) {
        if (!p.has_photo && local.photoFile) removePhotoFile(local.photoFile)
        local.householdId = p.household_id
        local.householdName = p.household_name
        local.isMine = p.is_mine
        local.mode = p.mode
        local.itemName = p.item_name
        local.store = p.store
        local.price = p.price
        local.couponCode = p.coupon_code
        local.notes = p.notes
        local.bodyText = p.body_text
        local.photoFile = p.has_photo ? local.photoFile : null
        local.photoMime = p.photo_mime
        local.hasPhoto = p.has_photo
        local.isOngoing = p.is_ongoing
        local.expiresAt = p.expires_at
        local.endedAt = p.ended_at
        local.endedByName = p.ended_by_name
        local.updatedAt = p.updated_at
        local.syncStatus = nextStatus
        changed = true
      }
    }

    store.data.bargains = store.data.bargains.filter((local) => {
      if ((local.syncStatus === 'synced' || local.syncStatus === 'remote') && !remoteIds.has(local.id)) {
        removePhotoFile(local.photoFile)
        changed = true
        return false
      }
      return true
    })
    if (changed) store.save()
    return changed
  }

  async function sync(): Promise<boolean> {
    if (!hub.getCredentials()) return false
    const pushed = await flushPending()
    const pulled = await pullRemote()
    return pushed || pulled
  }

  async function list(): Promise<BargainFeedDto> {
    if (!hub.getCredentials()) return readLocalFeed(false)
    try {
      await sync()
      return readLocalFeed(false)
    } catch {
      return readLocalFeed(true)
    }
  }

  async function create(input: BargainCreateInput): Promise<BargainPostDto> {
    const itemName = cleanOpt(input.itemName)
    const storeName = cleanOpt(input.store)
    const price = cleanOpt(input.price)
    const couponCode = cleanOpt(input.couponCode)
    const notes = cleanOpt(input.notes)
    const bodyText = cleanOpt(input.bodyText)
    validateModeFields(input.mode, itemName, storeName, price, bodyText)

    const isOngoing = Boolean(input.isOngoing)
    const expiresAt = normalizeExpiresAt(isOngoing, input.expiresAt, true)
    const postId = randomUUID()
    const now = new Date().toISOString()

    let photoFile: string | null = null
    let photoMime: string | null = null
    if (input.photoDataUrl) {
      const parsed = parseDataUrl(input.photoDataUrl)
      photoFile = `bargain-${postId}.${parsed.ext}`
      photoMime = parsed.mimeType
      writePhotoFile(photoFile, parsed.buffer)
    }

    const row: BargainRow = {
      id: postId,
      householdId: localHouseholdId(),
      householdName: localHouseholdName(),
      isMine: true,
      mode: input.mode,
      itemName,
      store: storeName,
      price,
      couponCode,
      notes,
      bodyText,
      photoFile,
      photoMime,
      hasPhoto: Boolean(photoFile),
      isOngoing,
      expiresAt,
      endedAt: null,
      endedByName: null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'pending'
    }
    store.data.bargains.push(row)
    store.save()

    if (hub.getCredentials()) {
      try {
        await pushCreate(row)
      } catch {
        // retry on sync
      }
    }
    return rowToDto(row, Date.now())
  }

  async function update(input: BargainUpdateInput): Promise<BargainPostDto> {
    const existing = store.data.bargains.find((b) => b.id === input.id && !b.deletedAt)
    if (!existing) throw new Error('Bargain post not found')
    if (!existing.isMine) throw new Error('Only the posting household can edit this deal')

    const mode = input.mode ?? existing.mode
    const itemName = input.itemName !== undefined ? cleanOpt(input.itemName) : existing.itemName
    const storeName = input.store !== undefined ? cleanOpt(input.store) : existing.store
    const price = input.price !== undefined ? cleanOpt(input.price) : existing.price
    const couponCode = input.couponCode !== undefined ? cleanOpt(input.couponCode) : existing.couponCode
    const notes = input.notes !== undefined ? cleanOpt(input.notes) : existing.notes
    const bodyText = input.bodyText !== undefined ? cleanOpt(input.bodyText) : existing.bodyText
    validateModeFields(mode, itemName, storeName, price, bodyText)

    const isOngoing = input.isOngoing !== undefined ? input.isOngoing : existing.isOngoing
    const expiresAt = isOngoing
      ? null
      : input.expiresAt !== undefined
        ? normalizeExpiresAt(false, input.expiresAt, true)
        : existing.expiresAt ?? defaultExpiresAt()

    if (input.removePhoto) {
      removePhotoFile(existing.photoFile)
      existing.photoFile = null
      existing.photoMime = null
      existing.hasPhoto = false
    }
    if (input.photoDataUrl) {
      const parsed = parseDataUrl(input.photoDataUrl)
      removePhotoFile(existing.photoFile)
      existing.photoFile = `bargain-${existing.id}-${Date.now()}.${parsed.ext}`
      existing.photoMime = parsed.mimeType
      existing.hasPhoto = true
      writePhotoFile(existing.photoFile, parsed.buffer)
    }

    existing.mode = mode
    existing.itemName = itemName
    existing.store = storeName
    existing.price = price
    existing.couponCode = couponCode
    existing.notes = notes
    existing.bodyText = bodyText
    existing.isOngoing = isOngoing
    existing.expiresAt = expiresAt
    existing.updatedAt = new Date().toISOString()
    existing.syncStatus = existing.syncStatus === 'pending' ? 'pending' : 'pending_update'
    store.save()

    if (hub.getCredentials()) {
      try {
        if (existing.syncStatus === 'pending') await pushCreate(existing)
        else await pushUpdate(existing)
      } catch {
        // retry on sync
      }
    }
    return rowToDto(existing, Date.now())
  }

  async function markEnded(id: string): Promise<BargainPostDto> {
    const existing = store.data.bargains.find((b) => b.id === id && !b.deletedAt)
    if (!existing) throw new Error('Bargain post not found')
    const now = new Date().toISOString()
    existing.endedAt = existing.endedAt ?? now
    existing.endedByName = existing.endedByName ?? localHouseholdName()
    existing.updatedAt = now
    existing.syncStatus = existing.syncStatus === 'pending' ? 'pending' : 'pending_end'
    store.save()

    if (hub.getCredentials()) {
      try {
        if (existing.syncStatus === 'pending') {
          await pushCreate(existing)
          await pushEnd(existing)
        } else {
          await pushEnd(existing)
        }
      } catch {
        // retry on sync
      }
    }
    return rowToDto(existing, Date.now())
  }

  async function deletePost(id: string): Promise<void> {
    const existing = store.data.bargains.find((b) => b.id === id && !b.deletedAt)
    if (!existing) throw new Error('Bargain post not found')
    if (!existing.isMine) throw new Error('Only the posting household can delete this deal')

    if (existing.syncStatus === 'pending' || !hub.getCredentials()) {
      removePhotoFile(existing.photoFile)
      store.data.bargains = store.data.bargains.filter((b) => b.id !== id)
      store.save()
      return
    }

    existing.deletedAt = new Date().toISOString()
    existing.syncStatus = 'pending_delete'
    store.save()

    try {
      await pushDelete(existing)
    } catch {
      // retry on sync
    }
  }

  async function getPhoto(postId: string): Promise<BargainPhotoDto> {
    const row = store.data.bargains.find((b) => b.id === postId && !b.deletedAt)
    if (!row) throw new Error('Bargain post not found')
    if (row.photoFile && row.photoMime) {
      const cached = readPhotoAsDataUrl(row.photoFile, row.photoMime)
      if (cached) return { mimeType: row.photoMime, dataUrl: cached }
    }
    const creds = hub.getCredentials()
    if (!creds || !row.hasPhoto) throw new Error('Photo not available')
    const res = await ctx.fetch(`${creds.serverUrl}/api/v1/bargains/posts/${encodeURIComponent(postId)}/photo`, {
      headers: { Authorization: `Bearer ${creds.token}` }
    })
    if (!res.ok) throw new Error(`Could not load photo (HTTP ${res.status})`)
    const mimeType = normalizeMime(res.headers.get('content-type') || row.photoMime || 'image/jpeg')
    const ext = MIME_EXT[mimeType] ?? 'jpg'
    const buf = Buffer.from(await res.arrayBuffer())
    const fileName = `bargain-remote-${postId}.${ext}`
    writePhotoFile(fileName, buf)
    row.photoFile = fileName
    row.photoMime = mimeType
    store.save()
    return { mimeType, dataUrl: `data:${mimeType};base64,${buf.toString('base64')}` }
  }

  return {
    list,
    create,
    update,
    markEnded,
    deletePost,
    getPhoto,
    sync
  }
}
