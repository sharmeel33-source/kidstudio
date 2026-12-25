import { describe, expect, it } from 'vitest'
import { CUTOUT_LIMITS, isUsableCutout, opaqueBounds, transparentShare } from './cutout'

const pixels = (alphas: number[]) => Uint8ClampedArray.from(alphas.flatMap(a => [10, 20, 30, a]))

describe('transparentShare', () => {
  it('counts the see-through pixels', () => {
    expect(transparentShare(pixels([0, 0, 255, 255]))).toBe(0.5)
    expect(transparentShare(pixels([255, 255]))).toBe(0)
    expect(transparentShare(pixels([0, 5, 15]))).toBe(1)
  })
  it('is 0 for an empty picture', () => {
    expect(transparentShare(new Uint8ClampedArray())).toBe(0)
  })
})

describe('isUsableCutout', () => {
  it('rejects a fill that found nothing or ate the garment', () => {
    expect(isUsableCutout(0)).toBe(false)
    expect(isUsableCutout(CUTOUT_LIMITS.min - 0.01)).toBe(false)
    expect(isUsableCutout(0.95)).toBe(false)
  })
  it('accepts a normal share of background', () => {
    expect(isUsableCutout(0.4)).toBe(true)
    expect(isUsableCutout(CUTOUT_LIMITS.min)).toBe(true)
    expect(isUsableCutout(CUTOUT_LIMITS.max)).toBe(true)
  })
})

describe('opaqueBounds', () => {
  const picture = (w: number, h: number, boxes: [number, number][]) => {
    const data = new Uint8Array(w * h * 4)
    for (const [x, y] of boxes) data[(y * w + x) * 4 + 3] = 255
    return data
  }
  it('finds the box around the opaque pixels', () => {
    expect(opaqueBounds(picture(10, 8, [[2, 1], [6, 5], [4, 3]]), 10, 8)).toEqual({ x: 2, y: 1, w: 5, h: 5 })
  })
  it('says there is nothing when everything is see-through', () => {
    expect(opaqueBounds(picture(4, 4, []), 4, 4)).toBeNull()
  })
})
