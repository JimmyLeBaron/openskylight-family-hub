export interface TileGridLayout {
  cols: number
  rows: number
  diameter: number
  gap: number
  rowSizes: number[]
}

const GAP_RATIO = 0.2
const MAX_DIAMETER = 88
const MIN_DIAMETER = 10

/**
 * Computes the largest uniform circle grid (cols, rows, diameter, gap) that
 * fits inside `width × height` for `count` circles. On near-square containers,
 * symmetric ties prefer `cols <= rows` so the base stays square; any remainder
 * circles are placed centered on the TOP row.
 */
export function computeTileGridLayout(width: number, height: number, count: number): TileGridLayout {
  if (count <= 0 || width <= 0 || height <= 0) {
    return { cols: 0, rows: 0, diameter: 0, gap: 0, rowSizes: [] }
  }

  const targetAspect = width / height
  const isNearSquare = Math.abs(targetAspect - 1) < 0.15

  let best: { cols: number; rows: number; d: number; aspectDiff: number; exact: boolean } | null = null

  for (let cols = 1; cols <= count; cols++) {
    const rows = Math.ceil(count / cols)
    const dW = width / (cols + (cols - 1) * GAP_RATIO)
    const dH = height / (rows + (rows - 1) * GAP_RATIO)
    const d = Math.floor(Math.max(MIN_DIAMETER, Math.min(MAX_DIAMETER, Math.min(dW, dH))))
    const aspectDiff = Math.abs(Math.log(cols / rows / targetAspect))
    const exact = count % cols === 0

    if (!best) {
      best = { cols, rows, d, aspectDiff, exact }
      continue
    }

    if (d > best.d + 1) {
      best = { cols, rows, d, aspectDiff, exact }
      continue
    }

    if (Math.abs(d - best.d) <= 1) {
      // Exact fit beats partial rows when diameter and aspect ratio stay close
      if (exact && !best.exact && aspectDiff <= best.aspectDiff + 0.35) {
        best = { cols, rows, d, aspectDiff, exact }
        continue
      }
      if (!exact && best.exact && best.aspectDiff <= aspectDiff + 0.35) {
        continue
      }

      // Near-square exact tie (e.g. 3×4 vs 4×3, 4×5 vs 5×4): prefer cols <= rows
      if (isNearSquare && cols === best.rows && rows === best.cols) {
        if (cols <= rows) {
          best = { cols, rows, d, aspectDiff, exact }
        }
        continue
      }

      if (aspectDiff < best.aspectDiff - 0.01) {
        best = { cols, rows, d, aspectDiff, exact }
      } else if (Math.abs(aspectDiff - best.aspectDiff) <= 0.01 && d > best.d) {
        best = { cols, rows, d, aspectDiff, exact }
      }
    }
  }

  const chosen = best!
  const gap = Math.max(3, Math.round(chosen.d * GAP_RATIO))
  const fitW = (width - (chosen.cols - 1) * gap) / chosen.cols
  const fitH = (height - (chosen.rows - 1) * gap) / chosen.rows
  const diameter = Math.max(MIN_DIAMETER, Math.floor(Math.min(fitW, fitH, MAX_DIAMETER)))

  const rem = count % chosen.cols
  const rowSizes =
    rem > 0
      ? [rem, ...Array<number>(chosen.rows - 1).fill(chosen.cols)]
      : Array<number>(chosen.rows).fill(chosen.cols)

  return { cols: chosen.cols, rows: chosen.rows, diameter, gap, rowSizes }
}
