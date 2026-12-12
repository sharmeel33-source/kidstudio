/**
 * Clears thin leftover strips along the edge of a logo picture: a border line
 * the background removal could not reach (it only starts from edge pixels that
 * match the background colour). Real parts of a logo are never touched: only a
 * piece that touches the picture's edge AND is a hair-thin, long strip goes.
 */

const VISIBLE = 12
/** thicker than this share of the picture's long side is a design, not a border line */
const MAX_THICKNESS = 0.015
/** a strip is at least this many times longer than it is thick */
const MIN_ELONGATION = 10

/** Clears the strips in place. Returns how many pieces were cleared. */
export function clearEdgeStrips(data: Uint8ClampedArray, width: number, height: number): number {
  const seen = new Uint8Array(width * height)
  const limit = Math.max(2, Math.round(Math.max(width, height) * MAX_THICKNESS))
  let cleared = 0

  for (let start = 0; start < seen.length; start++) {
    if (seen[start] || data[start * 4 + 3] < VISIBLE) continue
    // one connected piece of visible pixels
    const piece: number[] = [start]
    seen[start] = 1
    let left = width, right = -1, top = height, bottom = -1
    for (let head = 0; head < piece.length; head++) {
      const i = piece[head]
      const x = i % width
      const y = (i - x) / width
      left = Math.min(left, x); right = Math.max(right, x)
      top = Math.min(top, y); bottom = Math.max(bottom, y)
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue
        const n = ny * width + nx
        if (seen[n] || data[n * 4 + 3] < VISIBLE) continue
        seen[n] = 1
        piece.push(n)
      }
    }
    const w = right - left + 1
    const h = bottom - top + 1
    const touchesEdge = left === 0 || top === 0 || right === width - 1 || bottom === height - 1
    const thin = Math.min(w, h)
    if (touchesEdge && thin <= limit && Math.max(w, h) >= thin * MIN_ELONGATION) {
      for (const i of piece) data[i * 4 + 3] = 0
      cleared++
    }
  }
  return cleared
}
