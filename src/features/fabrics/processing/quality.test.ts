import { describe, expect, it } from 'vitest'
import { checkPhoto, checkRepeats } from './quality.ts'
import type { Quad, Raster } from './geometry.ts'

// TEST DATA ONLY: made-up cloth pictures.
const FULL: Quad = [{ x: 0.05, y: 0.05 }, { x: 0.95, y: 0.05 }, { x: 0.95, y: 0.95 }, { x: 0.05, y: 0.95 }]

function make(w: number, h: number, pixel: (x: number, y: number) => [number, number, number]): Raster {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [r, g, b] = pixel(x, y)
    const o = (y * w + x) * 4
    data[o] = r; data[o + 1] = g; data[o + 2] = b; data[o + 3] = 255
  }
  return { data, width: w, height: h }
}
const check = (r: Raster) => checkPhoto(r, FULL).map(n => n.id)
/** sharp checks: 30 px squares */
const gingham = (x: number, y: number): [number, number, number] =>
  (Math.floor(x / 30) + Math.floor(y / 30)) % 2 ? [220, 215, 205] : [60, 90, 140]

describe('checkPhoto', () => {
  it('passes a sharp, even picture', () => {
    expect(check(make(1200, 1200, gingham))).toEqual([])
  })
  it('flags blur', () => {
    const smooth = make(1200, 1200, (x, y) => {
      const t = 0.5 + 0.5 * Math.sin(x / 200) * Math.sin(y / 200)
      return [100 + 60 * t, 110 + 60 * t, 120 + 60 * t]
    })
    expect(check(smooth)).toContain('blur')
  })
  it('flags dark and bright pictures', () => {
    expect(check(make(1200, 1200, (x, y) => (gingham(x, y).map(c => c * 0.3) as [number, number, number])))).toContain('dark')
    expect(check(make(1200, 1200, (x, y) => (gingham(x, y).map(c => 185 + c * 0.3) as [number, number, number])))).toContain('bright')
  })
  it('flags glare patches', () => {
    const r = make(1200, 1200, (x, y) => (x > 400 && x < 560 && y > 400 && y < 560 ? [255, 255, 255] : gingham(x, y)))
    expect(check(r)).toContain('glare')
  })
  it('flags a one-sided shadow', () => {
    const r = make(1200, 1200, (x, y) => gingham(x, y).map(c => c * (x < 600 ? 0.4 : 1)) as [number, number, number])
    expect(check(r)).toContain('shadow')
  })
  it('flags low resolution and cloth not filling the photo', () => {
    expect(check(make(400, 400, gingham))).toContain('small')
    const small: Quad = [{ x: 0.3, y: 0.3 }, { x: 0.6, y: 0.3 }, { x: 0.6, y: 0.6 }, { x: 0.3, y: 0.6 }]
    expect(checkPhoto(make(1200, 1200, gingham), small).map(n => n.id)).toContain('filling')
  })
  it('flags a white frame inside the crop', () => {
    const r = make(1200, 1200, (x, y) => (x < 80 + 60 ? [250, 250, 250] : gingham(x, y)))
    expect(check(r)).toContain('frame')
  })
  it('flags creases', () => {
    const r = make(1200, 1200, (x) => {
      const k = 1 - 0.35 * (Math.floor((x - 60) / 90) % 2)
      return [150 * k, 140 * k, 130 * k]
    })
    expect(check(r)).toContain('creased')
  })
})

describe('checkRepeats', () => {
  const base = { plain: false, x0: 0, y0: 0, periodX: 0.2, periodY: 0.2, nx: 4, ny: 4 }
  it('warns when fewer than 2 repeats fit', () => {
    expect(checkRepeats({ ...base, periodX: 0.7 })).toHaveLength(1)
    expect(checkRepeats(base)).toEqual([])
    expect(checkRepeats({ ...base, plain: true, periodX: 0.9 })).toEqual([])
  })
})
