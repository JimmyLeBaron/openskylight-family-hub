import { daysInMonth } from './dates'
import { getSeasonById, getSeasonForMonth, type GratitudeSeasonId } from './gratitudeSeasons'
import type { GratitudePeriodDto, GratitudeResetPeriod } from './types'

export const SEASON_ORDER: readonly GratitudeSeasonId[] = [
  'winter',
  'spring',
  'summer',
  'autumn',
  'christmas'
] as const

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
] as const

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec'
] as const

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export interface LocalDateParts {
  year: number
  month: number
  day: number
}

export function isValidResetPeriod(value: unknown): value is GratitudeResetPeriod {
  return value === 'season' || value === 'month' || value === 'year' || value === 'never'
}

export function localDateParts(isoOrDate: Date | string, tz?: string): LocalDateParts {
  if (typeof isoOrDate === 'string') {
    const plain = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoOrDate.trim())
    if (plain) {
      return { year: Number(plain[1]), month: Number(plain[2]), day: Number(plain[3]) }
    }
  }
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate
  if (Number.isNaN(date.getTime())) {
    const now = new Date()
    return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() }
  }
  if (tz) {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: tz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).formatToParts(date)
      const y = Number(parts.find((p) => p.type === 'year')?.value)
      const m = Number(parts.find((p) => p.type === 'month')?.value)
      const d = Number(parts.find((p) => p.type === 'day')?.value)
      if (y && m && d) return { year: y, month: m, day: d }
    } catch {
      // fall back to local clock
    }
  }
  return { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() }
}

export function seasonKey(year: number, seasonId: GratitudeSeasonId): string {
  return `${year}-${seasonId}`
}

export function monthKey(year: number, month: number): string {
  return `${year}-${pad2(month)}`
}

export function comparePeriodKeys(a: string, b: string, resetPeriod: GratitudeResetPeriod): number {
  if (resetPeriod === 'never') return 0
  if (resetPeriod === 'year') return Number(a) - Number(b)
  if (resetPeriod === 'month') return a.localeCompare(b)
  const pa = parseSeasonKey(a)
  const pb = parseSeasonKey(b)
  if (!pa || !pb) return a.localeCompare(b)
  if (pa.year !== pb.year) return pa.year - pb.year
  return SEASON_ORDER.indexOf(pa.seasonId) - SEASON_ORDER.indexOf(pb.seasonId)
}

function parseSeasonKey(key: string): { year: number; seasonId: GratitudeSeasonId } | null {
  const m = /^(\d{4})-(winter|spring|summer|autumn|christmas)$/.exec(key.trim())
  if (!m) return null
  return { year: Number(m[1]), seasonId: m[2] as GratitudeSeasonId }
}

function parseMonthKey(key: string): { year: number; month: number } | null {
  const m = /^(\d{4})-(\d{2})$/.exec(key.trim())
  if (!m) return null
  const year = Number(m[1])
  const month = Number(m[2])
  if (month < 1 || month > 12) return null
  return { year, month }
}

function parseYearKey(key: string): number | null {
  const m = /^(\d{4})$/.exec(key.trim())
  if (!m) return null
  const y = Number(m[1])
  return y >= 1970 && y <= 9999 ? y : null
}

function buildSeasonPeriod(
  year: number,
  seasonId: GratitudeSeasonId,
  currentParts: LocalDateParts
): GratitudePeriodDto {
  const season = getSeasonById(seasonId)
  const currentSeasonId = getSeasonForMonth(currentParts.month).id
  return {
    key: seasonKey(year, seasonId),
    resetPeriod: 'season',
    label: `${season.label} ${year}`,
    shortLabel: season.label,
    year,
    seasonId,
    isCurrent: year === currentParts.year && seasonId === currentSeasonId
  }
}

function buildMonthPeriod(year: number, month: number, currentParts: LocalDateParts): GratitudePeriodDto {
  const season = getSeasonForMonth(month)
  return {
    key: monthKey(year, month),
    resetPeriod: 'month',
    label: `${MONTH_NAMES[month - 1]} ${year}`,
    shortLabel: MONTH_SHORT[month - 1]!,
    year,
    seasonId: season.id,
    isCurrent: year === currentParts.year && month === currentParts.month
  }
}

function buildYearPeriod(year: number, currentParts: LocalDateParts): GratitudePeriodDto {
  const season = getSeasonForMonth(currentParts.month)
  return {
    key: String(year),
    resetPeriod: 'year',
    label: `${year}`,
    shortLabel: `${year}`,
    year,
    seasonId: season.id,
    isCurrent: year === currentParts.year
  }
}

function buildNeverPeriod(currentParts: LocalDateParts): GratitudePeriodDto {
  const season = getSeasonForMonth(currentParts.month)
  return {
    key: 'all',
    resetPeriod: 'never',
    label: 'Our Gratitude Tree',
    shortLabel: 'All Time',
    year: currentParts.year,
    seasonId: season.id,
    isCurrent: true
  }
}

export function getCurrentPeriod(
  resetPeriod: GratitudeResetPeriod,
  tz?: string,
  now: Date | string = new Date()
): GratitudePeriodDto {
  const parts = localDateParts(now, tz)
  if (resetPeriod === 'never') return buildNeverPeriod(parts)
  if (resetPeriod === 'year') return buildYearPeriod(parts.year, parts)
  if (resetPeriod === 'month') return buildMonthPeriod(parts.year, parts.month, parts)
  const seasonId = getSeasonForMonth(parts.month).id
  return buildSeasonPeriod(parts.year, seasonId, parts)
}

export function resolvePeriod(
  resetPeriod: GratitudeResetPeriod,
  periodKey?: string | null,
  tz?: string,
  now: Date | string = new Date()
): GratitudePeriodDto {
  const parts = localDateParts(now, tz)
  const raw = periodKey?.trim()
  if (!raw) return getCurrentPeriod(resetPeriod, tz, now)

  if (resetPeriod === 'never') return buildNeverPeriod(parts)
  if (resetPeriod === 'year') {
    const y = parseYearKey(raw)
    if (y !== null) return buildYearPeriod(y, parts)
    return buildYearPeriod(parts.year, parts)
  }
  if (resetPeriod === 'month') {
    const pm = parseMonthKey(raw)
    if (pm) return buildMonthPeriod(pm.year, pm.month, parts)
    return buildMonthPeriod(parts.year, parts.month, parts)
  }
  const ps = parseSeasonKey(raw)
  if (ps) return buildSeasonPeriod(ps.year, ps.seasonId, parts)
  return buildSeasonPeriod(parts.year, getSeasonForMonth(parts.month).id, parts)
}

export function shiftPeriodKey(
  key: string,
  delta: number,
  resetPeriod: GratitudeResetPeriod,
  tz?: string,
  now: Date | string = new Date()
): string {
  const current = getCurrentPeriod(resetPeriod, tz, now)
  if (resetPeriod === 'never' || delta === 0) return current.key

  const resolved = resolvePeriod(resetPeriod, key, tz, now)
  let candidate: string

  if (resetPeriod === 'year') {
    candidate = String(resolved.year + delta)
  } else if (resetPeriod === 'month') {
    const pm = parseMonthKey(resolved.key)!
    const idx = pm.year * 12 + (pm.month - 1) + delta
    const y = Math.floor(idx / 12)
    const m = ((idx % 12) + 12) % 12 + 1
    candidate = monthKey(y, m)
  } else {
    const ps = parseSeasonKey(resolved.key)!
    const idx = ps.year * SEASON_ORDER.length + SEASON_ORDER.indexOf(ps.seasonId) + delta
    const y = Math.floor(idx / SEASON_ORDER.length)
    const sIdx = ((idx % SEASON_ORDER.length) + SEASON_ORDER.length) % SEASON_ORDER.length
    candidate = seasonKey(y, SEASON_ORDER[sIdx]!)
  }

  if (delta > 0 && comparePeriodKeys(candidate, current.key, resetPeriod) > 0) {
    return current.key
  }
  return candidate
}

export function effectiveLeafDate(
  leaf: { periodDate?: string | null; createdAt: string; year: number },
  tz?: string
): LocalDateParts {
  if (leaf.periodDate) {
    const plain = /^(\d{4})-(\d{2})-(\d{2})$/.exec(leaf.periodDate.trim())
    if (plain) {
      return { year: Number(plain[1]), month: Number(plain[2]), day: Number(plain[3]) }
    }
  }
  const created = localDateParts(leaf.createdAt, tz)
  if (Number.isInteger(leaf.year) && leaf.year >= 1970 && leaf.year !== created.year) {
    return { year: leaf.year, month: created.month, day: created.day }
  }
  return created
}

export function leafMatchesPeriod(
  leaf: { periodDate?: string | null; createdAt: string; year: number },
  period: GratitudePeriodDto,
  tz?: string
): boolean {
  if (period.resetPeriod === 'never') return true
  const d = effectiveLeafDate(leaf, tz)
  if (period.resetPeriod === 'year') return d.year === period.year
  if (period.resetPeriod === 'month') {
    return monthKey(d.year, d.month) === period.key
  }
  const leafSeasonId = getSeasonForMonth(d.month).id
  return seasonKey(d.year, leafSeasonId) === period.key
}

export function getPeriodsForYear(
  year: number,
  resetPeriod: GratitudeResetPeriod,
  tz?: string,
  now: Date | string = new Date()
): GratitudePeriodDto[] {
  const parts = localDateParts(now, tz)
  if (resetPeriod === 'never') return [buildNeverPeriod(parts)]
  if (resetPeriod === 'year') return [buildYearPeriod(year, parts)]
  if (resetPeriod === 'month') {
    return Array.from({ length: 12 }, (_, i) => buildMonthPeriod(year, i + 1, parts))
  }
  return SEASON_ORDER.map((sid) => buildSeasonPeriod(year, sid, parts))
}

export function anchorDateForPeriod(
  period: GratitudePeriodDto,
  tz?: string,
  now: Date | string = new Date()
): string {
  const today = localDateParts(now, tz)
  if (period.isCurrent) {
    return `${today.year}-${pad2(today.month)}-${pad2(today.day)}`
  }
  if (period.resetPeriod === 'never') {
    return `${today.year}-${pad2(today.month)}-${pad2(today.day)}`
  }
  if (period.resetPeriod === 'year') {
    return `${period.year}-12-15`
  }
  if (period.resetPeriod === 'month') {
    const pm = parseMonthKey(period.key)
    const y = pm?.year ?? period.year
    const m = pm?.month ?? 1
    const lastDay = daysInMonth(monthKey(y, m))
    return `${y}-${pad2(m)}-${pad2(lastDay)}`
  }
  switch (period.seasonId) {
    case 'winter':
      return `${period.year}-02-15`
    case 'spring':
      return `${period.year}-05-15`
    case 'summer':
      return `${period.year}-08-15`
    case 'autumn':
      return `${period.year}-11-15`
    case 'christmas':
      return `${period.year}-12-25`
  }
}

export function seasonIdForTree(
  period: GratitudePeriodDto,
  leaves: readonly { periodDate?: string | null; createdAt: string; year: number }[],
  tz?: string,
  now: Date | string = new Date()
): GratitudeSeasonId {
  if (period.resetPeriod === 'season' || period.resetPeriod === 'month') {
    return period.seasonId
  }
  if (period.resetPeriod === 'never' || period.isCurrent) {
    return getSeasonForMonth(localDateParts(now, tz).month).id
  }
  if (leaves.length > 0) {
    const last = leaves[leaves.length - 1]!
    const d = effectiveLeafDate(last, tz)
    return getSeasonForMonth(d.month).id
  }
  return period.seasonId
}
