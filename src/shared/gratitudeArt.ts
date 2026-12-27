import {
  LEAF_CARD_PATH,
  MAPLE_PATH,
  SNOWFLAKE_PATH,
  scallopCluster,
  wrapLeafLines,
  type GratitudeSeasonConfig,
  type GratitudeShape
} from './gratitudeSeasons'

export const GRATITUDE_INK = '#34302A'

export const PINE_LIGHTS: readonly [number, number][] = [
  [446, 192], [500, 204], [554, 192],
  [388, 278], [456, 294], [544, 294], [612, 278],
  [330, 372], [418, 392], [500, 398], [582, 392], [670, 372],
  [274, 474], [370, 492], [462, 498], [538, 498], [630, 492], [726, 474]
]

export const PINE_TRUNK_PATH = 'M466,496 L534,496 L540,576 Q500,582 460,576 Z'
export const PINE_TRUNK_HIGHLIGHT_PATH = 'M484,504 L481,568'

export const PINE_TIER_PATHS: readonly string[] = [
  'M500,315 C400,372 288,434 198,504 Q245,528 302,516 Q356,538 418,524 Q462,542 500,532 Q538,542 582,524 Q644,538 698,516 Q755,528 802,504 C712,434 600,372 500,315 Z',
  'M500,226 C412,282 316,342 240,410 Q290,432 344,420 Q400,442 456,428 Q500,444 544,428 Q600,442 656,420 Q710,432 760,410 C684,342 588,282 500,226 Z',
  'M500,146 C428,198 352,252 290,316 Q340,336 392,324 Q446,342 500,332 Q554,342 608,324 Q660,336 710,316 C648,252 572,198 500,146 Z',
  'M500,78 C450,126 398,172 350,222 Q396,240 444,230 Q500,246 556,230 Q604,240 650,222 C602,172 550,126 500,78 Z'
]

export const PINE_SNOW_PATHS: readonly { d: string; sw: number; lightOpacity: string; darkClass: string }[] = [
  { d: 'M214,496 Q254,514 294,504', sw: 6, lightOpacity: '0.75', darkClass: 'opacity-75 dark:opacity-35' },
  { d: 'M786,496 Q746,514 706,504', sw: 6, lightOpacity: '0.75', darkClass: 'opacity-75 dark:opacity-35' },
  { d: 'M254,404 Q296,420 338,412', sw: 5.5, lightOpacity: '0.70', darkClass: 'opacity-70 dark:opacity-35' },
  { d: 'M746,404 Q704,420 662,412', sw: 5.5, lightOpacity: '0.70', darkClass: 'opacity-70 dark:opacity-35' }
]

export const PINE_GARLAND_PATHS: readonly string[] = [
  'M364,212 Q500,250 636,212',
  'M306,306 Q500,354 694,306',
  'M256,404 Q500,458 744,404'
]

export const PINE_STAR_POINTS =
  '500,30 510,53 535,55 515,71 522,95 500,82 478,95 485,71 465,55 490,53'

export const DECIDUOUS_TRUNK_PATH =
  'M415,576 C452,556 462,515 462,455 C462,398 456,358 440,326 C406,274 322,250 238,248 C318,236 398,252 446,292 C452,238 440,182 406,126 C448,168 474,218 484,268 C504,208 538,158 588,116 C552,174 532,226 528,282 C586,240 670,226 762,244 C672,256 592,284 554,336 C538,368 534,405 536,458 C538,518 550,556 588,576 C548,568 522,572 500,572 C478,572 452,568 415,576 Z'

export const DECIDUOUS_BRANCHES: readonly { d: string; sw: number }[] = [
  { d: 'M442,348 Q358,312 274,334', sw: 13 },
  { d: 'M554,344 Q640,310 726,334', sw: 13 },
  { d: 'M454,224 Q388,176 324,186', sw: 10 },
  { d: 'M544,218 Q614,172 678,186', sw: 10 },
  { d: 'M352,252 Q305,212 262,208', sw: 7.5 },
  { d: 'M648,248 Q696,208 742,206', sw: 7.5 }
]

export const DECIDUOUS_BARK_HIGHLIGHTS: readonly { d: string; tone: 1 | 2; sw: number; opacity: number }[] = [
  { d: 'M472,562 C472,482 476,396 488,318 C492,292 496,265 498,242', tone: 1, sw: 10, opacity: 0.45 },
  { d: 'M526,562 C522,488 522,408 532,336', tone: 2, sw: 9, opacity: 0.42 },
  { d: 'M498,565 C497,510 500,455 504,405', tone: 2, sw: 4, opacity: 0.32 }
]

export const WINTER_BRANCH_SNOW: readonly { d: string; sw: number; opacity: number }[] = [
  { d: 'M256,244 Q338,236 420,268', sw: 8, opacity: 0.88 },
  { d: 'M582,262 Q664,230 746,240', sw: 8, opacity: 0.88 },
  { d: 'M286,328 Q352,312 426,338', sw: 6.5, opacity: 0.82 },
  { d: 'M572,334 Q648,310 714,328', sw: 6.5, opacity: 0.82 }
]

export const SPRING_LEAF_ACCENTS: readonly [number, number, number][] = [
  [135, 285, -35], [865, 285, 35], [285, 98, -20], [715, 98, 20], [495, 52, 8]
]

export const SPRING_BLOSSOM_ACCENTS: readonly [number, number][] = [
  [165, 205], [255, 118], [425, 84], [585, 90], [750, 130], [845, 222], [210, 362], [798, 354], [500, 192]
]

export const AUTUMN_FALLING_MAPLES: readonly [number, number, number, string][] = [
  [150, 445, -28, '#E6A645'],
  [225, 515, 35, '#D67B39'],
  [780, 460, 25, '#E6A645'],
  [845, 515, -22, '#D67B39']
]

export const WINTER_SNOW_SPECKS: readonly [number, number, number][] = [
  [155, 155, 4.5], [240, 105, 3.5], [375, 78, 4], [645, 86, 4], [775, 138, 4.5],
  [860, 240, 3.5], [145, 355, 4], [845, 375, 4.5], [495, 52, 3.5]
]

export function getCanopyClusters(season: GratitudeSeasonConfig): { d: string; fill: string; opacity?: number }[] {
  const [c1, c2, c3, c4] = season.canopy
  const isWinter = season.id === 'winter'
  const isSpring = season.id === 'spring'
  if (isWinter) {
    return [
      { d: scallopCluster(500, 250, 355, 195, 14, 2), fill: c4, opacity: 0.65 },
      { d: scallopCluster(310, 225, 160, 120, 10, 4), fill: c3, opacity: 0.45 },
      { d: scallopCluster(690, 225, 160, 120, 10, 6), fill: c3, opacity: 0.45 }
    ]
  }
  return [
    { d: scallopCluster(235, 310, 145, 118, 11, 1), fill: c2 },
    { d: scallopCluster(765, 310, 145, 118, 11, 2), fill: c2 },
    { d: scallopCluster(500, 268, 290, 152, 14, 3), fill: c2 },
    { d: scallopCluster(335, 195, 158, 122, 11, 4), fill: c1 },
    { d: scallopCluster(665, 195, 158, 122, 11, 5), fill: c1 },
    { d: scallopCluster(240, 275, 125, 102, 10, 6), fill: c1 },
    { d: scallopCluster(760, 275, 125, 102, 10, 7), fill: c1 },
    { d: scallopCluster(500, 148, 178, 112, 12, 8), fill: c3 },
    { d: scallopCluster(325, 325, 118, 88, 10, 11), fill: c3 },
    { d: scallopCluster(675, 325, 118, 88, 10, 12), fill: c3 },
    { d: scallopCluster(410, 150, 88, 62, 9, 9), fill: c4, opacity: isSpring ? 0.85 : 0.65 },
    { d: scallopCluster(605, 162, 92, 65, 9, 10), fill: c4, opacity: isSpring ? 0.82 : 0.6 }
  ]
}

export interface ShapeTextSpec {
  lines: string[]
  fontSize: number
  lineHeight: number
  textX: number
  lineYs: number[]
  authorLine: string | null
  authorY: number | null
  authorFontSize: number
}

function formatAuthorLabel(raw: string | undefined, maxChars: number): string | null {
  const clean = (raw ?? '').trim().replace(/\s+/g, ' ')
  if (!clean) return null
  const label = `— ${clean}`
  if (label.length <= maxChars) return label
  return `— ${clean.slice(0, Math.max(1, maxChars - 3))}…`
}

export function computeShapeTextSpec(
  shape: GratitudeShape,
  text: string,
  authorName?: string
): ShapeTextSpec {
  const maxChars = shape === 'leaf' ? 13 : 11
  const textX = shape === 'leaf' ? 1 : 0
  const yBias = shape === 'maple' ? 3 : shape === 'leaf' ? 1 : 0
  const authorMaxChars = shape === 'leaf' ? 15 : 12
  const authorLine = formatAuthorLabel(authorName, authorMaxChars)

  if (!authorLine) {
    const lines = wrapLeafLines(text, maxChars, 3)
    const lineHeight = shape === 'ornament' ? 18 : 17.5
    const fontSize = shape === 'ornament' || shape === 'leaf' ? 14 : 13.5
    const startY = -(lines.length - 1) * (lineHeight / 2) + yBias
    return {
      lines,
      fontSize,
      lineHeight,
      textX,
      lineYs: lines.map((_, i) => startY + i * lineHeight),
      authorLine: null,
      authorY: null,
      authorFontSize: 0
    }
  }

  const lines = wrapLeafLines(text, maxChars, 3)
  const isDense = lines.length >= 3
  const fontSize = isDense ? 11.2 : 12.6
  const lineHeight = isDense ? 13.2 : 15
  const authorFontSize = isDense ? 9.2 : 10
  if (lines.length === 1) {
    return {
      lines,
      fontSize,
      lineHeight,
      textX,
      lineYs: [-9 + yBias],
      authorLine,
      authorY: 11 + yBias,
      authorFontSize
    }
  }
  if (lines.length === 2) {
    return {
      lines,
      fontSize,
      lineHeight,
      textX,
      lineYs: [-15 + yBias, 0 + yBias],
      authorLine,
      authorY: 16.5 + yBias,
      authorFontSize
    }
  }
  return {
    lines,
    fontSize,
    lineHeight,
    textX,
    lineYs: [-20.5 + yBias, -7.5 + yBias, 5.5 + yBias],
    authorLine,
    authorY: 20.5 + yBias,
    authorFontSize
  }
}

export { LEAF_CARD_PATH, MAPLE_PATH, SNOWFLAKE_PATH }
