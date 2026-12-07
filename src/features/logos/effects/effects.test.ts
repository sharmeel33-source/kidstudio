import { describe, expect, it } from 'vitest'
import { distanceTo, hasFineDetail, reduceColours, silhouette, stitchAngles } from './analyse'
import { DEFAULT_PATCH, patchBox } from './patch'

const SIZE = 100

/** A square test picture: `paint` returns a colour, or null for see-through. */
function picture(paint: (x: number, y: number) => [number, number, number] | null) {
  const data = new Uint8ClampedArray(SIZE * SIZE * 4)
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const colour = paint(x, y)
      if (colour) data.set([...colour, 255], (y * SIZE + x) * 4)
    }
  }
  return data
}

const RED: [number, number, number] = [200, 20, 20]
const BLUE: [number, number, number] = [20, 20, 200]
const inRect = (x: number, y: number, left: number, top: number, w: number, h: number) =>
  x >= left && x < left + w && y >= top && y < top + h

describe('colour reduction', () => {
  it('turns a gradient into the asked number of solid colours', () => {
    const { palette } = reduceColours(picture(x => [x * 2.5, 0, 255 - x * 2.5]), 4)
    expect(palette).toHaveLength(4)
  })

  it('does not invent extra colours for a two-colour logo', () => {
    const data = picture((x, y) => (!inRect(x, y, 10, 10, 80, 80) ? null : x < 50 ? RED : BLUE))
    const { palette, labels } = reduceColours(data, 6)
    expect(palette).toHaveLength(2)
    expect(labels[0]).toBe(-1)
    expect(labels[50 * SIZE + 20]).not.toBe(labels[50 * SIZE + 80])
  })
})

describe('shapes', () => {
  it('measures distance in pixels', () => {
    const field = distanceTo(i => i === 0, 10, 10)
    expect(field[3]).toBeCloseTo(3)
    expect(field[4 * 10 + 3]).toBeCloseTo(5)
  })

  it('fills holes for a patch that follows the logo', () => {
    const ring = picture((x, y) => (inRect(x, y, 20, 20, 60, 60) && !inRect(x, y, 40, 40, 20, 20) ? RED : null))
    const filled = silhouette(reduceColours(ring, 4).labels, SIZE, SIZE)
    expect(filled[50 * SIZE + 50]).toBe(1)
    expect(filled[0]).toBe(0)
  })

  it('runs stitches across the short side of a bar', () => {
    const bar = reduceColours(picture((x, y) => (inRect(x, y, 10, 45, 80, 10) ? RED : null)), 4)
    // a flat bar is stitched up and down: half of a half-turn
    expect(stitchAngles(bar.labels, SIZE)[50 * SIZE + 50]).toBeCloseTo(0.5)
  })
})

describe('fine detail for embroidery', () => {
  const labelsOf = (paint: Parameters<typeof picture>[0]) => reduceColours(picture(paint), 4).labels
  const line = (thickness: number) => labelsOf((x, y) => (inRect(x, y, 10, 50, 80, thickness) ? RED : null))

  it('warns about a hairline but not a thick one (1 pixel = 0.2 mm)', () => {
    expect(hasFineDetail(line(3), SIZE, 0.2)).toBe(true) // 0.6 mm
    expect(hasFineDetail(line(12), SIZE, 0.2)).toBe(false) // 2.4 mm
  })

  it('stops warning when the same logo is made bigger', () => {
    expect(hasFineDetail(line(3), SIZE, 0.6)).toBe(false) // now 1.8 mm
  })

  it('warns about a narrow gap between two shapes', () => {
    const gap = labelsOf((x, y) => (inRect(x, y, 10, 20, 38, 60) || inRect(x, y, 51, 20, 38, 60) ? RED : null))
    expect(hasFineDetail(gap, SIZE, 0.2)).toBe(true)
  })

  it('does not mistake corners or round edges for fine detail', () => {
    expect(hasFineDetail(labelsOf((x, y) => (inRect(x, y, 20, 20, 60, 60) ? RED : null)), SIZE, 0.2)).toBe(false)
    expect(hasFineDetail(labelsOf((x, y) => (Math.hypot(x - 50, y - 50) < 30 ? RED : null)), SIZE, 0.2)).toBe(false)
  })
})

describe('patch size', () => {
  const logo = { x_mm: 0, y_mm: 0, width_mm: 80, height_mm: 40, rotation_deg: 0 }

  it('adds the border space on every side', () => {
    expect(patchBox(logo, DEFAULT_PATCH, 0.5)).toMatchObject({ width_mm: 90, height_mm: 50 })
  })

  it('makes a circle wide enough for the farthest point of the artwork', () => {
    const circle = patchBox(logo, { ...DEFAULT_PATCH, shape: 'circle' }, 0.55)
    expect(circle).toMatchObject({ width_mm: 98, height_mm: 98, round: true })
  })
})
