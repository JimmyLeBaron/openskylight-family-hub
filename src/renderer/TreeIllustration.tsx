import { useEffect, useMemo, useRef, useState } from 'react'
import { currentMonthNumber } from '../shared/dates'
import { computeGratitudeLayout } from '../shared/gratitudeLayout'
import { getSeasonForMonth, type GratitudeSeasonConfig } from '../shared/gratitudeSeasons'
import {
  ReadableSeasonalLeaf,
  SeasonalShapeBadge,
  SeasonalTreeScene,
  leafDisplayText
} from '../shared/GratitudeTreeSvg'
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

export { ReadableSeasonalLeaf, SeasonalShapeBadge, SeasonalTreeScene, leafDisplayText }

export function useCurrentGratitudeSeason(): GratitudeSeasonConfig {
  const month = currentMonthNumber(getSdk().format.ZONE)
  return useMemo(() => getSeasonForMonth(month), [month])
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
  const layout = useMemo(() => computeGratitudeLayout(leaves, season), [leaves, season])
  const svgSpace = useMemo<SvgSpace>(
    () => ({
      viewW: 1000,
      viewH: 500,
      worldCx: 500,
      worldCy: 295,
      minZoom: 0.75,
      maxZoom: Math.min(6, Math.max(2.8, 2.2 / Math.max(0.2, layout.nodeScale)))
    }),
    [layout.nodeScale]
  )

  const defaultCam: CameraState = useMemo(
    () => (season.isPine ? { zoom: 0.94, panX: 0, panY: 8 } : { zoom: 1.18, panX: 0, panY: 54 }),
    [season.isPine]
  )
  const [cam, setCam] = useState<CameraState>(defaultCam)

  useEffect(() => {
    setCam(defaultCam)
  }, [defaultCam])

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
      const midSvg = clientToSvg((a!.x + b!.x) / 2, (a!.y + b!.y) / 2, rect, svgSpace)
      pinchOriginRef.current = {
        dist: Math.hypot(a!.x - b!.x, a!.y - b!.y),
        zoom: cam.zoom,
        anchorWorld: svgToWorld(midSvg.x, midSvg.y, cam, svgSpace)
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
        const midSvg = clientToSvg((a!.x + b!.x) / 2, (a!.y + b!.y) / 2, rect, svgSpace)
        const nextZoom = pinchOriginRef.current.zoom * (dist / pinchOriginRef.current.dist)
        setCam(zoomAroundAnchor(pinchOriginRef.current.anchorWorld, midSvg, nextZoom, svgSpace))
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
        const { panX, panY } = applyScreenPan(dragOriginRef.current, dx, dy, cam.zoom, rect, svgSpace)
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
    const cursorSvg = clientToSvg(e.clientX, e.clientY, rect, svgSpace)
    const anchorWorld = svgToWorld(cursorSvg.x, cursorSvg.y, cam, svgSpace)
    const step = e.deltaY < 0 ? 0.18 : -0.18
    const nextZoom = clampZoom(+(cam.zoom + step * Math.max(1, cam.zoom * 0.55)).toFixed(2), svgSpace)
    setCam(zoomAroundAnchor(anchorWorld, cursorSvg, nextZoom, svgSpace))
  }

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
            {layout.items.map((item) => (
              <ReadableSeasonalLeaf
                key={item.leaf.id}
                text={leafDisplayText(item.leaf)}
                authorName={item.leaf.authorName}
                x={item.x}
                y={item.y}
                rot={item.rot}
                nodeScale={layout.nodeScale}
                season={season}
                fill={item.fill}
                border={item.border}
                onClick={() => {
                  if (suppressClickRef.current) return
                  onSelectLeaf(item.leaf)
                }}
              />
            ))}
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
            onClick={() =>
              setCam((prev) => ({ ...prev, zoom: clampZoom(+(prev.zoom - 0.25).toFixed(2), svgSpace) }))
            }
            className="pressable flex h-9 w-9 items-center justify-center rounded-full bg-paper-deep text-lg font-extrabold text-ink"
          >
            −
          </button>
          <span className="min-w-12 text-center text-sm font-extrabold tabular-nums text-ink-soft">{zoomPercent}%</span>
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() =>
              setCam((prev) => ({ ...prev, zoom: clampZoom(+(prev.zoom + 0.25).toFixed(2), svgSpace) }))
            }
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
        </div>
      </div>
    </div>
  )
}
