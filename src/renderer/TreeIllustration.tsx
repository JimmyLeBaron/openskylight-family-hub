import { useMemo, useRef, useState } from 'react'
import { currentMonthNumber } from '../shared/dates'
import {
  LEAF_CARD_PATH,
  MAPLE_PATH,
  SNOWFLAKE_PATH,
  getSeasonForMonth,
  leafCanopyPosition,
  scallopCluster,
  tagColorForLeaf,
  wrapLeafLines,
  type GratitudeSeasonConfig
} from '../shared/gratitudeSeasons'
import {
  applyScreenPan,
  clampZoom,
  clientToSvg,
  svgToWorld,
  zoomAroundAnchor,
  type CameraState,
  type SvgSpace
} from '../shared/panZoom'
import type { GratitudeLeafDto } from '../shared/types'
import { getSdk } from './sdk'

const PAGE_SIZE = 48
const KIOSK_SVG_SPACE: SvgSpace = {
  viewW: 1000,
  viewH: 500,
  worldCx: 500,
  worldCy: 295,
  minZoom: 0.75,
  maxZoom: 2.8
}

export function leafDisplayText(leaf: GratitudeLeafDto): string {
  if (leaf.kind === 'text') return leaf.textBody?.trim() || 'Grateful'
  return leaf.caption?.trim() || (leaf.kind === 'drawing' ? 'Drawing' : 'Voice note')
}

export function useCurrentGratitudeSeason(): GratitudeSeasonConfig {
  const month = currentMonthNumber(getSdk().format.ZONE)
  return useMemo(() => getSeasonForMonth(month), [month])
}

export function SeasonalShapeBadge({
  season,
  fill,
  border,
  className = 'h-10 w-10'
}: {
  season: GratitudeSeasonConfig
  fill: string
  border: string
  className?: string
}) {
  return (
    <svg viewBox="-96 -74 192 148" className={`overflow-visible drop-shadow-xs ${className}`} aria-hidden="true">
      {season.shape === 'ornament' && (
        <>
          <circle cx="0" cy="-58" r="7" fill="none" stroke="#DFA330" strokeWidth="4" />
          <rect x="-14" y="-52" width="28" height="12" rx="4" fill="#E3AA3A" />
          <circle cx="0" cy="4" r="52" fill={fill} stroke={border} strokeWidth="6" />
        </>
      )}
      {season.shape === 'maple' && (
        <>
          <path d="M0,43 Q-2,56 -6,64" fill="none" stroke={border} strokeWidth="7" strokeLinecap="round" />
          <path d={MAPLE_PATH} fill={fill} stroke={border} strokeWidth="5.5" strokeLinejoin="round" />
        </>
      )}
      {season.shape === 'snowflake' && (
        <path d={SNOWFLAKE_PATH} fill={fill} stroke={border} strokeWidth="5.5" strokeLinejoin="round" />
      )}
      {season.shape === 'leaf' && (
        <>
          <path d="M-74,12 Q-84,16 -92,24" fill="none" stroke={border} strokeWidth="7" strokeLinecap="round" />
          <path d={LEAF_CARD_PATH} fill={fill} stroke={border} strokeWidth="5.5" strokeLinejoin="round" />
        </>
      )}
    </svg>
  )
}

export function SeasonalTreeScene({ season, uid = 'main' }: { season: GratitudeSeasonConfig; uid?: string }) {
  const [c1, c2, c3, c4] = season.canopy
  const [t1, t2, t3] = season.trunk

  if (season.isPine) {
    const lights: readonly [number, number][] = [
      [446, 192], [500, 204], [554, 192],
      [388, 278], [456, 294], [544, 294], [612, 278],
      [330, 372], [418, 392], [500, 398], [582, 392], [670, 372],
      [274, 474], [370, 492], [462, 498], [538, 498], [630, 492], [726, 474]
    ]
    return (
      <g aria-hidden="true">
        <defs>
          <radialGradient id={`pstar-${uid}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFD54F" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#FFD54F" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse cx="500" cy="578" rx="375" ry="28" className="fill-paper-deep/85" />
        <ellipse cx="500" cy="582" rx="275" ry="16" fill="#FFFFFF" className="opacity-55 dark:opacity-10" />
        <path d="M466,496 L534,496 L540,576 Q500,582 460,576 Z" fill={t1} />
        <path d="M484,504 L481,568" stroke={t2} strokeWidth="6" strokeLinecap="round" opacity="0.45" />
        <path d="M500,315 C400,372 288,434 198,504 Q245,528 302,516 Q356,538 418,524 Q462,542 500,532 Q538,542 582,524 Q644,538 698,516 Q755,528 802,504 C712,434 600,372 500,315 Z" fill={c4} />
        <path d="M500,226 C412,282 316,342 240,410 Q290,432 344,420 Q400,442 456,428 Q500,444 544,428 Q600,442 656,420 Q710,432 760,410 C684,342 588,282 500,226 Z" fill={c2} />
        <path d="M500,146 C428,198 352,252 290,316 Q340,336 392,324 Q446,342 500,332 Q554,342 608,324 Q660,336 710,316 C648,252 572,198 500,146 Z" fill={c1} />
        <path d="M500,78 C450,126 398,172 350,222 Q396,240 444,230 Q500,246 556,230 Q604,240 650,222 C602,172 550,126 500,78 Z" fill={c3} />
        <path d="M214,496 Q254,514 294,504" fill="none" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="round" className="opacity-75 dark:opacity-35" />
        <path d="M786,496 Q746,514 706,504" fill="none" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="round" className="opacity-75 dark:opacity-35" />
        <path d="M254,404 Q296,420 338,412" fill="none" stroke="#FFFFFF" strokeWidth="5.5" strokeLinecap="round" className="opacity-70 dark:opacity-35" />
        <path d="M746,404 Q704,420 662,412" fill="none" stroke="#FFFFFF" strokeWidth="5.5" strokeLinecap="round" className="opacity-70 dark:opacity-35" />
        <path d="M364,212 Q500,250 636,212" fill="none" stroke="#FFE082" strokeWidth="2.5" opacity="0.52" />
        <path d="M306,306 Q500,354 694,306" fill="none" stroke="#FFE082" strokeWidth="2.5" opacity="0.52" />
        <path d="M256,404 Q500,458 744,404" fill="none" stroke="#FFE082" strokeWidth="2.5" opacity="0.52" />
        {lights.map(([lx, ly], idx) => (
          <g key={idx}>
            <circle cx={lx} cy={ly} r="8" fill="#FFD54F" opacity="0.30" />
            <circle cx={lx} cy={ly} r="3.2" fill="#FFF8E1" opacity="0.96" />
          </g>
        ))}
        <circle cx="500" cy="64" r="48" fill={`url(#pstar-${uid})`} />
        <polygon
          points="500,30 510,53 535,55 515,71 522,95 500,82 478,95 485,71 465,55 490,53"
          fill="#FFB830"
          stroke="#FFFDF9"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
      </g>
    )
  }

  const isWinter = season.id === 'winter'
  const isSpring = season.id === 'spring'
  const isAutumn = season.id === 'autumn'

  return (
    <g aria-hidden="true">
      <defs>
        <radialGradient id={`sky-${season.id}-${uid}`} cx="50%" cy="42%" r="55%">
          <stop offset="0%" stopColor={season.skyGlow} stopOpacity="0.38" />
          <stop offset="100%" stopColor={season.skyGlow} stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="500" cy="260" rx="465" ry="260" fill={`url(#sky-${season.id}-${uid})`} className="dark:opacity-30" />
      <ellipse cx="500" cy="576" rx="385" ry="30" className="fill-paper-deep/85" />
      {!isWinter ? (
        <g className="opacity-95 dark:opacity-75">
          <path d={scallopCluster(235, 310, 145, 118, 11, 1)} fill={c2} />
          <path d={scallopCluster(765, 310, 145, 118, 11, 2)} fill={c2} />
          <path d={scallopCluster(500, 268, 290, 152, 14, 3)} fill={c2} />
          <path d={scallopCluster(335, 195, 158, 122, 11, 4)} fill={c1} />
          <path d={scallopCluster(665, 195, 158, 122, 11, 5)} fill={c1} />
          <path d={scallopCluster(240, 275, 125, 102, 10, 6)} fill={c1} />
          <path d={scallopCluster(760, 275, 125, 102, 10, 7)} fill={c1} />
          <path d={scallopCluster(500, 148, 178, 112, 12, 8)} fill={c3} />
          <path d={scallopCluster(325, 325, 118, 88, 10, 11)} fill={c3} />
          <path d={scallopCluster(675, 325, 118, 88, 10, 12)} fill={c3} />
          <path d={scallopCluster(410, 150, 88, 62, 9, 9)} fill={c4} opacity={isSpring ? 0.85 : 0.65} />
          <path d={scallopCluster(605, 162, 92, 65, 9, 10)} fill={c4} opacity={isSpring ? 0.82 : 0.6} />
        </g>
      ) : (
        <g className="opacity-65 dark:opacity-35">
          <path d={scallopCluster(500, 250, 355, 195, 14, 2)} fill={c4} opacity="0.65" />
          <path d={scallopCluster(310, 225, 160, 120, 10, 4)} fill={c3} opacity="0.45" />
          <path d={scallopCluster(690, 225, 160, 120, 10, 6)} fill={c3} opacity="0.45" />
        </g>
      )}
      <g>
        <path d="M415,576 C452,556 462,515 462,455 C462,398 456,358 440,326 C406,274 322,250 238,248 C318,236 398,252 446,292 C452,238 440,182 406,126 C448,168 474,218 484,268 C504,208 538,158 588,116 C552,174 532,226 528,282 C586,240 670,226 762,244 C672,256 592,284 554,336 C538,368 534,405 536,458 C538,518 550,556 588,576 C548,568 522,572 500,572 C478,572 452,568 415,576 Z" fill={t1} />
        <path d="M442,348 Q358,312 274,334" fill="none" stroke={t1} strokeWidth="13" strokeLinecap="round" />
        <path d="M554,344 Q640,310 726,334" fill="none" stroke={t1} strokeWidth="13" strokeLinecap="round" />
        <path d="M454,224 Q388,176 324,186" fill="none" stroke={t1} strokeWidth="10" strokeLinecap="round" />
        <path d="M544,218 Q614,172 678,186" fill="none" stroke={t1} strokeWidth="10" strokeLinecap="round" />
        <path d="M352,252 Q305,212 262,208" fill="none" stroke={t1} strokeWidth="7.5" strokeLinecap="round" />
        <path d="M648,248 Q696,208 742,206" fill="none" stroke={t1} strokeWidth="7.5" strokeLinecap="round" />
        <path d="M472,562 C472,482 476,396 488,318 C492,292 496,265 498,242" fill="none" stroke={t2} strokeWidth="10" strokeLinecap="round" opacity="0.45" />
        <path d="M526,562 C522,488 522,408 532,336" fill="none" stroke={t3} strokeWidth="9" strokeLinecap="round" opacity="0.42" />
        <path d="M498,565 C497,510 500,455 504,405" fill="none" stroke={t3} strokeWidth="4" strokeLinecap="round" opacity="0.32" />
        {isWinter && (
          <>
            <path d="M256,244 Q338,236 420,268" fill="none" stroke="#FFFFFF" strokeWidth="8" strokeLinecap="round" opacity="0.88" />
            <path d="M582,262 Q664,230 746,240" fill="none" stroke="#FFFFFF" strokeWidth="8" strokeLinecap="round" opacity="0.88" />
            <path d="M286,328 Q352,312 426,338" fill="none" stroke="#FFFFFF" strokeWidth="6.5" strokeLinecap="round" opacity="0.82" />
            <path d="M572,334 Q648,310 714,328" fill="none" stroke="#FFFFFF" strokeWidth="6.5" strokeLinecap="round" opacity="0.82" />
          </>
        )}
      </g>
      {isSpring && (
        <g>
          {([[135, 285, -35], [865, 285, 35], [285, 98, -20], [715, 98, 20], [495, 52, 8]] as const).map(([x, y, r], i) => (
            <path key={`sp-${i}`} d="M-12,0 Q0,-8 12,0 Q0,8 -12,0 Z" transform={`translate(${x},${y}) rotate(${r})`} fill={season.springGreen ?? '#7EC87A'} />
          ))}
          {([[165, 205], [255, 118], [425, 84], [585, 90], [750, 130], [845, 222], [210, 362], [798, 354], [500, 192]] as const).map(([x, y], i) => (
            <g key={`bl-${i}`} transform={`translate(${x},${y})`}>
              <circle cx="0" cy="-5.5" r="4.8" fill="#FFFFFF" />
              <circle cx="5.2" cy="-1.7" r="4.8" fill="#FFFFFF" />
              <circle cx="3.2" cy="4.4" r="4.8" fill="#FFFFFF" />
              <circle cx="-3.2" cy="4.4" r="4.8" fill="#FFFFFF" />
              <circle cx="-5.2" cy="-1.7" r="4.8" fill="#FFFFFF" />
              <circle cx="0" cy="0" r="3" fill="#F29CB8" />
            </g>
          ))}
        </g>
      )}
      {isAutumn && (
        <g>
          {([[150, 445, -28, '#E6A645'], [225, 515, 35, '#D67B39'], [780, 460, 25, '#E6A645'], [845, 515, -22, '#D67B39']] as const).map(([x, y, r, col], i) => (
            <g key={`fl-${i}`} transform={`translate(${x},${y}) rotate(${r}) scale(0.18)`}>
              <path d={MAPLE_PATH} fill={col} opacity="0.9" />
            </g>
          ))}
        </g>
      )}
      {isWinter && (
        <g>
          {([[155, 155, 4.5], [240, 105, 3.5], [375, 78, 4], [645, 86, 4], [775, 138, 4.5], [860, 240, 3.5], [145, 355, 4], [845, 375, 4.5], [495, 52, 3.5]] as const).map(([x, y, r], i) => (
            <circle key={`sn-${i}`} cx={x} cy={y} r={r} fill="#FFFFFF" className="opacity-95 dark:opacity-55" />
          ))}
        </g>
      )}
    </g>
  )
}

export function ReadableSeasonalLeaf({
  text,
  x,
  y,
  rot = 0,
  nodeScale = 1,
  season,
  fill,
  border,
  onClick
}: {
  text: string
  x: number
  y: number
  rot?: number
  nodeScale?: number
  season: GratitudeSeasonConfig
  fill: string
  border: string
  onClick?: () => void
}) {
  const ink = '#34302A'
  const interactiveCls = onClick ? 'cursor-pointer transition-opacity hover:opacity-95' : ''

  if (season.shape === 'ornament') {
    const lines = wrapLeafLines(text, 12, 3)
    const startY = -(lines.length - 1) * 9
    return (
      <g transform={`translate(${x}, ${y}) scale(${nodeScale})`} onClick={onClick} className={interactiveCls} role={onClick ? 'button' : undefined} aria-label={onClick ? text : undefined}>
        <circle cx="0" cy="-60" r="5" fill="none" stroke="#DFA330" strokeWidth="2.6" />
        <rect x="-11" y="-56" width="22" height="10" rx="3.5" fill="#E3AA3A" className="stroke-white dark:stroke-[#F5EFE6]" strokeWidth="2" />
        <circle cx="0" cy="0" r="52" className="fill-white dark:fill-[#F5EFE6]" />
        <circle cx="0" cy="0" r="48" fill={fill} stroke={border} strokeWidth="2.6" />
        <path d="M-30,-22 A36,36 0 0,1 -10,-35" fill="none" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" opacity="0.72" />
        {lines.map((ln, i) => (
          <text key={i} x="0" y={startY + i * 18} textAnchor="middle" dominantBaseline="central" fill={ink} fontSize="14" fontWeight="800" className="select-none font-sans">
            {ln}
          </text>
        ))}
      </g>
    )
  }

  if (season.shape === 'maple') {
    const lines = wrapLeafLines(text, 12, 3)
    const startY = -(lines.length - 1) * 8.5 + 3
    const tilt = rot * 0.6
    return (
      <g transform={`translate(${x}, ${y}) scale(${nodeScale}) rotate(${tilt})`} onClick={onClick} className={interactiveCls} role={onClick ? 'button' : undefined} aria-label={onClick ? text : undefined}>
        <path d="M0,43 Q-2,55 -6,62" fill="none" className="stroke-white dark:stroke-[#F5EFE6]" strokeWidth="9" strokeLinecap="round" />
        <path d="M0,43 Q-2,55 -6,62" fill="none" stroke={border} strokeWidth="4" strokeLinecap="round" />
        <path d={MAPLE_PATH} className="fill-white stroke-white dark:fill-[#F5EFE6] dark:stroke-[#F5EFE6]" strokeWidth="7.5" strokeLinejoin="round" />
        <path d={MAPLE_PATH} fill={fill} stroke={border} strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M0,42 L0,30 M0,37 L-11,30 M0,37 L11,30" fill="none" stroke={border} strokeWidth="1.6" strokeLinecap="round" opacity="0.55" />
        <g transform={`rotate(${-tilt})`}>
          {lines.map((ln, i) => (
            <text key={i} x="0" y={startY + i * 17.5} textAnchor="middle" dominantBaseline="central" fill={ink} fontSize="13.5" fontWeight="800" className="select-none font-sans">
              {ln}
            </text>
          ))}
        </g>
      </g>
    )
  }

  if (season.shape === 'snowflake') {
    const lines = wrapLeafLines(text, 12, 3)
    const startY = -(lines.length - 1) * 8.5
    const tilt = rot * 0.4
    return (
      <g transform={`translate(${x}, ${y}) scale(${nodeScale}) rotate(${tilt})`} onClick={onClick} className={interactiveCls} role={onClick ? 'button' : undefined} aria-label={onClick ? text : undefined}>
        <path d={SNOWFLAKE_PATH} className="fill-white stroke-white dark:fill-[#F5EFE6] dark:stroke-[#F5EFE6]" strokeWidth="7" strokeLinejoin="round" />
        <path d={SNOWFLAKE_PATH} fill={fill} stroke={border} strokeWidth="2.4" strokeLinejoin="round" />
        {[0, 60, 120, 180, 240, 300].map((deg) => (
          <line key={deg} x1="0" y1="-44" x2="0" y2="-54" transform={`rotate(${deg})`} stroke={border} strokeWidth="2" strokeLinecap="round" opacity="0.65" />
        ))}
        <g transform={`rotate(${-tilt})`}>
          {lines.map((ln, i) => (
            <text key={i} x="0" y={startY + i * 17.5} textAnchor="middle" dominantBaseline="central" fill={ink} fontSize="13.5" fontWeight="800" className="select-none font-sans">
              {ln}
            </text>
          ))}
        </g>
      </g>
    )
  }

  const lines = wrapLeafLines(text, 13, 3)
  const startY = -(lines.length - 1) * 8.5 + 1
  return (
    <g transform={`translate(${x}, ${y}) scale(${nodeScale}) rotate(${rot})`} onClick={onClick} className={interactiveCls} role={onClick ? 'button' : undefined} aria-label={onClick ? text : undefined}>
      <path d="M-74,12 Q-84,16 -92,24" fill="none" className="stroke-white dark:stroke-[#F5EFE6]" strokeWidth="9" strokeLinecap="round" />
      <path d="M-74,12 Q-84,16 -92,24" fill="none" stroke={border} strokeWidth="4" strokeLinecap="round" />
      <path d={LEAF_CARD_PATH} className="fill-white stroke-white dark:fill-[#F5EFE6] dark:stroke-[#F5EFE6]" strokeWidth="7" strokeLinejoin="round" />
      <path d={LEAF_CARD_PATH} fill={fill} stroke={border} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M-72,11 Q-56,7 -46,6" fill="none" stroke={border} strokeWidth="2" strokeLinecap="round" opacity="0.72" />
      <path d="M62,-1 Q73,-3 81,-4" fill="none" stroke={border} strokeWidth="1.8" strokeLinecap="round" opacity="0.65" />
      <g transform={`rotate(${-rot})`}>
        {lines.map((ln, i) => (
          <text key={i} x="1" y={startY + i * 17.5} textAnchor="middle" dominantBaseline="central" fill={ink} fontSize="14" fontWeight="800" className="select-none font-sans">
            {ln}
          </text>
        ))}
      </g>
    </g>
  )
}

export function TreeIllustration({
  leaves,
  season,
  onSelectLeaf,
  emptyHint
}: {
  leaves: GratitudeLeafDto[]
  season: GratitudeSeasonConfig
  onSelectLeaf: (leaf: GratitudeLeafDto) => void
  emptyHint: string
}) {
  const [page, setPage] = useState(0)
  const totalPages = Math.max(1, Math.ceil(leaves.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages - 1)
  const visibleLeaves = leaves.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE)

  const defaultCam: CameraState = season.isPine
    ? { zoom: 0.94, panX: 0, panY: 8 }
    : { zoom: 1.18, panX: 0, panY: 54 }
  const [cam, setCam] = useState<CameraState>(defaultCam)

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map())
  const dragOriginRef = useRef<{ x: number; y: number; panX: number; panY: number; moved: boolean } | null>(null)
  const pinchOriginRef = useRef<{ dist: number; zoom: number; anchorWorld: { x: number; y: number } } | null>(null)
  const suppressClickRef = useRef(false)

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    e.currentTarget.setPointerCapture(e.pointerId)
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointersRef.current.size === 1) {
      dragOriginRef.current = { x: e.clientX, y: e.clientY, panX: cam.panX, panY: cam.panY, moved: false }
      pinchOriginRef.current = null
    } else if (pointersRef.current.size === 2) {
      const [a, b] = Array.from(pointersRef.current.values())
      const rect = e.currentTarget.getBoundingClientRect()
      const midSvg = clientToSvg((a!.x + b!.x) / 2, (a!.y + b!.y) / 2, rect, KIOSK_SVG_SPACE)
      pinchOriginRef.current = {
        dist: Math.hypot(a!.x - b!.x, a!.y - b!.y),
        zoom: cam.zoom,
        anchorWorld: svgToWorld(midSvg.x, midSvg.y, cam, KIOSK_SVG_SPACE)
      }
      dragOriginRef.current = null
      suppressClickRef.current = true
    }
  }

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (!pointersRef.current.has(e.pointerId)) return
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const rect = e.currentTarget.getBoundingClientRect()

    if (pointersRef.current.size >= 2 && pinchOriginRef.current) {
      const [a, b] = Array.from(pointersRef.current.values())
      const dist = Math.hypot(a!.x - b!.x, a!.y - b!.y)
      if (pinchOriginRef.current.dist > 10) {
        const midSvg = clientToSvg((a!.x + b!.x) / 2, (a!.y + b!.y) / 2, rect, KIOSK_SVG_SPACE)
        const nextZoom = pinchOriginRef.current.zoom * (dist / pinchOriginRef.current.dist)
        setCam(zoomAroundAnchor(pinchOriginRef.current.anchorWorld, midSvg, nextZoom, KIOSK_SVG_SPACE))
      }
      suppressClickRef.current = true
      return
    }

    if (dragOriginRef.current) {
      const dx = e.clientX - dragOriginRef.current.x
      const dy = e.clientY - dragOriginRef.current.y
      if (Math.hypot(dx, dy) > 7) {
        dragOriginRef.current.moved = true
        suppressClickRef.current = true
      }
      if (dragOriginRef.current.moved) {
        const { panX, panY } = applyScreenPan(dragOriginRef.current, dx, dy, cam.zoom, rect, KIOSK_SVG_SPACE)
        setCam((prev) => ({ ...prev, panX, panY }))
      }
    }
  }

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>): void => {
    pointersRef.current.delete(e.pointerId)
    if (pointersRef.current.size < 2) {
      pinchOriginRef.current = null
      if (pointersRef.current.size === 1) {
        const [rem] = Array.from(pointersRef.current.values())
        dragOriginRef.current = { x: rem!.x, y: rem!.y, panX: cam.panX, panY: cam.panY, moved: true }
      }
    }
    if (pointersRef.current.size === 0) {
      dragOriginRef.current = null
      window.setTimeout(() => {
        suppressClickRef.current = false
      }, 40)
    }
  }

  const onWheel = (e: React.WheelEvent<HTMLDivElement>): void => {
    e.preventDefault()
    const rect = e.currentTarget.getBoundingClientRect()
    const cursorSvg = clientToSvg(e.clientX, e.clientY, rect, KIOSK_SVG_SPACE)
    const anchorWorld = svgToWorld(cursorSvg.x, cursorSvg.y, cam, KIOSK_SVG_SPACE)
    const nextZoom = clampZoom(+(cam.zoom + (e.deltaY < 0 ? 0.16 : -0.16)).toFixed(2), KIOSK_SVG_SPACE)
    setCam(zoomAroundAnchor(anchorWorld, cursorSvg, nextZoom, KIOSK_SVG_SPACE))
  }

  const nodeScale = visibleLeaves.length > 28 ? 0.78 : visibleLeaves.length > 14 ? 0.88 : 1
  const zoomPercent = Math.round((cam.zoom / defaultCam.zoom) * 100)

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-card bg-card shadow-card">
      <div
        className="relative min-h-0 w-full flex-1 cursor-grab overflow-hidden active:cursor-grabbing"
        style={{ touchAction: 'none' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
      >
        <svg viewBox="0 0 1000 500" preserveAspectRatio="xMidYMid meet" className="block h-full w-full select-none">
          <g transform={`translate(${500 + cam.panX}, ${250 + cam.panY}) scale(${cam.zoom}) translate(-500, -295)`}>
            <SeasonalTreeScene season={season} uid="kiosk" />
            {visibleLeaves.map((leaf, idx) => {
              const pos = leafCanopyPosition(idx, leaf.id, season.isPine)
              const pal = tagColorForLeaf(season, leaf.id, idx)
              return (
                <ReadableSeasonalLeaf
                  key={leaf.id}
                  text={leafDisplayText(leaf)}
                  x={pos.x}
                  y={pos.y}
                  rot={pos.rot}
                  nodeScale={nodeScale}
                  season={season}
                  fill={pal.fill}
                  border={pal.border}
                  onClick={() => {
                    if (suppressClickRef.current) return
                    onSelectLeaf(leaf)
                  }}
                />
              )
            })}
          </g>
        </svg>

        {leaves.length === 0 && (
          <div className="pointer-events-none absolute inset-x-0 top-[36%] flex justify-center px-6">
            <div className="rounded-2xl bg-card/92 px-6 py-4 text-center shadow-card">
              <p className="font-display text-2xl font-semibold text-ink">A bare tree waiting to bloom</p>
              <p className="mt-1 text-base font-semibold text-ink-soft">{emptyHint}</p>
            </div>
          </div>
        )}

        <div className="absolute right-4 bottom-3 flex items-center gap-1.5 rounded-full border border-line bg-card/95 px-2 py-1.5 shadow-card backdrop-blur-sm">
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => setCam((prev) => ({ ...prev, zoom: clampZoom(+(prev.zoom - 0.2).toFixed(2), KIOSK_SVG_SPACE) }))}
            className="pressable flex h-9 w-9 items-center justify-center rounded-full bg-paper-deep text-lg font-extrabold text-ink"
          >
            −
          </button>
          <span className="min-w-12 text-center text-sm font-extrabold tabular-nums text-ink-soft">{zoomPercent}%</span>
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => setCam((prev) => ({ ...prev, zoom: clampZoom(+(prev.zoom + 0.2).toFixed(2), KIOSK_SVG_SPACE) }))}
            className="pressable flex h-9 w-9 items-center justify-center rounded-full bg-paper-deep text-lg font-extrabold text-ink"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => setCam(defaultCam)}
            className="pressable ml-0.5 h-9 rounded-full bg-paper-deep px-3 text-xs font-extrabold text-ink-soft"
          >
            Reset
          </button>
        </div>

        <div className="absolute bottom-3 left-4 flex items-center gap-3 rounded-full border border-line bg-card/92 px-3.5 py-1.5 text-sm font-bold text-ink-faint shadow-xs backdrop-blur-sm">
          <span>
            {season.label} · {season.shapeLabel}
          </span>
          <span>·</span>
          <span className="tabular-nums text-ink-soft">
            {leaves.length} {leaves.length === 1 ? 'note' : 'notes'}
          </span>
          {totalPages > 1 && (
            <>
              <span>·</span>
              <button
                type="button"
                disabled={safePage === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="pressable rounded-md bg-paper-deep px-2 py-0.5 text-xs font-extrabold text-ink disabled:opacity-35"
              >
                ←
              </button>
              <span className="text-xs tabular-nums">
                {safePage + 1}/{totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages - 1}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                className="pressable rounded-md bg-paper-deep px-2 py-0.5 text-xs font-extrabold text-ink disabled:opacity-35"
              >
                →
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
