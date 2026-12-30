import type { GratitudeSeasonId } from './gratitudeSeasons'

export type PersonRole = 'parent' | 'child'

export interface PersonDto {
  id: string
  name: string
  color: string
  avatar: string | null
  role: PersonRole
  sortOrder: number
}

export interface FamilyHubStatusDto {
  connected: boolean
  serverUrl: string
  groupName: string | null
  householdId: string | null
  displayName: string | null
  lastSyncedAt: string | null
  lastError: string | null
}

export interface TempleMonthDto {
  month: string
  connected: boolean
  optedIn: boolean
  myTarget: number | null
  myCompleted: number
  lastMonthTarget: number | null
  pooledTarget: number | null
  pooledCompleted: number | null
  syncedAt: string | null
  offline?: boolean
}

export interface TempleLatestPhotoDto {
  connected: boolean
  optedIn: boolean
  hasPhoto: boolean
  photoId: string | null
  mimeType: string | null
  dataUrl: string | null
  uploadedAt: string | null
  isMine: boolean
  syncedAt: string | null
  offline?: boolean
}

export interface ScriptureTrackDto {
  id: string
  label: string
  personId: string | null
  color: string
  sortOrder: number
  active: boolean
}

export interface ScriptureTrackMonthDto extends ScriptureTrackDto {
  dates: string[]
  monthCount: number
  streak: number
  longestStreak: number
  completedToday: boolean
  isShared: boolean
}

export interface ScriptureMonthDto {
  month: string
  today: string
  daysInMonth: number
  sharedTrackId: string | null
  tracks: ScriptureTrackMonthDto[]
}

export interface SharedScriptureStreakEntryDto {
  householdId: string
  displayName: string
  isSelf: boolean
  currentStreak: number
  longestStreak: number
  updatedAt: string
}

export interface SharedScriptureStreaksDto {
  connected: boolean
  optedIn: boolean
  sharedTrackId: string | null
  sharedTrackLabel: string | null
  myCurrentStreak: number | null
  myLongestStreak: number | null
  entries: SharedScriptureStreakEntryDto[]
  syncedAt: string | null
  offline?: boolean
}

export type GratitudeLeafKind = 'text' | 'drawing' | 'voice'

export type GratitudeResetPeriod = 'season' | 'month' | 'year' | 'never'

export interface GratitudeLeafDto {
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
  mediaMime: string | null
  hasMedia: boolean
  durationMs: number | null
  createdAt: string
}

export interface GratitudePeriodDto {
  key: string
  resetPeriod: GratitudeResetPeriod
  label: string
  shortLabel: string
  year: number
  seasonId: GratitudeSeasonId
  isCurrent: boolean
}

export interface GratitudeTreeDto {
  period: GratitudePeriodDto
  resetPeriod: GratitudeResetPeriod
  leaves: GratitudeLeafDto[]
  availableYears: number[]
  householdLabel: string
}

export interface GratitudeYearBookletDto {
  year: number
  resetPeriod: GratitudeResetPeriod
  householdLabel: string
  periods: GratitudeTreeDto[]
}

export interface GratitudePrintLinkDto {
  enabled: boolean
  url: string | null
  alternateUrls: string[]
  qrSvg: string | null
  port: number
}

export interface GratitudeCreateInput {
  periodKey?: string
  year?: number
  authorMemberId?: string | null
  authorName: string
  authorColor: string
  kind: GratitudeLeafKind
  textBody?: string | null
  caption?: string | null
  mediaDataUrl?: string | null
  durationMs?: number | null
}

export interface GratitudeSettingsDto {
  resetPeriod: GratitudeResetPeriod
  pinGateAdd: boolean
}

export const PERSON_COLORS = [
  '#E5484D',
  '#F76B15',
  '#FFB224',
  '#46A758',
  '#12A594',
  '#0091FF',
  '#6E56CF',
  '#E93D82',
  '#978365',
  '#687076'
] as const

export type BargainMode = 'structured' | 'note'

export interface BargainPostDto {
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
  photoMime: string | null
  hasPhoto: boolean
  isOngoing: boolean
  expiresAt: string | null
  endedAt: string | null
  endedByName: string | null
  isExpired: boolean
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface BargainFeedDto {
  connected: boolean
  posts: BargainPostDto[]
  stores: string[]
  offline?: boolean
}

export interface BargainCreateInput {
  mode: BargainMode
  itemName?: string | null
  store?: string | null
  price?: string | null
  couponCode?: string | null
  notes?: string | null
  bodyText?: string | null
  isOngoing?: boolean
  expiresAt?: string | null
  photoDataUrl?: string | null
}

export interface BargainUpdateInput {
  id: string
  mode?: BargainMode
  itemName?: string | null
  store?: string | null
  price?: string | null
  couponCode?: string | null
  notes?: string | null
  bodyText?: string | null
  isOngoing?: boolean
  expiresAt?: string | null
  photoDataUrl?: string | null
  removePhoto?: boolean
}

export interface BargainPhotoDto {
  mimeType: string
  dataUrl: string
}
