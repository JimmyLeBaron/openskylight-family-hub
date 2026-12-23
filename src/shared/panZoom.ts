export interface ViewportRect {
  left: number
  top: number
  width: number
  height: number
}

export interface CameraState {
  zoom: number
  panX: number
  panY: number
}

export interface SvgSpace {
  viewW: number
  viewH: number
  worldCx: number
  worldCy: number
  minZoom?: number
  maxZoom?: number
}

/**
 * Uniform pixels-per-SVG-unit factor for an SVG with `preserveAspectRatio="xMidYMid meet"`.
 */
export function svgUnitsPerPixel(rect: ViewportRect, space: Pick<SvgSpace, 'viewW' | 'viewH'>): {
  svgScale: number
  offsetX: number
  offsetY: number
} {
  const safeW = Math.max(1, rect.width)
  const safeH = Math.max(1, rect.height)
  const svgScale = Math.min(safeW / space.viewW, safeH / space.viewH)
  const offsetX = (safeW - space.viewW * svgScale) / 2
  const offsetY = (safeH - space.viewH * svgScale) / 2
  return { svgScale, offsetX, offsetY }
}

/** Convert screen/client coordinates to SVG viewBox coordinates (0..viewW, 0..viewH). */
export function clientToSvg(
  clientX: number,
  clientY: number,
  rect: ViewportRect,
  space: Pick<SvgSpace, 'viewW' | 'viewH'>
): { x: number; y: number } {
  const { svgScale, offsetX, offsetY } = svgUnitsPerPixel(rect, space)
  return {
    x: (clientX - rect.left - offsetX) / svgScale,
    y: (clientY - rect.top - offsetY) / svgScale
  }
}

export function clampZoom(zoom: number, space: Pick<SvgSpace, 'minZoom' | 'maxZoom'>): number {
  const min = space.minZoom ?? 0.75
  const max = space.maxZoom ?? 2.8
  return Math.max(min, Math.min(max, zoom))
}

export function clampPan(
  panX: number,
  panY: number,
  zoom: number
): { panX: number; panY: number } {
  const maxX = 360 * zoom + 160
  const maxY = 260 * zoom + 150
  return {
    panX: Math.max(-maxX, Math.min(maxX, panX)),
    panY: Math.max(-maxY, Math.min(maxY, panY))
  }
}

/**
 * Compute exact 1:1 pan from a screen-pixel drag delta (dx, dy).
 * Moving a finger by `dx` CSS pixels moves the SVG content under the finger by exactly `dx` CSS pixels.
 */
export function applyScreenPan(
  originPan: { panX: number; panY: number },
  dxClient: number,
  dyClient: number,
  zoom: number,
  rect: ViewportRect,
  space: Pick<SvgSpace, 'viewW' | 'viewH'>
): { panX: number; panY: number } {
  const { svgScale } = svgUnitsPerPixel(rect, space)
  return clampPan(originPan.panX + dxClient / svgScale, originPan.panY + dyClient / svgScale, zoom)
}

/**
 * Compute the world coordinate sitting directly underneath SVG viewport point `(svgX, svgY)`.
 * Matches `<g transform="translate(viewW/2 + panX, viewH/2 + panY) scale(zoom) translate(-worldCx, -worldCy)">`.
 */
export function svgToWorld(
  svgX: number,
  svgY: number,
  cam: CameraState,
  space: SvgSpace
): { x: number; y: number } {
  const cx = space.viewW / 2
  const cy = space.viewH / 2
  return {
    x: (svgX - cx - cam.panX) / cam.zoom + space.worldCx,
    y: (svgY - cy - cam.panY) / cam.zoom + space.worldCy
  }
}

/**
 * Zoom to `nextZoom` while keeping `anchorWorld` glued to SVG viewport point `(targetSvgX, targetSvgY)`.
 * Used for both 2-finger focal-point pinch-to-zoom (with simultaneous pan) and cursor-anchored wheel zoom.
 */
export function zoomAroundAnchor(
  anchorWorld: { x: number; y: number },
  targetSvg: { x: number; y: number },
  rawNextZoom: number,
  space: SvgSpace
): CameraState {
  const zoom = clampZoom(rawNextZoom, space)
  const cx = space.viewW / 2
  const cy = space.viewH / 2
  const rawPanX = targetSvg.x - cx - zoom * (anchorWorld.x - space.worldCx)
  const rawPanY = targetSvg.y - cy - zoom * (anchorWorld.y - space.worldCy)
  const { panX, panY } = clampPan(rawPanX, rawPanY, zoom)
  return { zoom, panX, panY }
}
