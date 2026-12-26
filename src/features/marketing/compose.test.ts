import { describe, expect, it } from 'vitest'
import { coverRect, FORMATS } from './compose'

describe('coverRect', () => {
  it('fills a square frame from a tall photo by cropping top and bottom', () => {
    const r = coverRect(1000, 2000, 1080, 1080)
    expect(r.w).toBeCloseTo(1080)
    expect(r.h).toBeCloseTo(2160)
    expect(r.x).toBeCloseTo(0)
    expect(r.y).toBeCloseTo(-540)
  })
  it('fills a story frame from a wide photo by cropping the sides', () => {
    const r = coverRect(2000, 1000, 1080, 1920)
    expect(r.h).toBeCloseTo(1920)
    expect(r.w).toBeCloseTo(3840)
    expect(r.x).toBeCloseTo((1080 - 3840) / 2)
  })
  it('never leaves a gap', () => {
    for (const [w, h] of [[800, 600], [600, 800], [1080, 1080], [4000, 3000]]) {
      const r = coverRect(w, h, 1080, 1920)
      expect(r.x).toBeLessThanOrEqual(0.0001); expect(r.y).toBeLessThanOrEqual(0.0001)
      expect(r.x + r.w).toBeGreaterThanOrEqual(1079.999); expect(r.y + r.h).toBeGreaterThanOrEqual(1919.999)
    }
  })
})

describe('picture sizes', () => {
  it('offers the Instagram square post, portrait post and story sizes', () => {
    expect(Object.fromEntries(Object.entries(FORMATS).map(([k, v]) => [k, [v.width, v.height]])))
      .toEqual({ square: [1080, 1080], portrait: [1080, 1350], story: [1080, 1920] })
  })
})
