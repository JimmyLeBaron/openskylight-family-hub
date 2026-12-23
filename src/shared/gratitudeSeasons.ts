export type GratitudeSeasonId = 'spring' | 'summer' | 'autumn' | 'christmas' | 'winter'
export type GratitudeShape = 'leaf' | 'maple' | 'ornament' | 'snowflake'

export interface SeasonalTagColor {
  fill: string
  border: string
}

export interface GratitudeSeasonConfig {
  id: GratitudeSeasonId
  label: string
  months: string
  shape: GratitudeShape
  shapeLabel: string
  isPine: boolean
  skyGlow: string
  canopy: readonly [string, string, string, string]
  springGreen?: string
  trunk: readonly [string, string, string]
  ground: string
  tagPalette: readonly SeasonalTagColor[]
}

export const GRATITUDE_SEASONS: readonly GratitudeSeasonConfig[] = [
  {
    id: 'spring',
    label: 'Spring',
    months: 'Mar – May',
    shape: 'leaf',
    shapeLabel: 'Spring Leaves',
    isPine: false,
    skyGlow: '#FCE4EC',
    canopy: ['#F6B7C9', '#E691AD', '#FBD4E0', '#FFF0F5'],
    springGreen: '#7EC87A',
    trunk: ['#785741', '#997257', '#5B402E'],
    ground: '#EDE7E1',
    tagPalette: [
      { fill: '#FFF5F8', border: '#E489A7' },
      { fill: '#E7F6E5', border: '#75BD73' },
      { fill: '#FFF8E6', border: '#E3B662' },
      { fill: '#FDE6EE', border: '#DF7FA0' },
      { fill: '#EBF5F0', border: '#74B59A' }
    ]
  },
  {
    id: 'summer',
    label: 'Summer',
    months: 'Jun – Aug',
    shape: 'leaf',
    shapeLabel: 'Summer Leaves',
    isPine: false,
    skyGlow: '#FFF3C4',
    canopy: ['#4E9A57', '#387D44', '#6FB56E', '#8BC67B'],
    trunk: ['#72503B', '#926B51', '#543928'],
    ground: '#E7E1D1',
    tagPalette: [
      { fill: '#E3F5DF', border: '#5FAE5C' },
      { fill: '#FFF7DF', border: '#DFAF4B' },
      { fill: '#DDF2EA', border: '#57A58B' },
      { fill: '#EFF7DB', border: '#8AB552' },
      { fill: '#E4F3FA', border: '#61A8CC' }
    ]
  },
  {
    id: 'autumn',
    label: 'Autumn',
    months: 'Sep – Nov',
    shape: 'maple',
    shapeLabel: 'Maple Leaves',
    isPine: false,
    skyGlow: '#FFE0B2',
    canopy: ['#D67B39', '#B95429', '#E6A645', '#D9943B'],
    trunk: ['#6C4A36', '#8B6249', '#4E3424'],
    ground: '#EBDDCB',
    tagPalette: [
      { fill: '#FFF0D4', border: '#DD9535' },
      { fill: '#FDE2CF', border: '#D46E38' },
      { fill: '#FADCD6', border: '#C95A42' },
      { fill: '#FFF6D6', border: '#D4A838' },
      { fill: '#F2E7CF', border: '#B28A48' }
    ]
  },
  {
    id: 'christmas',
    label: 'Christmas',
    months: 'December',
    shape: 'ornament',
    shapeLabel: 'Ornaments',
    isPine: true,
    skyGlow: '#FFF3C4',
    canopy: ['#265F46', '#1D4C37', '#357859', '#163D2C'],
    trunk: ['#6B4935', '#896148', '#4D3323'],
    ground: '#ECE8E1',
    tagPalette: [
      { fill: '#FDE2E2', border: '#D15B5B' },
      { fill: '#FFF3D4', border: '#D9A338' },
      { fill: '#E0F2E8', border: '#4E9970' },
      { fill: '#E2F0FA', border: '#5A9BD4' },
      { fill: '#FBE5EC', border: '#C96889' }
    ]
  },
  {
    id: 'winter',
    label: 'Winter',
    months: 'Jan – Feb',
    shape: 'snowflake',
    shapeLabel: 'Snowflakes',
    isPine: false,
    skyGlow: '#CFE0EE',
    canopy: ['#8BA5B8', '#6E899E', '#B4C9D8', '#DDE8F0'],
    trunk: ['#6B584C', '#887264', '#4F4037'],
    ground: '#E5EBF0',
    tagPalette: [
      { fill: '#F4F9FD', border: '#7FA9C9' },
      { fill: '#E6F2FA', border: '#6A9AC0' },
      { fill: '#EEF0FA', border: '#8B98C9' },
      { fill: '#F8FBFE', border: '#95B5CE' },
      { fill: '#E5F5F7', border: '#6DA9B5' }
    ]
  }
] as const

export function getSeasonById(id: GratitudeSeasonId): GratitudeSeasonConfig {
  return GRATITUDE_SEASONS.find((s) => s.id === id) ?? GRATITUDE_SEASONS[1]!
}

/** Map calendar month (1–12) to its seasonal Gratitude Tree theme. */
export function getSeasonForMonth(month1To12: number): GratitudeSeasonConfig {
  if (month1To12 === 12) return getSeasonById('christmas')
  if (month1To12 === 1 || month1To12 === 2) return getSeasonById('winter')
  if (month1To12 >= 3 && month1To12 <= 5) return getSeasonById('spring')
  if (month1To12 >= 6 && month1To12 <= 8) return getSeasonById('summer')
  return getSeasonById('autumn')
}

/** Pointed botanical leaf silhouette (Spring & Summer). */
export const LEAF_CARD_PATH =
  'M-76,12 C-66,-32 -16,-50 32,-38 C56,-32 76,-16 86,-4 C74,18 50,42 12,44 C-32,46 -64,34 -76,12 Z'

/** Plump 5-lobe Scandinavian Maple Leaf silhouette (Autumn). */
export const MAPLE_PATH =
  'M0,-62 C10,-46 18,-40 24,-34 C38,-44 54,-46 66,-38 C58,-22 54,-12 52,-4 C68,-4 80,4 82,16 C64,26 48,28 38,30 C42,40 38,48 28,50 C14,46 6,42 0,44 C-6,42 -14,46 -28,50 C-38,48 -42,40 -38,30 C-48,28 -64,26 -82,16 C-80,4 -68,-4 -52,-4 C-54,-12 -58,-22 -66,-38 C-54,-46 -38,-44 -24,-34 C-18,-40 -10,-46 0,-62 Z'

/** Plump 6-pointed Snowflake Medallion silhouette (Winter). */
export const SNOWFLAKE_PATH = (() => {
  const d: string[] = []
  for (let i = 0; i < 12; i++) {
    const a = ((i * 30 - 90) * Math.PI) / 180
    const r = i % 2 === 0 ? 60 : 44
    const x = Math.cos(a) * r
    const y = Math.sin(a) * r
    d.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`)
  }
  return d.join(' ') + ' Z'
})()

/** Organic scalloped foliage cluster path (no plain circles). */
export function scallopCluster(cx: number, cy: number, rx: number, ry: number, bumps = 10, seed = 0): string {
  const pts: string[] = []
  for (let i = 0; i < bumps; i++) {
    const a1 = (i / bumps) * Math.PI * 2
    const a2 = ((i + 1) / bumps) * Math.PI * 2
    const am = (a1 + a2) / 2
    const wob = 1 + Math.sin(i * 2.3 + seed) * 0.08
    const x1 = cx + Math.cos(a1) * rx * 0.88
    const y1 = cy + Math.sin(a1) * ry * 0.88
    const xm = cx + Math.cos(am) * rx * 1.12 * wob
    const ym = cy + Math.sin(am) * ry * 1.12 * wob
    const x2 = cx + Math.cos(a2) * rx * 0.88
    const y2 = cy + Math.sin(a2) * ry * 0.88
    if (i === 0) pts.push(`M${x1.toFixed(1)},${y1.toFixed(1)}`)
    pts.push(`Q${xm.toFixed(1)},${ym.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`)
  }
  return pts.join(' ') + ' Z'
}

export function hashGratitudeId(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return Math.abs(h)
}

export function wrapLeafLines(text: string, maxChars: number, maxLines: number): string[] {
  const clean = text.trim().replace(/\s+/g, ' ')
  if (!clean) return ['Grateful']
  const words = clean.split(' ')
  const lines: string[] = []
  let cur = ''
  for (const w of words) {
    const word = w.length > maxChars ? w.slice(0, maxChars - 1) + '…' : w
    const next = cur ? `${cur} ${word}` : word
    if (next.length <= maxChars) {
      cur = next
    } else {
      if (cur) lines.push(cur)
      cur = word
      if (lines.length === maxLines - 1) break
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur)
  if (lines.join(' ').length < clean.length && lines.length > 0) {
    const last = lines[lines.length - 1]!
    if (!last.endsWith('…')) {
      lines[lines.length - 1] = last.replace(/[.,!?;:]?$/, '') + '…'
    }
  }
  return lines
}

export function tagColorForLeaf(season: GratitudeSeasonConfig, id: string, index: number): SeasonalTagColor {
  const palette = season.tagPalette
  const idx = (index + (hashGratitudeId(id) % palette.length)) % palette.length
  return palette[idx]!
}

const DECIDUOUS_PRIME: readonly { x: number; y: number; rot: number }[] = [
  { x: 500, y: 126, rot: -5 },
  { x: 312, y: 166, rot: -11 },
  { x: 688, y: 166, rot: 10 },
  { x: 192, y: 274, rot: -13 },
  { x: 404, y: 244, rot: 5 },
  { x: 598, y: 244, rot: -6 },
  { x: 808, y: 274, rot: 12 },
  { x: 282, y: 374, rot: -8 },
  { x: 500, y: 344, rot: 3 },
  { x: 718, y: 374, rot: 8 },
  { x: 162, y: 192, rot: -14 },
  { x: 838, y: 192, rot: 14 }
]

const PINE_PRIME: readonly { x: number; y: number; rot: number }[] = [
  { x: 500, y: 176, rot: 0 },
  { x: 418, y: 252, rot: 0 },
  { x: 582, y: 252, rot: 0 },
  { x: 348, y: 336, rot: 0 },
  { x: 500, y: 320, rot: 0 },
  { x: 652, y: 336, rot: 0 },
  { x: 288, y: 428, rot: 0 },
  { x: 426, y: 418, rot: 0 },
  { x: 574, y: 418, rot: 0 },
  { x: 712, y: 428, rot: 0 },
  { x: 236, y: 486, rot: 0 },
  { x: 764, y: 486, rot: 0 }
]

/** Deterministic well-spaced position on the 1000×625 tree world. */
export function leafCanopyPosition(
  index: number,
  seed: string,
  isPine: boolean
): { x: number; y: number; rot: number } {
  const prime = isPine ? PINE_PRIME : DECIDUOUS_PRIME
  if (index < prime.length) return prime[index]!

  const extra = index - prime.length
  const h = hashGratitudeId(seed)
  if (isPine) {
    // Spread across the triangular pine silhouette from y=190..485
    const t = Math.min(0.96, 0.25 + ((extra * 0.6180339887) % 1) * 0.72)
    const y = 165 + t * 320
    const halfWidth = 75 + t * 235
    const side = ((extra * 2.3999632) % (Math.PI * 2))
    const x = 500 + Math.cos(side) * halfWidth * 0.88
    return { x: Math.max(210, Math.min(790, x)), y: Math.max(165, Math.min(488, y)), rot: 0 }
  }

  const golden = 2.399963229728653
  const r = Math.min(0.95, 0.28 + Math.sqrt((extra + 1) / 36) * 0.66)
  const angle = extra * golden + ((h % 360) * Math.PI) / 180 * 0.08
  const x = 500 + Math.cos(angle) * 335 * r
  const y = 250 + Math.sin(angle) * 160 * r
  const rot = ((h % 28) - 14)
  return { x: Math.max(145, Math.min(855, x)), y: Math.max(96, Math.min(405, y)), rot }
}
