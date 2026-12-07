/**
 * Finds how often a straightened fabric pattern repeats, across and down,
 * using autocorrelation: slide the picture over itself and see which shift
 * makes it line up again.
 */
import type { Raster } from './geometry.ts'

export interface Repeat {
  /** Repeat width and height in pixels of the analysed raster. */
  periodX: number
  periodY: number
}

const MIN_PERIOD = 8      // px — anything finer is weave texture or noise
const MIN_CONTRAST = 4    // grey levels — below this the cloth is plain
const MIN_MATCH = 0.2     // correlation needed to believe there is a repeat

/** Brightness with fine noise smoothed and slow lighting changes removed. */
function prepare({ data, width, height }: Raster): Float32Array {
  const grey = new Float32Array(width * height)
  for (let i = 0; i < grey.length; i++) {
    grey[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]
  }
  const smooth = boxBlur(grey, width, height, 1)
  const lighting = boxBlur(grey, width, height, Math.round(Math.min(width, height) / 5))
  for (let i = 0; i < grey.length; i++) smooth[i] -= lighting[i]
  return smooth
}

function boxBlur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const pass = (input: Float32Array, length: number, lines: number, step: number, stride: number) => {
    const out = new Float32Array(input.length)
    const sum = new Float64Array(length + 1)
    for (let line = 0; line < lines; line++) {
      const start = line * stride
      for (let i = 0; i < length; i++) sum[i + 1] = sum[i] + input[start + i * step]
      for (let i = 0; i < length; i++) {
        const a = Math.max(0, i - r), b = Math.min(length, i + r + 1)
        out[start + i * step] = (sum[b] - sum[a]) / (b - a)
      }
    }
    return out
  }
  return pass(pass(src, w, h, 1, w), h, w, w, 1)
}

/** Match score (-1…1) for every shift along one direction. */
function correlation(img: Float32Array, w: number, h: number, across: boolean): Float32Array {
  const length = across ? w : h
  const lines = across ? h : w
  const step = across ? 1 : w
  const stride = across ? w : 1
  const lineStep = Math.max(1, Math.floor(lines / 160))
  const scores = new Float32Array(Math.floor(length * 0.55))
  for (let shift = 0; shift < scores.length; shift++) {
    let ab = 0, aa = 0, bb = 0
    for (let line = 0; line < lines; line += lineStep) {
      const start = line * stride
      for (let i = 0; i + shift < length; i++) {
        const a = img[start + i * step]
        const b = img[start + (i + shift) * step]
        ab += a * b; aa += a * a; bb += b * b
      }
    }
    scores[shift] = ab / (Math.sqrt(aa * bb) || 1)
  }
  return scores
}

/** Sub-pixel position of the peak within ±reach of `near`, or null. */
function peakNear(scores: Float32Array, near: number, reach: number): number | null {
  let best = -1
  const from = Math.max(1, Math.floor(near - reach))
  const to = Math.min(scores.length - 2, Math.ceil(near + reach))
  for (let i = from; i <= to; i++) {
    if (scores[i] >= scores[i - 1] && scores[i] >= scores[i + 1] && (best < 0 || scores[i] > scores[best])) {
      best = i
    }
  }
  if (best < 0) return null
  const a = scores[best - 1], b = scores[best], c = scores[best + 1]
  const bend = a - 2 * b + c
  return best + (bend ? (a - c) / (2 * bend) : 0)
}

function period(scores: Float32Array): number | null {
  const peaks: number[] = []
  let lowest = 1
  for (let i = 1; i < scores.length - 1; i++) {
    lowest = Math.min(lowest, scores[i])
    // a real repeat first stops matching, then matches again
    if (i >= MIN_PERIOD && scores[i] >= scores[i - 1] && scores[i] > scores[i + 1]
      && scores[i] > MIN_MATCH && scores[i] - lowest > 0.15) {
      peaks.push(i)
    }
  }
  if (!peaks.length) return null
  const best = Math.max(...peaks.map(i => scores[i]))
  const first = peaks.find(i => scores[i] >= best * 0.8)!
  let value = peakNear(scores, first, 2) ?? first

  // measure across as many repeats as possible for accuracy
  for (let k = 2; k * value < scores.length - 2; k++) {
    const far = peakNear(scores, k * value, Math.max(2, value * 0.15))
    if (far === null || scores[Math.round(far)] < MIN_MATCH) break
    value = far / k
  }
  return value
}

/** Returns null for plain / solid fabrics or when no repeat is visible. */
export function detectRepeat(raster: Raster): Repeat | null {
  const { width, height } = raster
  const img = prepare(raster)
  let energy = 0
  for (const v of img) energy += v * v
  if (Math.sqrt(energy / img.length) < MIN_CONTRAST) return null

  const x = period(correlation(img, width, height, true))
  const y = period(correlation(img, width, height, false))
  if (x === null && y === null) return null
  // stripes repeat one way only: any length works the other way, so match it
  return { periodX: x ?? y!, periodY: y ?? x! }
}
