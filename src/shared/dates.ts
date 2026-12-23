function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export function formatIsoDate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

export function todayIso(tz?: string): string {
  if (tz) {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: tz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).formatToParts(new Date())
      const y = parts.find((p) => p.type === 'year')?.value
      const m = parts.find((p) => p.type === 'month')?.value
      const d = parts.find((p) => p.type === 'day')?.value
      if (y && m && d) return `${y}-${m}-${d}`
    } catch {
      // fall through to local clock
    }
  }
  return formatIsoDate(new Date())
}

export function currentMonth(tz?: string): string {
  return todayIso(tz).slice(0, 7)
}

export function currentYear(tz?: string): number {
  return Number(todayIso(tz).slice(0, 4))
}

export function currentMonthNumber(tz?: string): number {
  return Number(todayIso(tz).slice(5, 7))
}

export function parseYearMonth(ym: string): { year: number; month: number } | null {
  const m = /^(\d{4})-(\d{2})$/.exec(ym.trim())
  if (!m) return null
  const year = Number(m[1])
  const month = Number(m[2])
  if (month < 1 || month > 12) return null
  return { year, month }
}

export function daysInMonth(ym: string): number {
  const parsed = parseYearMonth(ym)
  if (!parsed) return 30
  return new Date(Date.UTC(parsed.year, parsed.month, 0)).getUTCDate()
}

export function shiftMonth(ym: string, delta: number): string {
  const parsed = parseYearMonth(ym)
  if (!parsed) return currentMonth()
  const d = new Date(Date.UTC(parsed.year, parsed.month - 1 + delta, 1))
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}`
}

export function formatMonthTitle(ym: string): string {
  const parsed = parseYearMonth(ym)
  if (!parsed) return ym
  const d = new Date(Date.UTC(parsed.year, parsed.month - 1, 1))
  return new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d)
}

export function weekdayOfFirst(ym: string): number {
  const parsed = parseYearMonth(ym)
  if (!parsed) return 0
  return new Date(Date.UTC(parsed.year, parsed.month - 1, 1)).getUTCDay()
}

export function subtractDaysIso(isoDate: string, days: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate)
  if (!m) return isoDate
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) - days))
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`
}

export function isValidIsoDate(isoDate: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate)
  if (!m) return false
  const y = Number(m[1])
  const mo = Number(m[2])
  const d = Number(m[3])
  const dt = new Date(Date.UTC(y, mo - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d
}
