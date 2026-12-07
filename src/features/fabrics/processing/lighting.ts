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

/**
 * Flattens shading and patches in place. `winX` / `winY` should be one pattern
 * repeat in pixels: anything that changes more slowly than that is light.
 */
export function flattenLighting(img: Raster, winX: number, winY: number): void {
  const { data, width, height } = img
  const grey = new Float32Array(width * height)
  let total = 0
  for (let i = 0; i < grey.length; i++) {
    grey[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]
    total += grey[i]
  }
  const mean = total / grey.length
  // twice over: a single box average leaves faint square steps behind
  const light = blur(blur(grey, width, height, winX, winY), width, height, winX, winY)
  for (let i = 0; i < grey.length; i++) {
    const gain = Math.min(2.2, Math.max(0.5, mean / Math.max(1, light[i])))
    data[i * 4] *= gain
    data[i * 4 + 1] *= gain
    data[i * 4 + 2] *= gain
  }
}
