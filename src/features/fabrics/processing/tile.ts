/** Turns the chosen repeats into an evenly lit, seamless texture tile. */
import type { Plane, Raster } from './geometry.ts'
import { renderPlane } from './geometry.ts'
import { BLEND_SHARE, type Pattern } from './pattern.ts'

export const MAX_TILE = 2048

/**
 * Remove uneven lighting. The average of one whole repeat does not depend on the
 * pattern, so any slow change between repeat averages is light and shadow.
 * Fits a smooth surface to those averages and divides it out (in place).
 */
export function evenLighting(img: Raster, cellsX: number, cellsY: number, cellW: number, cellH: number) {
  const degree = (n: number) => Math.min(2, n - 1)
  const terms: [number, number][] = []
  for (let i = 0; i <= degree(cellsX); i++) {
    for (let j = 0; j <= degree(cellsY); j++) if (i + j <= 2) terms.push([i, j])
  }
  if (terms.length < 2) return

  const basis = (x: number, y: number) => {
    const u = x / img.width - 0.5, v = y / img.height - 0.5
    return terms.map(([i, j]) => u ** i * v ** j)
  }
  const n = terms.length
  const normal = Array.from({ length: n }, () => new Array<number>(n + 1).fill(0))
  let total = 0, cells = 0
  for (let cy = 0; cy < cellsY; cy++) {
    for (let cx = 0; cx < cellsX; cx++) {
      let sum = 0, count = 0
      const x1 = Math.min(img.width, Math.round((cx + 1) * cellW))
      const y1 = Math.min(img.height, Math.round((cy + 1) * cellH))
      for (let y = Math.round(cy * cellH); y < y1; y++) {
        for (let x = Math.round(cx * cellW); x < x1; x++) {
          const o = (y * img.width + x) * 4
          sum += 0.299 * img.data[o] + 0.587 * img.data[o + 1] + 0.114 * img.data[o + 2]
          count++
        }
      }
      if (!count) continue
      const mean = sum / count
      const b = basis((cx + 0.5) * cellW, (cy + 0.5) * cellH)
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) normal[r][c] += b[r] * b[c]
        normal[r][n] += b[r] * mean
      }
      total += mean
      cells++
    }
  }

  for (let col = 0; col < n; col++) {
    if (Math.abs(normal[col][col]) < 1e-9) return
    for (let r = 0; r < n; r++) {
      if (r === col) continue
      const f = normal[r][col] / normal[col][col]
      for (let c = col; c <= n; c++) normal[r][c] -= f * normal[col][c]
    }
  }
  const coef = normal.map((row, i) => row[n] / row[i])
  const target = total / cells

  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      const b = basis(x + 0.5, y + 0.5)
      let light = 0
      for (let i = 0; i < n; i++) light += coef[i] * b[i]
      const gain = Math.min(1.8, Math.max(0.6, target / Math.max(1, light)))
      const o = (y * img.width + x) * 4
      img.data[o] *= gain
      img.data[o + 1] *= gain
      img.data[o + 2] *= gain
    }
  }
}

/**
 * Cross-fade the strip just past the right/bottom edge into the left/top edge,
 * so the last pixel of one tile flows into the first pixel of the next.
 */
export function makeSeamless(extended: Raster, width: number, height: number): Raster {
  const mx = extended.width - width
  const my = extended.height - height
  const src = extended.data
  const out = new Uint8ClampedArray(width * height * 4)
  const smooth = (t: number) => t * t * (3 - 2 * t)
  const at = (x: number, y: number, c: number) => src[(y * extended.width + x) * 4 + c]

  for (let y = 0; y < height; y++) {
    const wy = y < my ? smooth(y / my) : 1
    for (let x = 0; x < width; x++) {
      const wx = x < mx ? smooth(x / mx) : 1
      const o = (y * width + x) * 4
      for (let c = 0; c < 3; c++) {
        let value = at(x, y, c)
        if (wx < 1) value = value * wx + at(x + width, y, c) * (1 - wx)
        if (wy < 1) {
          let beyond = at(x, y + height, c)
          if (wx < 1) beyond = beyond * wx + at(x + width, y + height, c) * (1 - wx)
          value = value * wy + beyond * (1 - wy)
        }
        out[o + c] = value
      }
      out[o + 3] = 255
    }
  }
  return { data: out, width, height }
}

/**
 * Pixel size of the tile. `repeatAspect` (height ÷ width of one repeat) fixes
 * the proportions, so the tile is never stretched when drawn at real size.
 */
export function tilePixels(pattern: Pattern, plane: Plane, aspect: number, maxSide = MAX_TILE) {
  let width = pattern.nx * pattern.periodX * plane.width // the photo's own detail, no enlarging
  let height = width * (pattern.ny * aspect) / pattern.nx
  const shrink = Math.min(1, maxSide / Math.max(width, height))
  width *= shrink
  height *= shrink
  return { width: Math.max(2, Math.round(width)), height: Math.max(2, Math.round(height)) }
}

export function buildTile(
  photo: Raster, plane: Plane, pattern: Pattern, aspect: number,
  options: { evenLight: boolean; maxSide?: number },
): Raster {
  const { width, height } = tilePixels(pattern, plane, aspect, options.maxSide)
  const marginX = Math.round((BLEND_SHARE * width) / pattern.nx)
  const marginY = Math.round((BLEND_SHARE * height) / pattern.ny)
  const spanX = pattern.nx * pattern.periodX * plane.width
  const spanY = pattern.ny * pattern.periodY * plane.height
  const extended = renderPlane(
    photo, plane,
    pattern.x0 * plane.width, pattern.y0 * plane.height,
    spanX * (1 + marginX / width), spanY * (1 + marginY / height),
    width + marginX, height + marginY,
  )
  if (options.evenLight) {
    // plain cloth has no repeat, so measure the light on a fixed grid instead
    const cellsX = pattern.plain ? 6 : pattern.nx
    const cellsY = pattern.plain ? 6 : pattern.ny
    evenLighting(extended, cellsX, cellsY, width / cellsX, height / cellsY)
  }
  return makeSeamless(extended, width, height)
}
