/**
 * Photo quality check. Warnings only: they never stop the user and never change
 * the picture. All limits are RULES OF THUMB (tune them with real shop photos).
 */
import { makePlane, renderPlane, type Plane, type Quad, type Raster } from './geometry.ts'
import type { Pattern } from './pattern.ts'

export interface QualityNote {
  id: 'blur' | 'dark' | 'bright' | 'glare' | 'shadow' | 'small' | 'filling' | 'creased' | 'frame' | 'repeats'
  text: string
}

/** Every limit in one place. */
export const LIMITS = {
  /** Laplacian variance (0-255 grey, 480 px wide view) below this reads as out of focus. */
  blurVariance: 10,
  /** Flat, low-contrast cloth cannot be judged for blur. */
  blurMinContrast: 12,
  darkMean: 70,
  brightMean: 215,
  /** Share of near-white pixels that points to glare (when the cloth is not simply bright). */
  glareShare: 0.02,
  glareMaxShare: 0.4,
  /** Darkest quarter vs brightest quarter of the cloth. */
  shadowRatio: 0.6,
  /** Straightened cloth shorter than this (photo pixels) is low resolution. */
  minSidePx: 500,
  /** Cloth area as a share of the photo. */
  minFilling: 0.4,
  /** Block brightness wobble (std / mean) that points to creases or waves. */
  creaseWobble: 0.15,
  /** Colour distance between the crop's edge strip and the rest. */
  frameDistance: 90,
  frameStripShare: 0.06,
  minRepeats: 2,
} as const

const VIEW_WIDTH = 480

const luma = (d: Uint8ClampedArray, o: number) => 0.299 * d[o] + 0.587 * d[o + 1] + 0.114 * d[o + 2]

function areaShare(q: Quad): number {
  let sum = 0
  for (let i = 0; i < 4; i++) {
    const a = q[i], b = q[(i + 1) % 4]
    sum += a.x * b.y - b.x * a.y
  }
  return Math.abs(sum) / 2
}

function blockMeans(grey: Float32Array, w: number, h: number, n: number): number[] {
  const out: number[] = []
  for (let by = 0; by < n; by++) {
    for (let bx = 0; bx < n; bx++) {
      const x0 = Math.floor((bx * w) / n), x1 = Math.floor(((bx + 1) * w) / n)
      const y0 = Math.floor((by * h) / n), y1 = Math.floor(((by + 1) * h) / n)
      let sum = 0, count = 0
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { sum += grey[y * w + x]; count++ }
      out.push(count ? sum / count : 0)
    }
  }
  return out
}

/** Checks that need only the photo and where the corners are. `corners` are fractions of the photo. */
export function checkPhoto(photo: Raster, corners: Quad): QualityNote[] {
  const notes: QualityNote[] = []
  const inPixels = corners.map(c => ({ x: c.x * photo.width, y: c.y * photo.height })) as Quad

  if (areaShare(corners) < LIMITS.minFilling) {
    notes.push({ id: 'filling', text: 'The cloth fills only a small part of the photo. Move closer so it fills the picture.' })
  }

  let plane: Plane
  try { plane = makePlane(inPixels, photo.width, photo.height) } catch { return notes }
  if (Math.min(plane.width, plane.height) < LIMITS.minSidePx) {
    notes.push({ id: 'small', text: 'The photo is low resolution for this crop, so the pattern may look soft. Move closer or use a higher quality camera setting.' })
  }

  const w = Math.min(VIEW_WIDTH, Math.max(8, Math.round(plane.width)))
  const h = Math.max(8, Math.min(640, Math.round((w * plane.height) / plane.width)))
  const view = renderPlane(photo, plane, 0, 0, plane.width, plane.height, w, h)
  const d = view.data
  const grey = new Float32Array(w * h)
  let sum = 0, blown = 0
  for (let i = 0; i < grey.length; i++) {
    grey[i] = luma(d, i * 4)
    sum += grey[i]
    if (Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) >= 248) blown++
  }
  const mean = sum / grey.length
  let varSum = 0
  for (const g of grey) varSum += (g - mean) ** 2
  const contrast = Math.sqrt(varSum / grey.length)

  // blur: variance of the Laplacian
  if (contrast >= LIMITS.blurMinContrast) {
    let lap = 0, lapSq = 0, n = 0
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x
        const v = grey[i - 1] + grey[i + 1] + grey[i - w] + grey[i + w] - 4 * grey[i]
        lap += v; lapSq += v * v; n++
      }
    }
    const variance = lapSq / n - (lap / n) ** 2
    if (variance < LIMITS.blurVariance) {
      notes.push({ id: 'blur', text: 'The photo looks blurry. Hold the phone steady, tap the cloth to focus, and retake.' })
    }
  }

  // light
  const blownShare = blown / grey.length
  if (mean < LIMITS.darkMean) {
    notes.push({ id: 'dark', text: 'The photo is quite dark, so colours may look wrong. Use more light.' })
  } else if (mean > LIMITS.brightMean) {
    notes.push({ id: 'bright', text: 'The photo is very bright, so colours may look washed out. Move out of direct light.' })
  } else if (blownShare > LIMITS.glareShare && blownShare < LIMITS.glareMaxShare) {
    notes.push({ id: 'glare', text: 'There is glare (shiny white patches). Turn off the flash or tilt the cloth away from the window.' })
  }
  const quarters = blockMeans(grey, w, h, 2).filter(v => v > 0)
  if (quarters.length === 4 && Math.min(...quarters) / Math.max(...quarters) < LIMITS.shadowRatio) {
    notes.push({ id: 'shadow', text: 'One side is much darker than the other (a shadow). Even light gives truer colours.' })
  }

  // creases and waves: how much block brightness differs from its neighbours
  const N = 12
  const blocks = blockMeans(grey, w, h, N)
  let wobble = 0, wobbleN = 0
  for (let by = 1; by < N - 1; by++) {
    for (let bx = 1; bx < N - 1; bx++) {
      const i = by * N + bx
      const around = (blocks[i - 1] + blocks[i + 1] + blocks[i - N] + blocks[i + N]) / 4
      wobble += (blocks[i] - around) ** 2
      wobbleN++
    }
  }
  if (mean > 1 && Math.sqrt(wobble / wobbleN) / mean > LIMITS.creaseWobble) {
    notes.push({ id: 'creased', text: 'The cloth looks creased or wavy. Smooth it flat (tape the corners down) and retake.' })
  }

  // something that is not cloth along the edge of the crop (label, background, screen edge)
  const strip = Math.max(2, Math.round(Math.min(w, h) * LIMITS.frameStripShare))
  const inner = [0, 0, 0]
  let innerN = 0
  const edge = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]] // top, bottom, left, right: r g b count
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4
      const sides = [y < strip, y >= h - strip, x < strip, x >= w - strip]
      let onEdge = false
      sides.forEach((on, s) => {
        if (!on) return
        onEdge = true
        edge[s][0] += d[o]; edge[s][1] += d[o + 1]; edge[s][2] += d[o + 2]; edge[s][3]++
      })
      if (!onEdge) { inner[0] += d[o]; inner[1] += d[o + 1]; inner[2] += d[o + 2]; innerN++ }
    }
  }
  if (innerN) {
    const odd = edge.some(e => e[3] > 0 && Math.hypot(
      e[0] / e[3] - inner[0] / innerN, e[1] / e[3] - inner[1] / innerN, e[2] / e[3] - inner[2] / innerN,
    ) > LIMITS.frameDistance)
    if (odd) {
      notes.push({ id: 'frame', text: 'Something that is not cloth (a label, the table or a screen edge) may be inside the crop. Move the corners in.' })
    }
  }
  return notes
}

/** Check that needs the found pattern: at least 2 repeats must be visible. */
export function checkRepeats(pattern: Pattern): QualityNote[] {
  if (pattern.plain) return []
  if (1 / pattern.periodX < LIMITS.minRepeats || 1 / pattern.periodY < LIMITS.minRepeats) {
    return [{ id: 'repeats', text: 'Fewer than 2 repeats are visible. Take the photo from further back so the pattern repeats at least twice each way.' }]
  }
  return []
}
