/**
 * "Photo pattern": the real photo, evenly lit and cut so that it wraps around.
 */
import type { Plane, Raster } from './geometry.ts'
import { renderPlane } from './geometry.ts'
import { flattenLighting } from './lighting.ts'
import { BLEND_SHARE, type Pattern } from './pattern.ts'

export const MAX_TILE = 2048

/** How far (px) either side of the cut the two pictures are mixed. */
const FEATHER = 2

/**
 * The least visible path through an overlap: for every line, where to switch
 * from one copy of the cloth to the other so that the two look most alike.
 */
function bestCut(difference: (along: number, across: number) => number, lines: number, overlap: number) {
  const cost = new Float32Array(lines * overlap)
  const from = new Int32Array(lines * overlap)
  for (let l = 0; l < lines; l++) {
    for (let o = 0; o < overlap; o++) {
      let best = 0, previous = o
      if (l > 0) {
        best = Infinity
        for (let p = Math.max(0, o - 1); p <= Math.min(overlap - 1, o + 1); p++) {
          if (cost[(l - 1) * overlap + p] < best) { best = cost[(l - 1) * overlap + p]; previous = p }
        }
      }
      // keep the feathered strip fully inside the overlap
      const edge = o < FEATHER || o >= overlap - FEATHER ? 1e9 : 0
      cost[l * overlap + o] = best + difference(l, o) + edge
      from[l * overlap + o] = previous
    }
  }
  const path = new Int32Array(lines)
  let end = 0
  for (let o = 1; o < overlap; o++) {
    if (cost[(lines - 1) * overlap + o] < cost[(lines - 1) * overlap + end]) end = o
  }
  for (let l = lines - 1; l >= 0; l--) {
    path[l] = end
    end = from[l * overlap + end]
  }
  return path
}

/**
 * Join the strip just past one edge onto the opposite edge. Instead of fading
 * the whole strip (which blurs), cut along the best matching path.
 */
function wrapAxis(src: Raster, size: number, across: boolean): Raster {
  const overlap = (across ? src.width : src.height) - size
  const lines = across ? src.height : src.width
  const width = across ? size : src.width
  const height = across ? src.height : size
  const out = new Uint8ClampedArray(width * height * 4)
  const index = (pos: number, line: number, w: number) => (across ? line * w + pos : pos * w + line) * 4

  for (let line = 0; line < lines; line++) {
    for (let pos = 0; pos < size; pos++) {
      const a = index(pos, line, src.width)
      const o = index(pos, line, width)
      for (let c = 0; c < 4; c++) out[o + c] = src.data[a + c]
    }
  }
  if (overlap > FEATHER * 2) {
    const difference = (line: number, pos: number) => {
      const a = index(pos, line, src.width), b = index(pos + size, line, src.width)
      return (src.data[a] - src.data[b]) ** 2 + (src.data[a + 1] - src.data[b + 1]) ** 2
        + (src.data[a + 2] - src.data[b + 2]) ** 2
    }
    // after the first direction the picture wraps sideways: run the second cut
    // over three copies and keep the middle one, so the cut wraps too
    const copies = across ? 1 : 3
    const path = bestCut((l, p) => difference(l % lines, p), lines * copies, overlap)
    const start = across ? 0 : lines
    for (let line = 0; line < lines; line++) {
      const cut = path[start + line]
      for (let pos = 0; pos < overlap; pos++) {
        // before the cut: the continuation from the far side; after it: this side
        const mix = Math.min(1, Math.max(0, (pos - cut + FEATHER) / (FEATHER * 2)))
        const a = index(pos, line, src.width), b = index(pos + size, line, src.width)
        const o = index(pos, line, width)
        for (let c = 0; c < 3; c++) out[o + c] = src.data[a + c] * mix + src.data[b + c] * (1 - mix)
      }
    }
  }
  return { data: out, width, height }
}

export function makeSeamless(extended: Raster, width: number, height: number): Raster {
  return wrapAxis(wrapAxis(extended, width, true), height, false)
}

/**
 * Nudge the repeat size and starting point so the two edges that will meet are
 * as alike as possible: an exact whole number of repeats needs no blending.
 */
export function snapToRepeats(photo: Raster, plane: Plane, pattern: Pattern): Pattern {
  if (pattern.plain) return pattern
  const scale = Math.min(1, 700 / Math.max(plane.width, plane.height))
  const img = renderPlane(
    photo, plane, 0, 0, plane.width, plane.height,
    Math.round(plane.width * scale), Math.round(plane.height * scale),
  )
  flattenLighting(img, pattern.periodX * img.width, pattern.periodY * img.height)

  const snap = (across: boolean) => {
    const length = across ? img.width : img.height
    const lines = across ? img.height : img.width
    const period = (across ? pattern.periodX : pattern.periodY) * length
    const count = across ? pattern.nx : pattern.ny
    const start = (across ? pattern.x0 : pattern.y0) * length
    const strip = Math.max(2, Math.round(period * BLEND_SHARE))
    const pixel = (pos: number, line: number) => {
      const o = (across ? line * img.width + pos : pos * img.width + line) * 4
      return img.data[o] * 0.3 + img.data[o + 1] * 0.6 + img.data[o + 2] * 0.1
    }
    let best = { error: Infinity, span: count * period, start }
    for (let stretch = -0.03; stretch <= 0.0301; stretch += 0.003) {
      const span = Math.round(count * period * (1 + stretch))
      for (let shift = -Math.round(period / 2); shift <= period / 2; shift += 2) {
        const from = Math.round(start + shift)
        if (from < 0 || from + span + strip > length) continue
        let error = 0, n = 0
        for (let line = 0; line < lines; line += 4) {
          for (let k = 0; k < strip; k += 2) {
            error += Math.abs(pixel(from + k, line) - pixel(from + span + k, line))
            n++
          }
        }
        error = error / n + Math.abs(stretch) * 20 // do not bend the size without reason
        if (error < best.error) best = { error, span, start: from }
      }
    }
    return { period: best.span / count / length, start: best.start / length }
  }

  const x = snap(true)
  const y = snap(false)
  return { ...pattern, periodX: x.period, x0: x.start, periodY: y.period, y0: y.start }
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
    // plain cloth has no repeat, so use a quarter of the tile instead
    flattenLighting(
      extended,
      pattern.plain ? width / 4 : width / pattern.nx,
      pattern.plain ? height / 4 : height / pattern.ny,
    )
  }
  return makeSeamless(extended, width, height)
}
