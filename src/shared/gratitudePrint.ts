import {
  AUTUMN_FALLING_MAPLES,
  DECIDUOUS_BARK_HIGHLIGHTS,
  DECIDUOUS_BRANCHES,
  DECIDUOUS_TRUNK_PATH,
  GRATITUDE_INK,
  LEAF_CARD_PATH,
  MAPLE_PATH,
  PINE_GARLAND_PATHS,
  PINE_LIGHTS,
  PINE_SNOW_PATHS,
  PINE_STAR_POINTS,
  PINE_TIER_PATHS,
  PINE_TRUNK_HIGHLIGHT_PATH,
  PINE_TRUNK_PATH,
  SNOWFLAKE_PATH,
  SPRING_BLOSSOM_ACCENTS,
  SPRING_LEAF_ACCENTS,
  WINTER_BRANCH_SNOW,
  WINTER_SNOW_SPECKS,
  computeShapeTextSpec,
  getCanopyClusters
} from './gratitudeArt'
import { computeGratitudeLayout } from './gratitudeLayout'
import { getSeasonById, type GratitudeSeasonConfig } from './gratitudeSeasons'
import type { GratitudeLeafDto, GratitudeTreeDto } from './types'

const SANS_STACK = "'Nunito Variable', ui-sans-serif, system-ui, -apple-system, sans-serif"
const DISPLAY_STACK = "'Fraunces Variable', Georgia, 'Times New Roman', serif"

export function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function leafDisplayText(leaf: GratitudeLeafDto): string {
  if (leaf.kind === 'text') return leaf.textBody?.trim() || 'Grateful'
  return leaf.caption?.trim() || (leaf.kind === 'drawing' ? 'Drawing' : 'Voice note')
}

function renderTreeSceneSvg(season: GratitudeSeasonConfig, uid: string): string {
  const [c1, , , ] = season.canopy
  const [t1, t2, t3] = season.trunk

  if (season.isPine) {
    const lights = PINE_LIGHTS.map(
      ([lx, ly]) =>
        `<circle cx="${lx}" cy="${ly}" r="8" fill="#FFD54F" opacity="0.30" />` +
        `<circle cx="${lx}" cy="${ly}" r="3.2" fill="#FFF8E1" opacity="0.96" />`
    ).join('')
    const tiers = [
      { d: PINE_TIER_PATHS[0], fill: season.canopy[3] },
      { d: PINE_TIER_PATHS[1], fill: season.canopy[1] },
      { d: PINE_TIER_PATHS[2], fill: c1 },
      { d: PINE_TIER_PATHS[3], fill: season.canopy[2] }
    ]
      .map((t) => `<path d="${t.d}" fill="${t.fill}" />`)
      .join('')
    const snow = PINE_SNOW_PATHS.map(
      (s) =>
        `<path d="${s.d}" fill="none" stroke="#FFFFFF" stroke-width="${s.sw}" stroke-linecap="round" opacity="${s.lightOpacity}" />`
    ).join('')
    const garlands = PINE_GARLAND_PATHS.map(
      (d) => `<path d="${d}" fill="none" stroke="#FFE082" stroke-width="2.5" opacity="0.52" />`
    ).join('')

    return `
      <defs>
        <radialGradient id="pstar-${uid}" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#FFD54F" stop-opacity="0.65" />
          <stop offset="100%" stop-color="#FFD54F" stop-opacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="500" cy="578" rx="375" ry="28" fill="#ECE4D2" opacity="0.85" />
      <ellipse cx="500" cy="582" rx="275" ry="16" fill="#FFFFFF" opacity="0.55" />
      <path d="${PINE_TRUNK_PATH}" fill="${t1}" />
      <path d="${PINE_TRUNK_HIGHLIGHT_PATH}" stroke="${t2}" stroke-width="6" stroke-linecap="round" opacity="0.45" />
      ${tiers}
      ${snow}
      ${garlands}
      ${lights}
      <circle cx="500" cy="64" r="48" fill="url(#pstar-${uid})" />
      <polygon points="${PINE_STAR_POINTS}" fill="#FFB830" stroke="#FFFDF9" stroke-width="3.5" stroke-linejoin="round" />
    `
  }

  const isSpring = season.id === 'spring'
  const isAutumn = season.id === 'autumn'
  const isWinter = season.id === 'winter'

  const canopy = getCanopyClusters(season)
    .map((cl) => `<path d="${cl.d}" fill="${cl.fill}"${cl.opacity !== undefined ? ` opacity="${cl.opacity}"` : ''} />`)
    .join('')
  const branches = DECIDUOUS_BRANCHES.map(
    (b) => `<path d="${b.d}" fill="none" stroke="${t1}" stroke-width="${b.sw}" stroke-linecap="round" />`
  ).join('')
  const barks = DECIDUOUS_BARK_HIGHLIGHTS.map(
    (b) =>
      `<path d="${b.d}" fill="none" stroke="${b.tone === 1 ? t2 : t3}" stroke-width="${b.sw}" stroke-linecap="round" opacity="${b.opacity}" />`
  ).join('')
  const winterSnow = isWinter
    ? WINTER_BRANCH_SNOW.map(
        (s) =>
          `<path d="${s.d}" fill="none" stroke="#FFFFFF" stroke-width="${s.sw}" stroke-linecap="round" opacity="${s.opacity}" />`
      ).join('') +
      WINTER_SNOW_SPECKS.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#FFFFFF" opacity="0.95" />`).join('')
    : ''
  const springAccents = isSpring
    ? SPRING_LEAF_ACCENTS.map(
        ([x, y, r]) =>
          `<path d="M-12,0 Q0,-8 12,0 Q0,8 -12,0 Z" transform="translate(${x},${y}) rotate(${r})" fill="${season.springGreen ?? '#7EC87A'}" />`
      ).join('') +
      SPRING_BLOSSOM_ACCENTS.map(
        ([x, y]) =>
          `<g transform="translate(${x},${y})">` +
          `<circle cx="0" cy="-5.5" r="4.8" fill="#FFFFFF" />` +
          `<circle cx="5.2" cy="-1.7" r="4.8" fill="#FFFFFF" />` +
          `<circle cx="3.2" cy="4.4" r="4.8" fill="#FFFFFF" />` +
          `<circle cx="-3.2" cy="4.4" r="4.8" fill="#FFFFFF" />` +
          `<circle cx="-5.2" cy="-1.7" r="4.8" fill="#FFFFFF" />` +
          `<circle cx="0" cy="0" r="3" fill="#F29CB8" />` +
          `</g>`
      ).join('')
    : ''
  const autumnAccents = isAutumn
    ? AUTUMN_FALLING_MAPLES.map(
        ([x, y, r, col]) =>
          `<g transform="translate(${x},${y}) rotate(${r}) scale(0.18)"><path d="${MAPLE_PATH}" fill="${col}" opacity="0.9" /></g>`
      ).join('')
    : ''

  return `
    <defs>
      <radialGradient id="sky-${season.id}-${uid}" cx="50%" cy="42%" r="55%">
        <stop offset="0%" stop-color="${season.skyGlow}" stop-opacity="0.38" />
        <stop offset="100%" stop-color="${season.skyGlow}" stop-opacity="0" />
      </radialGradient>
    </defs>
    <ellipse cx="500" cy="260" rx="465" ry="260" fill="url(#sky-${season.id}-${uid})" />
    <ellipse cx="500" cy="576" rx="385" ry="30" fill="#ECE4D2" opacity="0.85" />
    <g opacity="${isWinter ? '0.65' : '0.95'}">${canopy}</g>
    <g>
      <path d="${DECIDUOUS_TRUNK_PATH}" fill="${t1}" />
      ${branches}
      ${barks}
      ${winterSnow}
    </g>
    ${springAccents}
    ${autumnAccents}
  `
}

function renderLeafSvg(
  text: string,
  authorName: string,
  x: number,
  y: number,
  rot: number,
  nodeScale: number,
  season: GratitudeSeasonConfig,
  fill: string,
  border: string
): string {
  const spec = computeShapeTextSpec(season.shape, text, authorName)
  const textEls = spec.lines
    .map(
      (ln, i) =>
        `<text x="${spec.textX}" y="${spec.lineYs[i]}" text-anchor="middle" dominant-baseline="central" fill="${GRATITUDE_INK}" font-family="${SANS_STACK}" font-size="${spec.fontSize}" font-weight="800">${escapeXml(ln)}</text>`
    )
    .join('')
  const authorEl =
    spec.authorLine && spec.authorY !== null
      ? `<text x="${spec.textX}" y="${spec.authorY}" text-anchor="middle" dominant-baseline="central" fill="#635B4E" font-family="${SANS_STACK}" font-size="${spec.authorFontSize}" font-weight="700" font-style="italic">${escapeXml(spec.authorLine)}</text>`
      : ''

  if (season.shape === 'ornament') {
    return `
      <g transform="translate(${x.toFixed(2)}, ${y.toFixed(2)}) scale(${nodeScale.toFixed(4)})">
        <circle cx="0" cy="-60" r="5" fill="none" stroke="#DFA330" stroke-width="2.6" />
        <rect x="-11" y="-56" width="22" height="10" rx="3.5" fill="#E3AA3A" stroke="#FFFFFF" stroke-width="2" />
        <circle cx="0" cy="0" r="52" fill="#FFFFFF" />
        <circle cx="0" cy="0" r="48" fill="${fill}" stroke="${border}" stroke-width="2.6" />
        <path d="M-30,-22 A36,36 0 0,1 -10,-35" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" opacity="0.72" />
        ${textEls}${authorEl}
      </g>
    `
  }

  if (season.shape === 'maple') {
    const tilt = rot * 0.6
    return `
      <g transform="translate(${x.toFixed(2)}, ${y.toFixed(2)}) scale(${nodeScale.toFixed(4)}) rotate(${tilt.toFixed(2)})">
        <path d="M0,43 Q-2,55 -6,62" fill="none" stroke="#FFFFFF" stroke-width="9" stroke-linecap="round" />
        <path d="M0,43 Q-2,55 -6,62" fill="none" stroke="${border}" stroke-width="4" stroke-linecap="round" />
        <path d="${MAPLE_PATH}" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="7.5" stroke-linejoin="round" />
        <path d="${MAPLE_PATH}" fill="${fill}" stroke="${border}" stroke-width="2.5" stroke-linejoin="round" />
        <path d="M0,42 L0,30 M0,37 L-11,30 M0,37 L11,30" fill="none" stroke="${border}" stroke-width="1.6" stroke-linecap="round" opacity="0.55" />
        <g transform="rotate(${(-tilt).toFixed(2)})">${textEls}${authorEl}</g>
      </g>
    `
  }

  if (season.shape === 'snowflake') {
    const tilt = rot * 0.4
    const ticks = [0, 60, 120, 180, 240, 300]
      .map(
        (deg) =>
          `<line x1="0" y1="-44" x2="0" y2="-54" transform="rotate(${deg})" stroke="${border}" stroke-width="2" stroke-linecap="round" opacity="0.65" />`
      )
      .join('')
    return `
      <g transform="translate(${x.toFixed(2)}, ${y.toFixed(2)}) scale(${nodeScale.toFixed(4)}) rotate(${tilt.toFixed(2)})">
        <path d="${SNOWFLAKE_PATH}" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="7" stroke-linejoin="round" />
        <path d="${SNOWFLAKE_PATH}" fill="${fill}" stroke="${border}" stroke-width="2.4" stroke-linejoin="round" />
        ${ticks}
        <g transform="rotate(${(-tilt).toFixed(2)})">${textEls}${authorEl}</g>
      </g>
    `
  }

  return `
    <g transform="translate(${x.toFixed(2)}, ${y.toFixed(2)}) scale(${nodeScale.toFixed(4)}) rotate(${rot.toFixed(2)})">
      <path d="M-74,12 Q-84,16 -92,24" fill="none" stroke="#FFFFFF" stroke-width="9" stroke-linecap="round" />
      <path d="M-74,12 Q-84,16 -92,24" fill="none" stroke="${border}" stroke-width="4" stroke-linecap="round" />
      <path d="${LEAF_CARD_PATH}" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="7" stroke-linejoin="round" />
      <path d="${LEAF_CARD_PATH}" fill="${fill}" stroke="${border}" stroke-width="2.5" stroke-linejoin="round" />
      <path d="M-72,11 Q-56,7 -46,6" fill="none" stroke="${border}" stroke-width="2" stroke-linecap="round" opacity="0.72" />
      <path d="M62,-1 Q73,-3 81,-4" fill="none" stroke="${border}" stroke-width="1.8" stroke-linecap="round" opacity="0.65" />
      <g transform="rotate(${(-rot).toFixed(2)})">${textEls}${authorEl}</g>
    </g>
  `
}

export function renderPrintableTreeSvg(input: {
  tree: GratitudeTreeDto
  season?: GratitudeSeasonConfig
  width?: number
  height?: number
}): string {
  const width = input.width ?? 1100
  const height = input.height ?? 850
  const season = input.season ?? getSeasonById(input.tree.period.seasonId)
  const layout = computeGratitudeLayout(input.tree.leaves, season)
  const uid = `pr-${input.tree.period.key.replace(/[^a-z0-9]/gi, '')}`
  const count = input.tree.leaves.length
  const titleText =
    input.tree.period.resetPeriod === 'never'
      ? input.tree.householdLabel
      : `${input.tree.period.label} Gratitude Tree`
  const subtitleText = `${input.tree.householdLabel} · ${count} ${count === 1 ? 'Gratitude Note' : 'Gratitude Notes'}`

  const treeSvg = renderTreeSceneSvg(season, uid)
  const leafSvg = layout.items
    .map((item) =>
      renderLeafSvg(
        leafDisplayText(item.leaf),
        item.leaf.authorName,
        item.x,
        item.y,
        item.rot,
        layout.nodeScale,
        season,
        item.fill,
        item.border
      )
    )
    .join('')

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid meet">
  <rect x="0" y="0" width="${width}" height="${height}" fill="#FFFDF8" />
  <rect x="22" y="22" width="${width - 44}" height="${height - 44}" rx="18" fill="none" stroke="#E3DAC6" stroke-width="2" />
  <text x="${width / 2}" y="68" text-anchor="middle" fill="${GRATITUDE_INK}" font-family="${DISPLAY_STACK}" font-size="34" font-weight="600">${escapeXml(titleText)}</text>
  <text x="${width / 2}" y="96" text-anchor="middle" fill="#756D5F" font-family="${SANS_STACK}" font-size="16" font-weight="700">${escapeXml(subtitleText)}</text>
  <g transform="translate(50, 108)">
    <svg viewBox="0 0 1000 625" width="1000" height="695" preserveAspectRatio="xMidYMid meet">
      ${treeSvg}
      ${leafSvg}
      ${
        count === 0
          ? `<text x="500" y="290" text-anchor="middle" fill="#756D5F" font-family="${DISPLAY_STACK}" font-size="26" font-weight="600">No notes recorded for this period yet.</text>`
          : ''
      }
    </svg>
  </g>
  <text x="${width / 2}" y="${height - 34}" text-anchor="middle" fill="#A89F8D" font-family="${SANS_STACK}" font-size="12" font-weight="700">${escapeXml(`${season.label} · ${season.shapeLabel}`)}</text>
</svg>`
}

export async function svgToPngBlob(svgString: string, width = 2400, height = 1855): Promise<Blob> {
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(svgBlob)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Could not render SVG for PNG export'))
      el.src = url
    })
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D context unavailable')
    ctx.fillStyle = '#FFFDF8'
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(img, 0, 0, width, height)
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob)
        else reject(new Error('Failed to encode PNG'))
      }, 'image/png')
    })
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function printSvgPages(svgStrings: string[]): void {
  const existing = document.getElementById('osl-gratitude-print-root')
  if (existing) existing.remove()

  const root = document.createElement('div')
  root.id = 'osl-gratitude-print-root'
  root.dataset.pages = String(svgStrings.length)
  for (const svg of svgStrings) {
    const page = document.createElement('div')
    page.className = 'osl-print-page'
    page.innerHTML = svg
    root.appendChild(page)
  }
  document.body.classList.add('osl-printing')
  document.body.appendChild(root)

  const cleanup = (): void => {
    window.removeEventListener('afterprint', cleanup)
    document.body.classList.remove('osl-printing')
    root.remove()
  }
  window.addEventListener('afterprint', cleanup)
  window.requestAnimationFrame(() => {
    window.print()
    // Fallback cleanup if afterprint doesn't fire on some mobile browsers
    window.setTimeout(() => {
      if (document.body.contains(root)) cleanup()
    }, 60_000)
  })
}
