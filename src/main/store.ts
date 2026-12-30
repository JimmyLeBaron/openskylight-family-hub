import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { BargainMode, GratitudeLeafKind, SharedScriptureStreakEntryDto } from '../shared/types'

export interface TempleCacheRow {
  month: string
  optedIn: boolean
  myTarget: number | null
  myCompleted: number
  lastMonthTarget: number | null
  pooledTarget: number | null
  pooledCompleted: number | null
  syncedAt: string
}

export interface TemplePhotoCache {
  hasPhoto: boolean
  photoId: string | null
  mimeType: string | null
  uploadedAt: string | null
  isMine: boolean
  mediaFile: string | null
  syncedAt: string
}

export interface ScriptureTrackRow {
  id: string
  label: string
  personId: string | null
  color: string
  sortOrder: number
  active: boolean
  createdAt: string
}

export interface ScriptureLogRow {
  trackId: string
  dateIso: string
  completedAt: string
}

export interface SharedScriptureCache {
  optedIn: boolean
  myCurrentStreak: number | null
  myLongestStreak: number | null
  entries: SharedScriptureStreakEntryDto[]
  syncedAt: string
}

export type SyncStatus = 'pending' | 'pending_update' | 'pending_end' | 'pending_delete' | 'synced' | 'remote'

export interface GratitudeLeafRow {
  id: string
  householdId: string
  year: number
  periodDate?: string | null
  authorMemberId: string | null
  authorName: string
  authorColor: string
  kind: GratitudeLeafKind
  textBody: string | null
  caption: string | null
  mediaFile: string | null
  mediaMime: string | null
  durationMs: number | null
  createdAt: string
  deletedAt: string | null
  syncStatus: SyncStatus
}

export interface GratitudeRemoteHouseholdRow {
  householdId: string
  displayName: string
  isSelf: boolean
  leafCount: number
  syncedAt: string
}

export interface BargainRow {
  id: string
  householdId: string
  householdName: string
  isMine: boolean
  mode: BargainMode
  itemName: string | null
  store: string | null
  price: string | null
  couponCode: string | null
  notes: string | null
  bodyText: string | null
  photoFile: string | null
  photoMime: string | null
  hasPhoto: boolean
  isOngoing: boolean
  expiresAt: string | null
  endedAt: string | null
  endedByName: string | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  syncStatus: SyncStatus
}

export interface FamilyHubStoreData {
  version: 1
  templeCache: Record<string, TempleCacheRow>
  templePhotoCache: TemplePhotoCache | null
  scriptureTracks: ScriptureTrackRow[]
  scriptureLogs: ScriptureLogRow[]
  sharedScriptureTrackId: string | null
  sharedScriptureCache: SharedScriptureCache | null
  gratitudeLeaves: GratitudeLeafRow[]
  gratitudeRemoteHouseholds: GratitudeRemoteHouseholdRow[]
  bargains: BargainRow[]
}

function emptyStore(): FamilyHubStoreData {
  return {
    version: 1,
    templeCache: {},
    templePhotoCache: null,
    scriptureTracks: [],
    scriptureLogs: [],
    sharedScriptureTrackId: null,
    sharedScriptureCache: null,
    gratitudeLeaves: [],
    gratitudeRemoteHouseholds: [],
    bargains: []
  }
}

export function createJsonStore(dataDir: string) {
  mkdirSync(dataDir, { recursive: true })
  const mediaDir = join(dataDir, 'media')
  mkdirSync(mediaDir, { recursive: true })
  const storePath = join(dataDir, 'store.json')

  let state: FamilyHubStoreData = emptyStore()
  if (existsSync(storePath)) {
    try {
      const parsed = JSON.parse(readFileSync(storePath, 'utf8')) as Partial<FamilyHubStoreData>
      state = {
        version: 1,
        templeCache: parsed.templeCache && typeof parsed.templeCache === 'object' ? parsed.templeCache : {},
        templePhotoCache:
          parsed.templePhotoCache && typeof parsed.templePhotoCache === 'object'
            ? parsed.templePhotoCache
            : null,
        scriptureTracks: Array.isArray(parsed.scriptureTracks) ? parsed.scriptureTracks : [],
        scriptureLogs: Array.isArray(parsed.scriptureLogs) ? parsed.scriptureLogs : [],
        sharedScriptureTrackId:
          typeof parsed.sharedScriptureTrackId === 'string' ? parsed.sharedScriptureTrackId : null,
        sharedScriptureCache:
          parsed.sharedScriptureCache && typeof parsed.sharedScriptureCache === 'object'
            ? parsed.sharedScriptureCache
            : null,
        gratitudeLeaves: Array.isArray(parsed.gratitudeLeaves) ? parsed.gratitudeLeaves : [],
        gratitudeRemoteHouseholds: Array.isArray(parsed.gratitudeRemoteHouseholds)
          ? parsed.gratitudeRemoteHouseholds
          : [],
        bargains: Array.isArray(parsed.bargains) ? parsed.bargains : []
      }
    } catch {
      state = emptyStore()
    }
  }

  function save(): void {
    mkdirSync(dataDir, { recursive: true })
    const tmp = `${storePath}.tmp`
    writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8')
    renameSync(tmp, storePath)
  }

  return {
    get data(): FamilyHubStoreData {
      return state
    },
    mediaDir,
    save
  }
}

export type FamilyHubStore = ReturnType<typeof createJsonStore>
