import { describe, expect, it } from 'vitest'
import { clearEdgeStrips } from './logoCleanup'

// TEST DATA ONLY — made-up pictures.
const W = 400
const H = 300

function blank() { return new Uint8ClampedArray(W * H * 4) }
function fill(data: Uint8ClampedArray, x0: number, y0: number, x1: number, y1: number) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    data.set([90, 90, 90, 255], (y * W + x) * 4)
  }
}
const visible = (data: Uint8ClampedArray, x: number, y: number) => data[(y * W + x) * 4 + 3] > 0

describe('clearEdgeStrips', () => {
  it('removes thin border lines on the left and right but keeps the logo', () => {
    const data = blank()
    fill(data, 100, 80, 300, 220) // the logo
    fill(data, 0, 0, 1, H - 1)    // 2 px line down the left edge
    fill(data, W - 2, 0, W - 1, H - 1)
    expect(clearEdgeStrips(data, W, H)).toBe(2)
    expect(visible(data, 0, 100)).toBe(false)
    expect(visible(data, W - 1, 100)).toBe(false)
    expect(visible(data, 200, 150)).toBe(true)
  })

  it('keeps separate letters, even ones touching the edge, because they are thick', () => {
    const data = blank()
    fill(data, 0, 40, 40, 260)      // a bold letter against the left edge
    fill(data, 120, 40, 160, 260)
    expect(clearEdgeStrips(data, W, H)).toBe(0)
    expect(visible(data, 10, 100)).toBe(true)
  })

  it('keeps a thin line that does not touch the edge (it may be part of the design)', () => {
    const data = blank()
    fill(data, 50, 20, 51, 280)
    expect(clearEdgeStrips(data, W, H)).toBe(0)
  })
})
