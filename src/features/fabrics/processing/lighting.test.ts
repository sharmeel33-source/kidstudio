import { describe, expect, it } from 'vitest'
import { flattenLighting } from './lighting.ts'
import type { Raster } from './geometry.ts'

// TEST DATA ONLY — a made-up cloth: white, navy and rust blocks under a shadow.
const W = 240
const H = 240
const COLOURS: [number, number, number][] = [[238, 234, 226], [28, 52, 84], [176, 84, 44], [120, 150, 190]]

function cloth(shadow: number): Raster {
  const data = new Uint8ClampedArray(W * H * 4)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const block = (Math.floor(x / 20) + Math.floor(y / 20)) % COLOURS.length
      const light = 1 - shadow * (x / W)
      COLOURS[block].forEach((c, k) => { data[(y * W + x) * 4 + k] = c * light })
      data[(y * W + x) * 4 + 3] = 255
    }
  }
  return { data, width: W, height: H }
}

const mean = (img: Raster, from: number, to: number) => {
  let sum = 0, n = 0
  for (let y = 0; y < H; y++) {
    for (let x = from; x < to; x++) {
      const o = (y * W + x) * 4
      sum += 0.299 * img.data[o] + 0.587 * img.data[o + 1] + 0.114 * img.data[o + 2]
      n++
    }
  }
  return sum / n
}

describe('flattenLighting', () => {
  it('evens out a shadow and never darkens the cloth', () => {
    const before = cloth(0.3)
    const after = cloth(0.3)
    flattenLighting(after, 80, 80)
    const gapBefore = mean(before, 0, 40) / mean(before, W - 40, W)
    const gapAfter = mean(after, 0, 40) / mean(after, W - 40, W)
    expect(Math.abs(gapAfter - 1)).toBeLessThan(Math.abs(gapBefore - 1) * 0.5)
    for (let i = 0; i < before.data.length; i += 4) {
      expect(after.data[i + 1]).toBeGreaterThanOrEqual(before.data[i + 1] - 1)
    }
  })

  it('keeps every colour: red:green:blue ratios do not move', () => {
    const before = cloth(0.3)
    const after = cloth(0.3)
    flattenLighting(after, 80, 80)
    for (let i = 0; i < before.data.length; i += 4 * 37) {
      const g0 = before.data[i + 1], g1 = after.data[i + 1]
      if (g0 < 40) continue // very dark values are too coarse to compare
      expect(after.data[i] / g1).toBeCloseTo(before.data[i] / g0, 1)
      expect(after.data[i + 2] / g1).toBeCloseTo(before.data[i + 2] / g0, 1)
    }
  })

  it('leaves whites white: no channel shifts further than the others', () => {
    const img = cloth(0.3)
    flattenLighting(img, 80, 80)
    const o = (5 * W + 5) * 4 // a white block near the dark side
    const [r, g, b] = [img.data[o], img.data[o + 1], img.data[o + 2]]
    expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThanOrEqual(238 - 226 + 3)
    expect(g).toBeGreaterThanOrEqual(200)
  })

  it('leaves evenly lit cloth alone', () => {
    const before = cloth(0)
    const after = cloth(0)
    flattenLighting(after, 80, 80)
    let worst = 0
    for (let i = 0; i < before.data.length; i++) worst = Math.max(worst, Math.abs(before.data[i] - after.data[i]))
    expect(worst).toBeLessThanOrEqual(12)
  })

  it('with only about one repeat in view, still keeps colours and never darkens', () => {
    const before = cloth(0.3)
    const after = cloth(0.3)
    flattenLighting(after, 200, 200)
    for (let i = 0; i < before.data.length; i += 4 * 29) {
      const g0 = before.data[i + 1], g1 = after.data[i + 1]
      expect(g1).toBeGreaterThanOrEqual(g0 - 1)
      expect(g1).toBeLessThanOrEqual(g0 * 1.7 + 1)
      if (g0 >= 40) expect(after.data[i] / g1).toBeCloseTo(before.data[i] / g0, 1)
    }
  })
})
