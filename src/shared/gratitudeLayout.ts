import {
  hashGratitudeId,
  tagColorForLeaf,
  type GratitudeSeasonConfig,
  type GratitudeShape
} from './gratitudeSeasons'
import type { GratitudeLeafDto } from './types'

export interface ShapeExtent {
  rx: number
  ry: number
}

/** Unscaled half-extents of each seasonal shape in tree world units (with breathing room). */
export const SHAPE_EXTENTS: Record<GratitudeShape, ShapeExtent> = {
  leaf: { rx: 88, ry: 52 },
  maple: { rx: 82, ry: 60 },
  ornament: { rx: 56, ry: 62 },
  snowflake: { rx: 63, ry: 63 }
}

/** Canopy ellipse bounds for deciduous trees (spring, summer, autumn, winter) in 1000×625 world. */
export const DECIDUOUS_CANOPY = {
  cx: 500,
  cy: 252,
  rx: 385,
  ry: 182,
  minY: 64,
  maxY: 418
} as const

/** Canopy triangle bounds for Christmas pine tree in 1000×625 world (clears star topper). */
export const PINE_CANOPY = {
  cx: 500,
  minY: 106,
  maxY: 514,
  tipY: 95,
  tipHalfW: 52,
  baseY: 504,
  baseHalfW: 298
} as const

export function pineHalfWidth(y: number): number {
  const t = Math.max(0, (y - PINE_CANOPY.tipY) / (PINE_CANOPY.baseY - PINE_CANOPY.tipY))
  return PINE_CANOPY.tipHalfW + t * (PINE_CANOPY.baseHalfW - PINE_CANOPY.tipHalfW)
}

export function isInsideCanopy(
  x: number,
  y: number,
  padX: number,
  padY: number,
  isPine: boolean
): boolean {
  if (isPine) {
    if (y < PINE_CANOPY.minY + padY * 1.12 || y > PINE_CANOPY.maxY - padY) return false
    return Math.abs(x - PINE_CANOPY.cx) + padX <= pineHalfWidth(y)
  }
  if (y < DECIDUOUS_CANOPY.minY + padY || y > DECIDUOUS_CANOPY.maxY - padY) return false
  const availRx = DECIDUOUS_CANOPY.rx - padX
  const availRy = DECIDUOUS_CANOPY.ry - padY
  if (availRx <= 0 || availRy <= 0) return false
  const nx = (x - DECIDUOUS_CANOPY.cx) / availRx
  const ny = (y - DECIDUOUS_CANOPY.cy) / availRy
  return nx * nx + ny * ny <= 1
}

export function ellipticalDist(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  padX: number,
  padY: number
): number {
  const dx = (ax - bx) / (2 * padX)
  const dy = (ay - by) / (2 * padY)
  return Math.hypot(dx, dy)
}

export interface GratitudeLayoutItem {
  leaf: GratitudeLeafDto
  x: number
  y: number
  rot: number
  fill: string
  border: string
}

export interface GratitudeLayoutResult {
  nodeScale: number
  items: GratitudeLayoutItem[]
}

interface Slot {
  x: number
  y: number
  rowIndex: number
}

function maxScaleForCount(count: number): number {
  if (count <= 1) return 1.72
  if (count === 2) return 1.52
  if (count <= 4) return 1.36
  if (count <= 6) return 1.24
  return 1.16
}

function generateLattice(
  scale: number,
  ext: ShapeExtent,
  isPine: boolean,
  phaseFraction: number
): Slot[][] {
  const padX = scale * ext.rx
  const padY = scale * ext.ry
  const dx = 2 * padX * 1.05
  const dy = 2 * padY * 0.91

  const yStart = (isPine ? PINE_CANOPY.minY + padY * 1.12 : DECIDUOUS_CANOPY.minY + padY) + phaseFraction * dy
  const yEnd = isPine ? PINE_CANOPY.maxY - padY : DECIDUOUS_CANOPY.maxY - padY

  const placed: Slot[] = []
  const rows: Slot[][] = []
  let rowIndex = 0

  for (let y = yStart; y <= yEnd + 0.01; y += dy) {
    const halfSpan = isPine ? pineHalfWidth(y) - padX : DECIDUOUS_CANOPY.rx - padX
    if (halfSpan < 0) {
      rowIndex += 1
      continue
    }
    const maxCols = Math.max(1, Math.floor((2 * halfSpan) / dx) + 1)
    const offset = rowIndex % 2 === 1 ? dx / 2 : 0
    const candidateXs: number[] = []

    if (offset === 0) {
      // Odd/even symmetric row anchored at cx
      if (maxCols % 2 === 1) {
        candidateXs.push(500)
        for (let k = 1; k <= (maxCols - 1) / 2; k++) {
          candidateXs.push(500 - k * dx, 500 + k * dx)
        }
      } else {
        for (let k = 0; k < maxCols / 2; k++) {
          const xOff = (k + 0.5) * dx
          candidateXs.push(500 - xOff, 500 + xOff)
        }
      }
    } else {
      // Staggered row alternating relative to center
      const halfPairs = Math.ceil(halfSpan / dx) + 1
      for (let k = 0; k < halfPairs; k++) {
        const xOff = (k + 0.5) * dx
        candidateXs.push(500 - xOff, 500 + xOff)
      }
    }

    const rowSlots: Slot[] = []
    for (const x of candidateXs) {
      if (!isInsideCanopy(x, y, padX, padY, isPine)) continue
      let ok = true
      for (const p of placed) {
        if (ellipticalDist(x, y, p.x, p.y, padX, padY) < 1.01) {
          ok = false
          break
        }
      }
      if (ok) {
        const slot: Slot = { x, y, rowIndex }
        placed.push(slot)
        rowSlots.push(slot)
      }
    }

    if (rowSlots.length > 0) {
      rowSlots.sort((a, b) => a.x - b.x)
      rows.push(rowSlots)
    }
    rowIndex += 1
  }

  return rows
}

function selectBalancedSlots(rows: Slot[][], count: number, isPine: boolean): Slot[] {
  const flat = rows.flat()
  if (flat.length <= count) return flat

  if (count === 1) {
    const targetY = isPine ? 315 : 245
    return [
      flat.reduce((best, s) => {
        const dBest = Math.hypot(best.x - 500, (best.y - targetY) * 1.2)
        const dCur = Math.hypot(s.x - 500, (s.y - targetY) * 1.2)
        return dCur < dBest ? s : best
      })
    ]
  }

  // Distribute quota proportionally across rows so small/medium trees fill the canopy evenly
  const total = flat.length
  const quotas = rows.map((row) => {
    const exact = (row.length / total) * count
    return { row, base: Math.floor(exact), frac: exact - Math.floor(exact), take: Math.floor(exact) }
  })

  let assigned = quotas.reduce((sum, q) => sum + q.take, 0)
  const remaining = count - assigned
  if (remaining > 0) {
    const byPriority = quotas
      .map((q, idx) => ({ idx, frac: q.frac, len: q.row.length, distCenter: Math.abs(idx - (rows.length - 1) / 2) }))
      .filter((entry) => quotas[entry.idx]!.take < entry.len)
      .sort((a, b) => b.frac - a.frac || a.distCenter - b.distCenter)
    let ptr = 0
    while (assigned < count && ptr < byPriority.length * 4) {
      const entry = byPriority[ptr % byPriority.length]!
      const q = quotas[entry.idx]!
      if (q.take < q.row.length) {
        q.take += 1
        assigned += 1
      }
      ptr += 1
    }
  }

  const picked: Slot[] = []
  for (const q of quotas) {
    if (q.take <= 0) continue
    if (q.take >= q.row.length) {
      picked.push(...q.row)
      continue
    }
    // Select symmetrically spaced slots centered within the row
    const n = q.row.length
    const k = q.take
    if (k === 1) {
      const mid = q.row.reduce((best, s) => (Math.abs(s.x - 500) < Math.abs(best.x - 500) ? s : best))
      picked.push(mid)
    } else {
      const chosenIndices = new Set<number>()
      for (let i = 0; i < k; i++) {
        const idx = Math.round(((i + 0.5) / k) * n - 0.5)
        let clamped = Math.max(0, Math.min(n - 1, idx))
        while (chosenIndices.has(clamped) && clamped < n - 1) clamped += 1
        while (chosenIndices.has(clamped) && clamped > 0) clamped -= 1
        chosenIndices.add(clamped)
      }
      for (const idx of [...chosenIndices].sort((a, b) => a - b)) {
        picked.push(q.row[idx]!)
      }
    }
  }

  return picked
}

function deterministicTilt(shape: GratitudeShape, seed: string): number {
  if (shape === 'ornament') return 0
  const h = hashGratitudeId(seed)
  const mag = shape === 'leaf' ? 3 + (h % 7) : shape === 'maple' ? 3 + (h % 6) : 2 + (h % 6)
  return (h & 1) === 0 ? mag : -mag
}

/**
 * Computes an auto-scaled, non-overlapping, canopy-contained layout for all leaves in a tree.
 */
export function computeGratitudeLayout(
  leaves: readonly GratitudeLeafDto[],
  season: GratitudeSeasonConfig
): GratitudeLayoutResult {
  const count = leaves.length
  if (count === 0) return { nodeScale: 1, items: [] }

  const ext = SHAPE_EXTENTS[season.shape]
  const maxScale = maxScaleForCount(count)
  const phases = [0, 0.33, 0.66]

  let bestScale = 0.1
  let bestRows: Slot[][] = []

  for (const phase of phases) {
    let lo = 0.1
    let hi = maxScale
    let phaseBestRows: Slot[][] = []
    let phaseBestScale = 0.1

    const atMax = generateLattice(maxScale, ext, season.isPine, phase)
    if (atMax.flat().length >= count) {
      phaseBestScale = maxScale
      phaseBestRows = atMax
    } else {
      for (let i = 0; i < 20; i++) {
        const mid = (lo + hi) / 2
        const rows = generateLattice(mid, ext, season.isPine, phase)
        if (rows.flat().length >= count) {
          phaseBestScale = mid
          phaseBestRows = rows
          lo = mid
        } else {
          hi = mid
        }
      }
    }

    if (phaseBestRows.length > 0 && phaseBestScale > bestScale) {
      bestScale = phaseBestScale
      bestRows = phaseBestRows
    }
  }

  // Fallback for extreme counts (e.g. hundreds of notes)
  if (bestRows.flat().length < count) {
    bestScale = Math.max(0.06, bestScale * 0.8)
    bestRows = generateLattice(bestScale, ext, season.isPine, 0)
  }

  const slots = selectBalancedSlots(bestRows, count, season.isPine)
  const padX = bestScale * ext.rx
  const padY = bestScale * ext.ry

  // Bounded organic jitter that strictly preserves canopy containment and zero overlap
  const jitterAmpX = Math.min(8, padX * 0.08)
  const jitterAmpY = Math.min(7, padY * 0.08)
  const finalCoords: { x: number; y: number }[] = slots.map((s) => ({ x: s.x, y: s.y }))

  if (count > 1) {
    for (let i = 0; i < slots.length; i++) {
      const leaf = leaves[i]!
      const h = hashGratitudeId(leaf.id)
      const jx = (((h % 201) / 100) - 1) * jitterAmpX
      const jy = ((((h >>> 8) % 201) / 100) - 1) * jitterAmpY
      const candX = slots[i]!.x + jx
      const candY = slots[i]!.y + jy
      if (!isInsideCanopy(candX, candY, padX, padY, season.isPine)) continue
      let ok = true
      for (let j = 0; j < finalCoords.length; j++) {
        if (j === i) continue
        if (ellipticalDist(candX, candY, finalCoords[j]!.x, finalCoords[j]!.y, padX, padY) < 1.0) {
          ok = false
          break
        }
      }
      if (ok) {
        finalCoords[i] = { x: candX, y: candY }
      }
    }
  }

  const items: GratitudeLayoutItem[] = leaves.map((leaf, idx) => {
    const coord = finalCoords[idx] ?? { x: 500, y: season.isPine ? 315 : 245 }
    const pal = tagColorForLeaf(season, leaf.id, idx)
    return {
      leaf,
      x: coord.x,
      y: coord.y,
      rot: deterministicTilt(season.shape, leaf.id),
      fill: pal.fill,
      border: pal.border
    }
  })

  return { nodeScale: bestScale, items }
}
