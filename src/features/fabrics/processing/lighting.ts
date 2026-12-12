/** Removes uneven light by dividing a picture by a heavily blurred copy of itself. */
import type { Raster } from './geometry.ts'

/**
 * Running average over exactly `win` pixels. Near an edge the window slides
 * inwards instead of shrinking, so it always covers a whole repeat and the
 * pattern itself averages out.
 */
function blur(src: Float32Array, w: number, h: number, winX: number, winY: number): Float32Array {
  const pass = (input: Float32Array, length: number, lines: number, step: number, stride: number, win: number) => {
    const size = Math.max(1, Math.min(length, Math.round(win)))
    const out = new Float32Array(input.length)
    const sum = new Float64Array(length + 1)
    for (let line = 0; line < lines; line++) {
      const start = line * stride
      for (let i = 0; i < length; i++) sum[i + 1] = sum[i] + input[start + i * step]
      for (let i = 0; i < length; i++) {
        const a = Math.max(0, Math.min(length - size, i - (size >> 1)))
        out[start + i * step] = (sum[a + size] - sum[a]) / size
      }
    }
    return out
  }
  return pass(pass(src, w, h, 1, w, winX), h, w, w, 1, winY)
}

/** Biggest brightening allowed: beyond this a "shadow" is more likely real cloth. */
const MAX_GAIN = 1.7
/** Below this many repeats in view, only a straight tilt is fitted. */
const MIN_REPEATS_FOR_LOCAL = 2.5
const GRID = 24

/** Least-squares fit of `terms` to values at the grid points (tiny ridge keeps it stable). */
function fitSurface(rows: number[][], values: number[]): number[] {
  const k = rows[0].length
  const a = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => (i === j ? 1e-6 : 0)))
  const b = new Array<number>(k).fill(0)
  rows.forEach((row, n) => {
    for (let i = 0; i < k; i++) {
      b[i] += row[i] * values[n]
      for (let j = 0; j < k; j++) a[i][j] += row[i] * row[j]
    }
  })
  for (let col = 0; col < k; col++) {
    let pivot = col
    for (let r = col + 1; r < k; r++) if (Math.abs(a[r][col]) > Math.abs(a[pivot][col])) pivot = r
    ;[a[col], a[pivot]] = [a[pivot], a[col]]
    ;[b[col], b[pivot]] = [b[pivot], b[col]]
    for (let r = col + 1; r < k; r++) {
      const f = a[r][col] / a[col][col]
      for (let c = col; c < k; c++) a[r][c] -= f * a[col][c]
      b[r] -= f * b[col]
    }
  }
  const x = new Array<number>(k).fill(0)
  for (let i = k - 1; i >= 0; i--) {
    let sum = b[i]
    for (let j = i + 1; j < k; j++) sum -= a[i][j] * x[j]
    x[i] = sum / a[i][i]
  }
  return x
}

/**
 * Evens out brightness in place WITHOUT changing colours.
 * The light is estimated from brightness only (locally when enough repeats are
 * in view, otherwise as a straight tilt). The cloth is then brightened
 * towards its best-lit part by multiplying red, green and blue by the same
 * amount, so hue and saturation stay put; the darkest parts rise, nothing is
 * darkened. A pixel that would pass white is scaled back as a whole, so whites
 * stay white instead of turning pink.
 *
 * `winX` / `winY` should be one pattern repeat in pixels.
 */
export function flattenLighting(img: Raster, winX: number, winY: number): void {
  const { data, width, height } = img
  const grey = new Float32Array(width * height)
  for (let i = 0; i < grey.length; i++) {
    grey[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]
  }
  const averaged = blur(blur(grey, width, height, winX, winY), width, height, winX, winY)

  // With enough repeats in view a repeat-sized average removes the pattern and
  // leaves the light (patches, creases included). With fewer, the average would
  // follow the pattern itself, so only a straight tilt is fitted instead.
  const local = width / Math.max(1, winX) >= MIN_REPEATS_FOR_LOCAL && height / Math.max(1, winY) >= MIN_REPEATS_FOR_LOCAL
  let lightAt: (x: number, y: number) => number
  let best: number
  if (local) {
    lightAt = (x, y) => Math.max(1, averaged[y * width + x])
    const sample: number[] = []
    for (let i = 0; i < averaged.length; i += 7) sample.push(averaged[i])
    sample.sort((p, q) => p - q)
    best = sample[Math.floor(sample.length * 0.9)]
  } else {
    const rows: number[][] = []
    const logs: number[] = []
    for (let gy = 0; gy < GRID; gy++) {
      for (let gx = 0; gx < GRID; gx++) {
        const x = Math.min(width - 1, Math.floor(((gx + 0.5) / GRID) * width))
        const y = Math.min(height - 1, Math.floor(((gy + 0.5) / GRID) * height))
        rows.push([1, ((gx + 0.5) / GRID) * 2 - 1, ((gy + 0.5) / GRID) * 2 - 1])
        logs.push(Math.log(Math.max(1, averaged[y * width + x])))
      }
    }
    const c = fitSurface(rows, logs)
    const surface = (u: number, v: number) => Math.exp(c[0] + c[1] * u + c[2] * v)
    lightAt = (x, y) => surface(((x + 0.5) / width) * 2 - 1, ((y + 0.5) / height) * 2 - 1)
    best = 0
    for (const row of rows) best = Math.max(best, surface(row[1], row[2]))
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const gain = Math.min(MAX_GAIN, Math.max(1, best / lightAt(x, y)))
      const o = (y * width + x) * 4
      let r = data[o] * gain, g = data[o + 1] * gain, b = data[o + 2] * gain
      const top = Math.max(r, g, b)
      if (top > 255) { const k = 255 / top; r *= k; g *= k; b *= k }
      data[o] = r
      data[o + 1] = g
      data[o + 2] = b
    }
  }
}
