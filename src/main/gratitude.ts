import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import { join, resolve, sep } from 'node:path'
import QRCode from 'qrcode'
import { currentYear } from '../shared/dates'
import {
  anchorDateForPeriod,
  effectiveLeafDate,
  getCurrentPeriod,
  getPeriodsForYear,
  isValidResetPeriod,
  leafMatchesPeriod,
  resolvePeriod,
  seasonIdForTree
} from '../shared/gratitudePeriods'
import type {
  GratitudeCreateInput,
  GratitudeLeafDto,
  GratitudePrintLinkDto,
  GratitudeResetPeriod,
  GratitudeSettingsDto,
  GratitudeTreeDto,
  GratitudeYearBookletDto
} from '../shared/types'
import type { ExtensionMainContext } from './familyHubClient'
import type { FamilyHubStore, GratitudeLeafRow } from './store'

const MAX_MEDIA_BYTES = 1_572_864
const MAX_VOICE_DURATION_MS = 31_000
const LOCAL_HOUSEHOLD_ID = 'local'
const KEY_RESET_PERIOD = 'gratitudeResetPeriod'
const KEY_PIN_GATE_ADD = 'gratitudePinGateAdd'

const VIRTUAL_NAME =
  /(vEthernet|WSL|Hyper-V|VirtualBox|VMware|vmnet|Tailscale|ZeroTier|Loopback|docker|veth|^br-|^virbr|^tun|^wg|^zt)/i

function isRfc1918(ip: string): boolean {
  return ip.startsWith('10.') || ip.startsWith('192.168.') || /^172\.(1[6-9]|2\d|3[01])\./.test(ip)
}

function pickLanAddresses(ifaces: NodeJS.Dict<os.NetworkInterfaceInfo[]> = os.networkInterfaces()): string[] {
  const candidates: { ip: string; score: number }[] = []
  for (const [name, infos] of Object.entries(ifaces)) {
    for (const info of infos ?? []) {
      if (info.family !== 'IPv4' || info.internal) continue
      if (info.address.startsWith('169.254.')) continue
      let score = 0
      if (isRfc1918(info.address)) score += 2
      if (!VIRTUAL_NAME.test(name)) score += 1
      candidates.push({ ip: info.address, score })
    }
  }
  candidates.sort((a, b) => b.score - a.score)
  return [...new Set(candidates.map((c) => c.ip))]
}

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
    householdId: LOCAL_HOUSEHOLD_ID,
    year: row.year,
    periodDate: row.periodDate ?? null,
    authorMemberId: row.authorMemberId ?? null,
    authorName: row.authorName,
    authorColor: row.authorColor,
    kind: row.kind,
    textBody: row.textBody ?? null,
    caption: row.caption ?? null,
    mediaMime: row.mediaMime ?? null,
    hasMedia: Boolean(row.mediaFile),
    durationMs: row.durationMs ?? null,
    createdAt: row.createdAt
  }
}

export function createGratitudeModule(deps: {
  ctx: ExtensionMainContext
  store: FamilyHubStore
  getTimezone: () => string | undefined
}) {
  const { ctx, store, getTimezone } = deps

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

  function getResetPeriod(): GratitudeResetPeriod {
    const raw = ctx.settings.get<string>(KEY_RESET_PERIOD, 'season')
    return isValidResetPeriod(raw) ? raw : 'season'
  }

  function getSettings(): GratitudeSettingsDto {
    return {
      resetPeriod: getResetPeriod(),
      pinGateAdd: ctx.settings.get<boolean>(KEY_PIN_GATE_ADD, false) === true
    }
  }

  function setSettings(patch: Partial<GratitudeSettingsDto>): GratitudeSettingsDto {
    if (patch?.resetPeriod !== undefined) {
      if (!isValidResetPeriod(patch.resetPeriod)) {
        throw new Error('Reset period must be season, month, year, or never')
      }
      ctx.settings.set(KEY_RESET_PERIOD, patch.resetPeriod)
    }
    if (typeof patch?.pinGateAdd === 'boolean') {
      ctx.settings.set(KEY_PIN_GATE_ADD, patch.pinGateAdd)
    }
    return getSettings()
  }

  function householdLabel(): string {
    const configured = ctx.settings.get<string | null>('displayName', null)?.trim()
    return configured || 'Our Family'
  }

  function localRows(): GratitudeLeafRow[] {
    return store.data.gratitudeLeaves
      .filter((r) => r.householdId === LOCAL_HOUSEHOLD_ID && !r.deletedAt)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  }

  function getAvailableYears(rows: readonly GratitudeLeafRow[], tz?: string): number[] {
    const set = new Set<number>([currentYear(tz)])
    for (const r of rows) {
      set.add(effectiveLeafDate(r, tz).year)
    }
    return Array.from(set).sort((a, b) => b - a)
  }

  function getTree(input?: { periodKey?: string | null }): GratitudeTreeDto {
    const tz = getTimezone()
    const resetPeriod = getResetPeriod()
    const rows = localRows()
    const period = resolvePeriod(resetPeriod, input?.periodKey, tz)
    const filtered = rows.filter((r) => leafMatchesPeriod(r, period, tz))
    const seasonId = seasonIdForTree(period, filtered, tz)
    return {
      period: { ...period, seasonId },
      resetPeriod,
      leaves: filtered.map(rowToDto),
      availableYears: getAvailableYears(rows, tz),
      householdLabel: householdLabel()
    }
  }

  function getYearBooklet(input: { year: number }): GratitudeYearBookletDto {
    const tz = getTimezone()
    const resetPeriod = getResetPeriod()
    const targetYear = Number.isInteger(input?.year) ? input.year : currentYear(tz)
    const rows = localRows()
    const availableYears = getAvailableYears(rows, tz)
    const label = householdLabel()
    const periods = getPeriodsForYear(targetYear, resetPeriod, tz).map((period) => {
      const filtered = rows.filter((r) => leafMatchesPeriod(r, period, tz))
      const seasonId = seasonIdForTree(period, filtered, tz)
      return {
        period: { ...period, seasonId },
        resetPeriod,
        leaves: filtered.map(rowToDto),
        availableYears,
        householdLabel: label
      }
    })
    return {
      year: targetYear,
      resetPeriod,
      householdLabel: label,
      periods
    }
  }

  function createLeaf(input: GratitudeCreateInput): GratitudeLeafDto {
    const authorName = (input.authorName ?? '').trim()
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

    const tz = getTimezone()
    const resetPeriod = getResetPeriod()
    const period = input.periodKey
      ? resolvePeriod(resetPeriod, input.periodKey, tz)
      : getCurrentPeriod(resetPeriod, tz)
    const periodDate = anchorDateForPeriod(period, tz)
    const year = Number(periodDate.slice(0, 4))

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
      year,
      periodDate,
      authorMemberId: input.authorMemberId ?? null,
      authorName,
      authorColor: input.authorColor || '#46A758',
      kind: input.kind,
      textBody: input.kind === 'text' ? textBody : null,
      caption: input.kind !== 'text' ? caption : null,
      mediaFile,
      mediaMime,
      durationMs: input.kind === 'voice' ? (input.durationMs ?? null) : null,
      createdAt: new Date().toISOString(),
      deletedAt: null,
      syncStatus: 'synced'
    }
    store.data.gratitudeLeaves.push(row)
    store.save()
    return rowToDto(row)
  }

  function deleteLeaf(id: string): void {
    const row = store.data.gratitudeLeaves.find((r) => r.id === id)
    if (!row) throw new Error('Leaf not found')
    if (row.householdId !== LOCAL_HOUSEHOLD_ID) {
      throw new Error('Only your own household leaves can be deleted')
    }
    safeUnlink(row.mediaFile)
    store.data.gratitudeLeaves = store.data.gratitudeLeaves.filter((r) => r.id !== id)
    store.save()
  }

  function getMedia(leafId: string): { mimeType: string; dataUrl: string } {
    const row = store.data.gratitudeLeaves.find(
      (r) => r.id === leafId && r.householdId === LOCAL_HOUSEHOLD_ID && !r.deletedAt
    )
    if (!row || !row.mediaFile) throw new Error('Media not found')
    const full = mediaPathFor(row.mediaFile)
    if (!existsSync(full)) throw new Error('Media file unavailable')
    const buf = readFileSync(full)
    const mimeType = row.mediaMime || 'application/octet-stream'
    return { mimeType, dataUrl: `data:${mimeType};base64,${buf.toString('base64')}` }
  }

  async function getPrintLink(input?: {
    periodKey?: string
    year?: number
    mode?: 'period' | 'year'
  }): Promise<GratitudePrintLinkDto> {
    const hostSettings = ctx.hostSettings.getAll() as { companion?: { enabled?: boolean; port?: number } }
    const enabled = hostSettings?.companion?.enabled === true
    const port = Number(hostSettings?.companion?.port) || 8420
    if (!enabled) {
      return { enabled: false, url: null, alternateUrls: [], qrSvg: null, port }
    }

    const ips = pickLanAddresses()
    if (ips.length === 0) {
      return { enabled: true, url: null, alternateUrls: [], qrSvg: null, port }
    }

    const tz = getTimezone()
    const resetPeriod = getResetPeriod()
    const period = resolvePeriod(resetPeriod, input?.periodKey, tz)
    const mode = input?.mode === 'year' ? 'year' : 'period'
    const year = Number.isInteger(input?.year) ? input!.year! : period.year

    const qs = new URLSearchParams({
      tab: 'ext:family-hub:gratitude',
      print: '1',
      printMode: mode,
      period: period.key,
      year: String(year)
    }).toString()

    const url = `http://${ips[0]}:${port}/?${qs}`
    const alternateUrls = ips.slice(1).map((ip) => `http://${ip}:${port}/?${qs}`)
    const qrSvg = await QRCode.toString(url, { type: 'svg', margin: 1 })
    return { enabled: true, url, alternateUrls, qrSvg, port }
  }

  return {
    getSettings,
    setSettings,
    getTree,
    getYearBooklet,
    createLeaf,
    deleteLeaf,
    getMedia,
    getPrintLink
  }
}
