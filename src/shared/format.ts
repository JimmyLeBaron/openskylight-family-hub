import { parseYearMonth } from './dates'

export function formatMonthName(ym: string): string {
  const parsed = parseYearMonth(ym)
  if (!parsed) return ym
  const d = new Date(Date.UTC(parsed.year, parsed.month - 1, 1))
  return new Intl.DateTimeFormat(undefined, { month: 'long', timeZone: 'UTC' }).format(d)
}

export function formatRelativeTime(iso: string): string {
  const ms = Date.parse(iso)
  if (Number.isNaN(ms)) return ''
  const mins = Math.max(0, Math.round((Date.now() - ms) / 60_000))
  if (mins < 2) return 'Just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.round(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.round(hrs / 24)
  if (days < 14) return `${days}d ago`
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(ms))
}

export function formatShortDate(iso: string, tz?: string): string {
  const ms = Date.parse(iso)
  if (Number.isNaN(ms)) return ''
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    ...(tz ? { timeZone: tz } : {})
  }).format(new Date(ms))
}

export function formatLongDate(iso: string, tz?: string): string {
  const ms = Date.parse(iso)
  if (Number.isNaN(ms)) return ''
  return new Intl.DateTimeFormat(undefined, {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    ...(tz ? { timeZone: tz } : {})
  }).format(new Date(ms))
}

export function formatDateTimeShort(iso: string): string {
  const ms = Date.parse(iso)
  if (Number.isNaN(ms)) return ''
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  }).format(new Date(ms))
}

export function textOnFallback(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return '#FFFFFF'
  const n = parseInt(m[1], 16)
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return luma > 0.62 ? '#2A2620' : '#FFFFFF'
}
