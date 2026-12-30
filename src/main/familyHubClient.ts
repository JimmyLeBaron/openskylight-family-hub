import type { FamilyHubStatusDto, PersonDto } from '../shared/types'
import type { FamilyHubStore } from './store'

export interface ExtensionMainContext {
  id: string
  dataDir: string
  settings: {
    get<T = unknown>(key: string, fallback?: T): T | undefined
    set(key: string, value: unknown): void
    getAll(): Record<string, unknown>
  }
  secrets: {
    get(key: string): string | null
    set(key: string, value: string): void
    delete(key: string): void
  }
  ipc: {
    handle(
      method: string,
      handler: (payload: unknown) => Promise<unknown> | unknown,
      opts?: { companion?: boolean }
    ): void
  }
  people: {
    list(): PersonDto[]
  }
  hostSettings: {
    getAll(): { timezone?: string } & Record<string, unknown>
  }
  fetch: typeof fetch
  broadcast: () => void
  log: (...args: unknown[]) => void
}

const KEY_SERVER_URL = 'serverUrl'
const KEY_GROUP_NAME = 'groupName'
const KEY_HOUSEHOLD_ID = 'householdId'
const KEY_DISPLAY_NAME = 'displayName'
const KEY_LAST_SYNC_AT = 'lastSyncAt'
const KEY_LAST_SYNC_ERROR = 'lastSyncError'
const SECRET_TOKEN = 'token'

export function normalizeServerUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '')
}

interface JoinApiResponse {
  household_id: string
  group_id: string
  group_name: string
  display_name: string
  token: string
}

interface ProfileApiResponse {
  household_id: string
  group_id: string
  group_name: string
  display_name: string
}

export interface FamilyHubCredentials {
  serverUrl: string
  token: string
  householdId: string | null
  groupName: string | null
  displayName: string | null
}

export function createFamilyHubClient(ctx: ExtensionMainContext, store: FamilyHubStore) {
  let lastSyncedAt: string | null = (ctx.settings.get<string | null>(KEY_LAST_SYNC_AT) ?? null) || null
  let lastError: string | null = (ctx.settings.get<string | null>(KEY_LAST_SYNC_ERROR) ?? null) || null

  function getCredentials(): FamilyHubCredentials | null {
    const token = ctx.secrets.get(SECRET_TOKEN)
    if (!token) return null
    const serverUrl = ctx.settings.get<string>(KEY_SERVER_URL, '') ?? ''
    if (!serverUrl.trim()) return null
    return {
      serverUrl: normalizeServerUrl(serverUrl),
      token,
      householdId: ctx.settings.get<string | null>(KEY_HOUSEHOLD_ID, null) ?? null,
      groupName: ctx.settings.get<string | null>(KEY_GROUP_NAME, null) ?? null,
      displayName: ctx.settings.get<string | null>(KEY_DISPLAY_NAME, null) ?? null
    }
  }

  function getStatus(): FamilyHubStatusDto {
    const creds = getCredentials()
    const serverUrl = ctx.settings.get<string>(KEY_SERVER_URL, '') ?? ''
    return {
      connected: creds !== null,
      serverUrl,
      groupName: creds?.groupName ?? null,
      householdId: creds?.householdId ?? null,
      displayName: creds?.displayName ?? null,
      lastSyncedAt,
      lastError
    }
  }

  function markSyncResult(ok: boolean, error?: string | null): void {
    if (ok) {
      lastSyncedAt = new Date().toISOString()
      lastError = null
      ctx.settings.set(KEY_LAST_SYNC_AT, lastSyncedAt)
      ctx.settings.set(KEY_LAST_SYNC_ERROR, null)
    } else {
      lastError = error ?? 'Sync failed'
      ctx.settings.set(KEY_LAST_SYNC_ERROR, lastError)
    }
  }

  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const creds = getCredentials()
    if (!creds) throw new Error('Connect to Family Hub in Settings first')
    const url = `${creds.serverUrl}${path}`
    const headers = new Headers(init.headers)
    headers.set('Authorization', `Bearer ${creds.token}`)
    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json')
    }

    let res: Response
    try {
      res = await ctx.fetch(url, { ...init, headers })
    } catch (err) {
      throw new Error(err instanceof Error ? err.message : 'Unable to reach Family Hub server')
    }

    if (!res.ok) {
      let detail = `Family Hub error (${res.status})`
      try {
        const body = (await res.json()) as { detail?: string }
        if (typeof body?.detail === 'string' && body.detail.trim()) detail = body.detail
      } catch {
        // non-JSON body
      }
      throw new Error(detail)
    }

    return (await res.json()) as T
  }

  async function requestBinary(
    path: string,
    init: RequestInit = {}
  ): Promise<{ buffer: Buffer; mimeType: string }> {
    const creds = getCredentials()
    if (!creds) throw new Error('Connect to Family Hub in Settings first')
    const url = `${creds.serverUrl}${path}`
    const headers = new Headers(init.headers)
    headers.set('Authorization', `Bearer ${creds.token}`)

    let res: Response
    try {
      res = await ctx.fetch(url, { ...init, headers })
    } catch (err) {
      throw new Error(err instanceof Error ? err.message : 'Unable to reach Family Hub server')
    }

    if (!res.ok) {
      let detail = `Family Hub error (${res.status})`
      try {
        const body = (await res.json()) as { detail?: string }
        if (typeof body?.detail === 'string' && body.detail.trim()) detail = body.detail
      } catch {
        // non-JSON body
      }
      throw new Error(detail)
    }

    const rawMime = res.headers.get('content-type') || 'image/jpeg'
    const mimeType = rawMime.split(';', 1)[0].trim().toLowerCase()
    const buffer = Buffer.from(await res.arrayBuffer())
    return { buffer, mimeType }
  }

  async function join(input: {
    serverUrl: string
    inviteCode: string
    displayName: string
  }): Promise<FamilyHubStatusDto> {
    const serverUrl = normalizeServerUrl(input.serverUrl)
    const inviteCode = input.inviteCode.trim()
    const displayName = input.displayName.trim()
    if (!serverUrl) throw new Error('Server URL is required')
    if (!inviteCode || !displayName) {
      throw new Error('Invite code and household display name are required')
    }

    let res: Response
    try {
      res = await ctx.fetch(`${serverUrl}/api/v1/auth/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ invite_code: inviteCode, display_name: displayName })
      })
    } catch (err) {
      throw new Error(err instanceof Error ? err.message : 'Unable to reach Family Hub server')
    }

    if (!res.ok) {
      let detail = `Could not join group (${res.status})`
      try {
        const body = (await res.json()) as { detail?: string }
        if (typeof body?.detail === 'string' && body.detail.trim()) detail = body.detail
      } catch {
        // ignore
      }
      throw new Error(detail)
    }

    const json = (await res.json()) as JoinApiResponse
    ctx.settings.set(KEY_SERVER_URL, serverUrl)
    ctx.secrets.set(SECRET_TOKEN, json.token)
    ctx.settings.set(KEY_GROUP_NAME, json.group_name)
    ctx.settings.set(KEY_HOUSEHOLD_ID, json.household_id)
    ctx.settings.set(KEY_DISPLAY_NAME, json.display_name)
    store.data.templeCache = {}
    store.save()
    markSyncResult(true)
    return getStatus()
  }

  async function updateDisplayName(displayName: string): Promise<FamilyHubStatusDto> {
    const trimmed = displayName.trim()
    if (!trimmed) throw new Error('Household display name is required')
    const json = await request<ProfileApiResponse>('/api/v1/auth/me', {
      method: 'PATCH',
      body: JSON.stringify({ display_name: trimmed })
    })
    ctx.settings.set(KEY_DISPLAY_NAME, json.display_name)
    ctx.settings.set(KEY_GROUP_NAME, json.group_name)
    markSyncResult(true)
    return getStatus()
  }

  function disconnect(): void {
    ctx.secrets.delete(SECRET_TOKEN)
    ctx.settings.set(KEY_GROUP_NAME, null)
    ctx.settings.set(KEY_HOUSEHOLD_ID, null)
    ctx.settings.set(KEY_DISPLAY_NAME, null)
    store.data.templeCache = {}
    store.save()
    lastSyncedAt = null
    lastError = null
    ctx.settings.set(KEY_LAST_SYNC_AT, null)
    ctx.settings.set(KEY_LAST_SYNC_ERROR, null)
  }

  return {
    getCredentials,
    getStatus,
    request,
    requestBinary,
    join,
    updateDisplayName,
    disconnect,
    markSyncResult
  }
}

export type FamilyHubClient = ReturnType<typeof createFamilyHubClient>
