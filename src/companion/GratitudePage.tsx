import { useMemo, useRef, useState } from 'react'
import { currentMonthNumber, currentYear } from '../shared/dates'
import { formatLongDate, formatShortDate } from '../shared/format'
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
import type { GratitudeCreateInput, GratitudeHouseholdDto, GratitudeLeafDto, GratitudeTreeDto } from '../shared/types'
import { useCompMutation, useCompQuery } from './sdk'
import { Card, EmptyNote, GhostButton, PrimaryButton } from './ui'

const PHONE_SVG_SPACE: SvgSpace = {
  viewW: 1000,
  viewH: 540,
  worldCx: 500,
  worldCy: 295,
  minZoom: 0.75,
  maxZoom: 2.8
}

function displayText(leaf: GratitudeLeafDto): string {
  if (leaf.kind === 'text') return leaf.textBody?.trim() || 'Grateful'
  return leaf.caption?.trim() || (leaf.kind === 'drawing' ? 'Drawing' : 'Voice note')
}

function SeasonalMiniShape({
  season,
  fill,
  border,
  className = 'h-9 w-9'
}: {
  season: GratitudeSeasonConfig
  fill: string
  border: string
  className?: string
}) {
  return (
    <svg viewBox="-96 -74 192 148" className={`overflow-visible ${className}`} aria-hidden="true">
      {season.shape === 'ornament' && (
        <>
          <circle cx="0" cy="-58" r="7" fill="none" stroke="#DFA330" strokeWidth="4" />
          <rect x="-14" y="-52" width="28" height="12" rx="4" fill="#E3AA3A" />
          <circle cx="0" cy="4" r="52" fill={fill} stroke={border} strokeWidth="6" />
        </>
      )}
      {season.shape === 'maple' && <path d={MAPLE_PATH} fill={fill} stroke={border} strokeWidth="5.5" strokeLinejoin="round" />}
      {season.shape === 'snowflake' && <path d={SNOWFLAKE_PATH} fill={fill} stroke={border} strokeWidth="5.5" strokeLinejoin="round" />}
      {season.shape === 'leaf' && <path d={LEAF_CARD_PATH} fill={fill} stroke={border} strokeWidth="5.5" strokeLinejoin="round" />}
    </svg>
  )
}

function CompanionTreeScene({ season }: { season: GratitudeSeasonConfig }) {
  const [c1, c2, c3, c4] = season.canopy
  const [t1, t2, t3] = season.trunk

  if (season.isPine) {
    const lights: readonly [number, number][] = [
      [446, 192], [554, 192], [388, 278], [500, 294], [612, 278],
      [330, 372], [450, 394], [550, 394], [670, 372],
      [274, 474], [390, 494], [500, 498], [610, 494], [726, 474]
    ]
    return (
      <g aria-hidden="true">
        <ellipse cx="500" cy="578" rx="375" ry="28" className="fill-paper-deep/85" />
        <path d="M466,496 L534,496 L540,576 Q500,582 460,576 Z" fill={t1} />
        <path d="M500,315 C400,372 288,434 198,504 Q245,528 302,516 Q356,538 418,524 Q462,542 500,532 Q538,542 582,524 Q644,538 698,516 Q755,528 802,504 C712,434 600,372 500,315 Z" fill={c4} />
        <path d="M500,226 C412,282 316,342 240,410 Q290,432 344,420 Q400,442 456,428 Q500,444 544,428 Q600,442 656,420 Q710,432 760,410 C684,342 588,282 500,226 Z" fill={c2} />
        <path d="M500,146 C428,198 352,252 290,316 Q340,336 392,324 Q446,342 500,332 Q554,342 608,324 Q660,336 710,316 C648,252 572,198 500,146 Z" fill={c1} />
        <path d="M500,78 C450,126 398,172 350,222 Q396,240 444,230 Q500,246 556,230 Q604,240 650,222 C602,172 550,126 500,78 Z" fill={c3} />
        <path d="M364,212 Q500,250 636,212" fill="none" stroke="#FFE082" strokeWidth="2.5" opacity="0.52" />
        <path d="M306,306 Q500,354 694,306" fill="none" stroke="#FFE082" strokeWidth="2.5" opacity="0.52" />
        <path d="M256,404 Q500,458 744,404" fill="none" stroke="#FFE082" strokeWidth="2.5" opacity="0.52" />
        {lights.map(([lx, ly], i) => (
          <g key={i}>
            <circle cx={lx} cy={ly} r="8" fill="#FFD54F" opacity="0.28" />
            <circle cx={lx} cy={ly} r="3.2" fill="#FFF8E1" opacity="0.95" />
          </g>
        ))}
        <polygon points="500,30 510,53 535,55 515,71 522,95 500,82 478,95 485,71 465,55 490,53" fill="#FFB830" stroke="#FFFDF9" strokeWidth="3.5" strokeLinejoin="round" />
      </g>
    )
  }

  const isWinter = season.id === 'winter'
  const isSpring = season.id === 'spring'

  return (
    <g aria-hidden="true">
      <ellipse cx="500" cy="576" rx="385" ry="30" className="fill-paper-deep/85" />
      {!isWinter ? (
        <g className="opacity-95 dark:opacity-75">
          <path d={scallopCluster(235, 310, 145, 118, 11, 1)} fill={c2} />
          <path d={scallopCluster(765, 310, 145, 118, 11, 2)} fill={c2} />
          <path d={scallopCluster(500, 268, 290, 152, 14, 3)} fill={c2} />
          <path d={scallopCluster(335, 195, 158, 122, 11, 4)} fill={c1} />
          <path d={scallopCluster(665, 195, 158, 122, 11, 5)} fill={c1} />
          <path d={scallopCluster(500, 148, 178, 112, 12, 8)} fill={c3} />
          <path d={scallopCluster(325, 325, 118, 88, 10, 11)} fill={c3} />
          <path d={scallopCluster(675, 325, 118, 88, 10, 12)} fill={c3} />
          <path d={scallopCluster(410, 150, 88, 62, 9, 9)} fill={c4} opacity={isSpring ? 0.85 : 0.65} />
          <path d={scallopCluster(605, 162, 92, 65, 9, 10)} fill={c4} opacity={isSpring ? 0.82 : 0.6} />
        </g>
      ) : (
        <g className="opacity-65 dark:opacity-35">
          <path d={scallopCluster(500, 250, 355, 195, 14, 2)} fill={c4} opacity="0.65" />
        </g>
      )}
      <path d="M415,576 C452,556 462,515 462,455 C462,398 456,358 440,326 C406,274 322,250 238,248 C318,236 398,252 446,292 C452,238 440,182 406,126 C448,168 474,218 484,268 C504,208 538,158 588,116 C552,174 532,226 528,282 C586,240 670,226 762,244 C672,256 592,284 554,336 C538,368 534,405 536,458 C538,518 550,556 588,576 C548,568 522,572 500,572 C478,572 452,568 415,576 Z" fill={t1} />
      <path d="M472,562 C472,482 476,396 488,318" fill="none" stroke={t2} strokeWidth="10" strokeLinecap="round" opacity="0.45" />
      <path d="M526,562 C522,488 522,408 532,336" fill="none" stroke={t3} strokeWidth="9" strokeLinecap="round" opacity="0.42" />
    </g>
  )
}

function CompanionReadableNode({
  text,
  x,
  y,
  rot,
  season,
  fill,
  border,
  onClick
}: {
  text: string
  x: number
  y: number
  rot: number
  season: GratitudeSeasonConfig
  fill: string
  border: string
  onClick: () => void
}) {
  const ink = '#34302A'
  if (season.shape === 'ornament') {
    const lines = wrapLeafLines(text, 12, 3)
    const startY = -(lines.length - 1) * 9
    return (
      <g transform={`translate(${x}, ${y})`} onClick={onClick} className="cursor-pointer">
        <circle cx="0" cy="-60" r="5" fill="none" stroke="#DFA330" strokeWidth="2.6" />
        <rect x="-11" y="-56" width="22" height="10" rx="3.5" fill="#E3AA3A" className="stroke-white dark:stroke-[#F5EFE6]" strokeWidth="2" />
        <circle cx="0" cy="0" r="52" className="fill-white dark:fill-[#F5EFE6]" />
        <circle cx="0" cy="0" r="48" fill={fill} stroke={border} strokeWidth="2.6" />
        {lines.map((ln, i) => (
          <text key={i} x="0" y={startY + i * 18} textAnchor="middle" dominantBaseline="central" fill={ink} fontSize="14" fontWeight="800">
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
      <g transform={`translate(${x}, ${y}) rotate(${tilt})`} onClick={onClick} className="cursor-pointer">
        <path d={MAPLE_PATH} className="fill-white stroke-white dark:fill-[#F5EFE6] dark:stroke-[#F5EFE6]" strokeWidth="7.5" strokeLinejoin="round" />
        <path d={MAPLE_PATH} fill={fill} stroke={border} strokeWidth="2.5" strokeLinejoin="round" />
        <g transform={`rotate(${-tilt})`}>
          {lines.map((ln, i) => (
            <text key={i} x="0" y={startY + i * 17.5} textAnchor="middle" dominantBaseline="central" fill={ink} fontSize="13.5" fontWeight="800">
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
    return (
      <g transform={`translate(${x}, ${y})`} onClick={onClick} className="cursor-pointer">
        <path d={SNOWFLAKE_PATH} className="fill-white stroke-white dark:fill-[#F5EFE6] dark:stroke-[#F5EFE6]" strokeWidth="7" strokeLinejoin="round" />
        <path d={SNOWFLAKE_PATH} fill={fill} stroke={border} strokeWidth="2.4" strokeLinejoin="round" />
        {lines.map((ln, i) => (
          <text key={i} x="0" y={startY + i * 17.5} textAnchor="middle" dominantBaseline="central" fill={ink} fontSize="13.5" fontWeight="800">
            {ln}
          </text>
        ))}
      </g>
    )
  }

  const lines = wrapLeafLines(text, 13, 3)
  const startY = -(lines.length - 1) * 8.5 + 1
  return (
    <g transform={`translate(${x}, ${y}) rotate(${rot})`} onClick={onClick} className="cursor-pointer">
      <path d={LEAF_CARD_PATH} className="fill-white stroke-white dark:fill-[#F5EFE6] dark:stroke-[#F5EFE6]" strokeWidth="7" strokeLinejoin="round" />
      <path d={LEAF_CARD_PATH} fill={fill} stroke={border} strokeWidth="2.5" strokeLinejoin="round" />
      <g transform={`rotate(${-rot})`}>
        {lines.map((ln, i) => (
          <text key={i} x="1" y={startY + i * 17.5} textAnchor="middle" dominantBaseline="central" fill={ink} fontSize="14" fontWeight="800">
            {ln}
          </text>
        ))}
      </g>
    </g>
  )
}

export function GratitudePage() {
  const monthNum = currentMonthNumber()
  const season = useMemo(() => getSeasonForMonth(monthNum), [monthNum])
  const [year, setYear] = useState(currentYear())
  const [selectedHh, setSelectedHh] = useState<string>('local')
  const [viewMode, setViewMode] = useState<'tree' | 'list'>('tree')
  const [selectedLeaf, setSelectedLeaf] = useState<GratitudeLeafDto | null>(null)
  const [composerOpen, setComposerOpen] = useState(false)

  const defaultCam: CameraState = season.isPine
    ? { zoom: 0.94, panX: 0, panY: 8 }
    : { zoom: 1.15, panX: 0, panY: 42 }
  const [cam, setCam] = useState<CameraState>(defaultCam)
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map())
  const dragRef = useRef<{ x: number; y: number; panX: number; panY: number; moved: boolean } | null>(null)
  const pinchRef = useRef<{ dist: number; zoom: number; anchorWorld: { x: number; y: number } } | null>(null)
  const suppressRef = useRef(false)

  const { data: households = [] } = useCompQuery<GratitudeHouseholdDto[]>('gratitude:listHouseholds', { year })
  const { data: tree, isPending } = useCompQuery<GratitudeTreeDto>('gratitude:getTree', {
    householdId: selectedHh,
    year
  })

  const isOwn = tree ? tree.isSelf : selectedHh === 'local'
  const leaves = tree?.leaves ?? []

  return (
    <div className="flex flex-col gap-3.5 pb-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-xl bg-paper-deep p-1">
          <button
            type="button"
            onClick={() => setYear((y) => y - 1)}
            className="pressable rounded-lg px-2.5 py-1.5 text-sm font-extrabold text-ink-soft"
          >
            ←
          </button>
          <span className="min-w-18 text-center font-display text-lg font-semibold tabular-nums">{year}</span>
          <button
            type="button"
            onClick={() => setYear((y) => y + 1)}
            className="pressable rounded-lg px-2.5 py-1.5 text-sm font-extrabold text-ink-soft"
          >
            →
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-xl bg-paper-deep p-1">
            {(['tree', 'list'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setViewMode(m)}
                className={`pressable rounded-lg px-3 py-1.5 text-xs font-extrabold capitalize ${
                  viewMode === m ? 'bg-card text-ink shadow-sm' : 'text-ink-soft'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          {isOwn && <PrimaryButton onClick={() => setComposerOpen(true)}>+ Leaf</PrimaryButton>}
        </div>
      </div>

      {households.length > 1 && (
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {households.map((hh) => {
            const active = hh.householdId === selectedHh
            return (
              <button
                key={hh.householdId}
                type="button"
                onClick={() => setSelectedHh(hh.householdId)}
                className={`pressable shrink-0 rounded-full border px-3 py-1.5 text-xs font-extrabold ${
                  active ? 'border-ink bg-ink text-card' : 'border-line bg-card text-ink-soft'
                }`}
              >
                {hh.isSelf ? 'Our Tree' : hh.displayName} · {hh.leafCount}
              </button>
            )
          })}
        </div>
      )}

      {!isOwn && <p className="text-xs font-bold text-ink-faint">Viewing read-only family tree</p>}

      {isPending && !tree ? (
        <Card>
          <EmptyNote>Loading…</EmptyNote>
        </Card>
      ) : viewMode === 'tree' ? (
        <Card className="p-2.5">
          <div
            className="relative aspect-[4/3.6] w-full overflow-hidden rounded-xl"
            style={{ touchAction: 'none' }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
              if (pointersRef.current.size === 1) {
                dragRef.current = { x: e.clientX, y: e.clientY, panX: cam.panX, panY: cam.panY, moved: false }
                pinchRef.current = null
              } else if (pointersRef.current.size === 2) {
                const [a, b] = Array.from(pointersRef.current.values())
                const rect = e.currentTarget.getBoundingClientRect()
                const midSvg = clientToSvg((a!.x + b!.x) / 2, (a!.y + b!.y) / 2, rect, PHONE_SVG_SPACE)
                pinchRef.current = {
                  dist: Math.hypot(a!.x - b!.x, a!.y - b!.y),
                  zoom: cam.zoom,
                  anchorWorld: svgToWorld(midSvg.x, midSvg.y, cam, PHONE_SVG_SPACE)
                }
                dragRef.current = null
                suppressRef.current = true
              }
            }}
            onPointerMove={(e) => {
              if (!pointersRef.current.has(e.pointerId)) return
              pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
              const rect = e.currentTarget.getBoundingClientRect()

              if (pointersRef.current.size >= 2 && pinchRef.current) {
                const [a, b] = Array.from(pointersRef.current.values())
                const dist = Math.hypot(a!.x - b!.x, a!.y - b!.y)
                if (pinchRef.current.dist > 10) {
                  const midSvg = clientToSvg((a!.x + b!.x) / 2, (a!.y + b!.y) / 2, rect, PHONE_SVG_SPACE)
                  const nextZoom = pinchRef.current.zoom * (dist / pinchRef.current.dist)
                  setCam(zoomAroundAnchor(pinchRef.current.anchorWorld, midSvg, nextZoom, PHONE_SVG_SPACE))
                }
                suppressRef.current = true
                return
              }

              if (!dragRef.current) return
              const dx = e.clientX - dragRef.current.x
              const dy = e.clientY - dragRef.current.y
              if (Math.hypot(dx, dy) > 6) {
                dragRef.current.moved = true
                suppressRef.current = true
              }
              if (dragRef.current.moved) {
                const { panX, panY } = applyScreenPan(dragRef.current, dx, dy, cam.zoom, rect, PHONE_SVG_SPACE)
                setCam((prev) => ({ ...prev, panX, panY }))
              }
            }}
            onPointerUp={(e) => {
              pointersRef.current.delete(e.pointerId)
              if (pointersRef.current.size < 2) {
                pinchRef.current = null
                if (pointersRef.current.size === 1) {
                  const [rem] = Array.from(pointersRef.current.values())
                  dragRef.current = { x: rem!.x, y: rem!.y, panX: cam.panX, panY: cam.panY, moved: true }
                }
              }
              if (pointersRef.current.size === 0) {
                dragRef.current = null
                window.setTimeout(() => {
                  suppressRef.current = false
                }, 40)
              }
            }}
            onPointerCancel={(e) => {
              pointersRef.current.delete(e.pointerId)
              if (pointersRef.current.size < 2) pinchRef.current = null
              if (pointersRef.current.size === 0) dragRef.current = null
            }}
          >
            <svg viewBox="0 0 1000 540" preserveAspectRatio="xMidYMid meet" className="h-full w-full select-none">
              <g transform={`translate(${500 + cam.panX}, ${270 + cam.panY}) scale(${cam.zoom}) translate(-500, -295)`}>
                <CompanionTreeScene season={season} />
                {leaves.slice(-28).map((leaf, i) => {
                  const pos = leafCanopyPosition(i, leaf.id, season.isPine)
                  const pal = tagColorForLeaf(season, leaf.id, i)
                  return (
                    <CompanionReadableNode
                      key={leaf.id}
                      text={displayText(leaf)}
                      x={pos.x}
                      y={pos.y}
                      rot={pos.rot}
                      season={season}
                      fill={pal.fill}
                      border={pal.border}
                      onClick={() => {
                        if (suppressRef.current) return
                        setSelectedLeaf(leaf)
                      }}
                    />
                  )
                })}
              </g>
            </svg>

            {leaves.length === 0 && (
              <div className="pointer-events-none absolute inset-x-0 top-[36%] text-center">
                <span className="rounded-xl bg-card/90 px-4 py-2 text-sm font-bold text-ink-soft shadow-sm">
                  No notes yet for {year}
                </span>
              </div>
            )}

            <div className="absolute right-2 bottom-2 flex items-center gap-1 rounded-full border border-line bg-card/95 px-1.5 py-1 shadow-sm">
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => setCam((prev) => ({ ...prev, zoom: clampZoom(+(prev.zoom - 0.25).toFixed(2), PHONE_SVG_SPACE) }))}
                className="pressable flex h-7 w-7 items-center justify-center rounded-full bg-paper-deep text-sm font-extrabold"
              >
                −
              </button>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => setCam((prev) => ({ ...prev, zoom: clampZoom(+(prev.zoom + 0.25).toFixed(2), PHONE_SVG_SPACE) }))}
                className="pressable flex h-7 w-7 items-center justify-center rounded-full bg-paper-deep text-sm font-extrabold"
              >
                +
              </button>
              <button
                type="button"
                onClick={() => setCam(defaultCam)}
                className="pressable rounded-full bg-paper-deep px-2 py-1 text-[11px] font-extrabold text-ink-soft"
              >
                Reset
              </button>
            </div>
          </div>

          <div className="mt-1.5 flex items-center justify-between gap-2 px-1 text-xs font-bold text-ink-faint">
            <span>
              {season.label} · {season.shapeLabel}
            </span>
            <span className="tabular-nums">
              {leaves.length} {leaves.length === 1 ? 'note' : 'notes'}
            </span>
          </div>
        </Card>
      ) : (
        <div className="flex flex-col gap-2">
          {leaves.length === 0 ? (
            <Card>
              <EmptyNote>No notes yet for {year}.</EmptyNote>
            </Card>
          ) : (
            leaves
              .slice()
              .reverse()
              .map((leaf, idx) => {
                const pal = tagColorForLeaf(season, leaf.id, idx)
                return (
                  <button
                    key={leaf.id}
                    type="button"
                    onClick={() => setSelectedLeaf(leaf)}
                    className="pressable flex items-center gap-3 rounded-card bg-card p-3.5 text-left shadow-card"
                  >
                    <SeasonalMiniShape season={season} fill={pal.fill} border={pal.border} className="h-9 w-9 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-base font-bold text-ink">{displayText(leaf)}</p>
                      <span className="text-xs font-bold text-ink-faint">{formatShortDate(leaf.createdAt)}</span>
                    </div>
                  </button>
                )
              })
          )}
        </div>
      )}

      {selectedLeaf && (
        <MobileLeafModal
          leaf={selectedLeaf}
          season={season}
          canDelete={isOwn}
          onClose={() => setSelectedLeaf(null)}
        />
      )}

      {composerOpen && <MobileComposerModal year={year} onClose={() => setComposerOpen(false)} />}
    </div>
  )
}

function MobileLeafModal({
  leaf,
  season,
  canDelete,
  onClose
}: {
  leaf: GratitudeLeafDto
  season: GratitudeSeasonConfig
  canDelete: boolean
  onClose: () => void
}) {
  const deleteMut = useCompMutation<{ id: string }>('gratitude:deleteLeaf')
  const { data: media, isPending } = useCompQuery<{ mimeType: string; dataUrl: string }>(
    'gratitude:getMedia',
    { leafId: leaf.id },
    { enabled: leaf.kind !== 'text' }
  )
  const pal = tagColorForLeaf(season, leaf.id, 0)

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center" onClick={onClose}>
      <div
        className="flex w-full max-w-md flex-col gap-3 rounded-card bg-card p-5 shadow-float"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3">
          <SeasonalMiniShape season={season} fill={pal.fill} border={pal.border} className="h-10 w-10 shrink-0" />
          <div className="min-w-0 flex-1">
            <h3 className="truncate font-display text-xl font-semibold">Gratitude Note</h3>
            <p className="text-xs font-bold text-ink-faint">{formatLongDate(leaf.createdAt)}</p>
          </div>
        </div>

        {leaf.kind === 'text' && (
          <p className="whitespace-pre-wrap rounded-xl bg-paper-deep/50 p-4 font-display text-xl text-ink">
            {leaf.textBody}
          </p>
        )}

        {leaf.kind === 'drawing' && (
          <div className="flex flex-col gap-2">
            <div className="flex min-h-40 items-center justify-center overflow-hidden rounded-xl border border-line bg-[#FFFDF8]">
              {isPending || !media ? (
                <p className="text-sm font-bold text-ink-faint">Loading drawing…</p>
              ) : (
                <img src={media.dataUrl} alt={leaf.caption ?? 'Drawing'} className="max-h-64 w-full object-contain" />
              )}
            </div>
            {leaf.caption && (
              <p className="whitespace-pre-wrap text-center font-display text-base font-semibold">{leaf.caption}</p>
            )}
          </div>
        )}

        {leaf.kind === 'voice' && (
          <div className="flex flex-col gap-2 rounded-xl bg-paper-deep/50 p-4">
            {isPending || !media ? (
              <p className="text-sm font-bold text-ink-faint">Loading voice message…</p>
            ) : (
              <audio controls src={media.dataUrl} className="w-full" />
            )}
            {leaf.caption && <p className="whitespace-pre-wrap font-display text-base font-semibold">{leaf.caption}</p>}
          </div>
        )}

        <div className="flex justify-between gap-2 pt-1">
          {canDelete ? (
            <GhostButton onClick={() => deleteMut.mutate({ id: leaf.id }, { onSuccess: onClose })}>Delete</GhostButton>
          ) : (
            <span />
          )}
          <PrimaryButton onClick={onClose}>Close</PrimaryButton>
        </div>
      </div>
    </div>
  )
}

function MobileComposerModal({ year, onClose }: { year: number; onClose: () => void }) {
  const createMut = useCompMutation<GratitudeCreateInput>('gratitude:createLeaf')
  const [textBody, setTextBody] = useState('')
  const [error, setError] = useState<string | null>(null)

  const save = (): void => {
    setError(null)
    const trimmed = textBody.trim()
    if (!trimmed) {
      setError('Write something you are grateful for.')
      return
    }
    createMut.mutate(
      {
        year,
        authorMemberId: null,
        authorName: 'Family',
        authorColor: '#46A758',
        kind: 'text',
        textBody: trimmed
      },
      { onSuccess: onClose, onError: (e) => setError(e.message) }
    )
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center" onClick={onClose}>
      <div
        className="flex max-h-[88vh] w-full max-w-md flex-col gap-3 overflow-y-auto rounded-card bg-card p-5 shadow-float"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="font-display text-xl font-semibold">Add to {year} Gratitude Tree</h3>
        <textarea
          rows={4}
          value={textBody}
          onChange={(e) => setTextBody(e.target.value)}
          placeholder="What are you grateful for?"
          autoFocus
          className="w-full resize-none rounded-xl border border-line bg-paper px-3 py-2.5 text-base font-semibold outline-none placeholder:text-ink-faint focus:border-ember"
        />
        {error && <p className="text-sm font-bold text-ember-deep">{error}</p>}
        <div className="flex gap-2">
          <GhostButton className="flex-1" onClick={onClose}>
            Cancel
          </GhostButton>
          <PrimaryButton className="flex-1" onClick={save} disabled={createMut.isPending}>
            {createMut.isPending ? 'Saving…' : 'Add to Tree'}
          </PrimaryButton>
        </div>
      </div>
    </div>
  )
}
