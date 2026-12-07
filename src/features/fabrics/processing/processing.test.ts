import { describe, expect, it } from 'vitest'
import {
  applyMatrix, homography, makePlane, rectangleAspect, type Point, type Quad, type Raster,
} from './geometry.ts'
import { detectPattern, suggestCrop } from './pattern.ts'
import { resolveRepeatCm, tileSizeCm } from './scale.ts'
import { buildTile } from './tile.ts'

// ── a computer-made photo of cloth lying flat, seen by a tilted camera ───────
const PHOTO_W = 900
const PHOTO_H = 1200
const CLOTH_W = 20 // cm, the rectangle the user marks
const CLOTH_H = 26

function camera(p: Point): Point {
  const [rx, ry] = [0.5, -0.3] // tilt in radians
  let x = p.x - CLOTH_W / 2, y = p.y - CLOTH_H / 2, z = 0
  ;[y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)]
  ;[x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)]
  const focal = 1300, away = 38
  return { x: PHOTO_W / 2 + (focal * x) / (z + away), y: PHOTO_H / 2 + (focal * y) / (z + away) }
}

const CORNERS: Quad = [
  camera({ x: 0, y: 0 }), camera({ x: CLOTH_W, y: 0 }),
  camera({ x: CLOTH_W, y: CLOTH_H }), camera({ x: 0, y: CLOTH_H }),
]

function photograph(colour: (xCm: number, yCm: number) => number[], shadow = 0): Raster {
  const cloth: Quad = [
    { x: 0, y: 0 }, { x: CLOTH_W, y: 0 }, { x: CLOTH_W, y: CLOTH_H }, { x: 0, y: CLOTH_H },
  ]
  const toCloth = homography(CORNERS, cloth)
  const data = new Uint8ClampedArray(PHOTO_W * PHOTO_H * 4)
  for (let y = 0; y < PHOTO_H; y++) {
    for (let x = 0; x < PHOTO_W; x++) {
      const p = applyMatrix(toCloth, { x: x + 0.5, y: y + 0.5 })
      const light = 1 - shadow * (x / PHOTO_W)
      const rgb = colour(p.x, p.y)
      data.set([rgb[0] * light, rgb[1] * light, rgb[2] * light, 255], (y * PHOTO_W + x) * 4)
    }
  }
  return { data, width: PHOTO_W, height: PHOTO_H }
}

/** Gingham with a full repeat (two squares) of `repeat` cm. */
const gingham = (repeat: number) => (x: number, y: number) => {
  const band = (v: number) => ((v / (repeat / 2)) % 2 + 2) % 2 < 1
  const dark = Number(band(x)) + Number(band(y))
  return [[235, 232, 215], [150, 180, 130], [70, 125, 70]][dark]
}

describe('straightening', () => {
  it('maps corners exactly', () => {
    const plane = makePlane(CORNERS, PHOTO_W, PHOTO_H)
    const corner = applyMatrix(plane.fromPhoto, CORNERS[2])
    expect(corner.x).toBeCloseTo(plane.width, 3)
    expect(corner.y).toBeCloseTo(plane.height, 3)
  })

  it('recovers the true shape of a rectangle seen at an angle', () => {
    expect(rectangleAspect(CORNERS, PHOTO_W, PHOTO_H)).toBeCloseTo(CLOTH_W / CLOTH_H, 2)
  })
})

describe('repeat detection', () => {
  const photo = photograph(gingham(2), 0.35)
  const plane = makePlane(CORNERS, PHOTO_W, PHOTO_H)
  const pattern = detectPattern(photo, plane)

  it('finds the gingham repeat across and down, despite a shadow', () => {
    expect(pattern.plain).toBe(false)
    expect(1 / pattern.periodX).toBeCloseTo(CLOTH_W / 2, 0) // 10 repeats across
    expect(1 / pattern.periodY).toBeCloseTo(CLOTH_H / 2, 0) // 13 down
  })

  it('suggests whole repeats inside the picture', () => {
    expect(pattern.x0 + pattern.nx * pattern.periodX).toBeLessThanOrEqual(1)
    expect(pattern.y0 + pattern.ny * pattern.periodY).toBeLessThanOrEqual(1)
  })

  it('measures the repeat from two ruler taps anywhere on the same surface', () => {
    const toPhoto = (p: Point) => {
      const q = camera(p)
      return { x: q.x / PHOTO_W, y: q.y / PHOTO_H }
    }
    const size = resolveRepeatCm(
      { method: 'ruler', ruler: { a: toPhoto({ x: 3, y: 20 }), b: toPhoto({ x: 13, y: 20 }), cm: 10 } },
      pattern, plane, PHOTO_W, PHOTO_H,
    )!
    expect(size.width).toBeCloseTo(2, 1)
    expect(size.height).toBe(size.width) // square check stays square
  })

  it('treats solid cloth as plain', () => {
    const solid = photograph((x, y) => {
      const noise = Math.sin(x * 91.7 + y * 47.3) * 3
      return [90 + noise, 120 + noise, 160 + noise]
    }, 0.3)
    expect(detectPattern(solid, plane).plain).toBe(true)
  })

  it('handles stripes that repeat one way only', () => {
    const stripes = photograph(x => (Math.floor(x / 1.5) % 2 ? [40, 60, 120] : [230, 230, 230]))
    const found = detectPattern(stripes, plane)
    expect(found.plain).toBe(false)
    expect(1 / found.periodX).toBeCloseTo(CLOTH_W / 3, 0)
  })
})

describe('seamless tile', () => {
  const photo = photograph(gingham(2), 0.35)
  const plane = makePlane(CORNERS, PHOTO_W, PHOTO_H)
  const pattern = detectPattern(photo, plane)
  const tile = buildTile(photo, plane, pattern, 1, { evenLight: true })
  const grey = (x: number, y: number) => tile.data[(y * tile.width + x) * 4 + 1]

  it('keeps square repeats square', () => {
    expect(tile.width / pattern.nx).toBeCloseTo(tile.height / pattern.ny, 0)
  })

  it('joins up with itself left-to-right and top-to-bottom', () => {
    let jumpX = 0, jumpY = 0
    for (let y = 0; y < tile.height; y++) jumpX += Math.abs(grey(0, y) - grey(tile.width - 1, y))
    for (let x = 0; x < tile.width; x++) jumpY += Math.abs(grey(x, 0) - grey(x, tile.height - 1))
    expect(jumpX / tile.height).toBeLessThan(14)
    expect(jumpY / tile.width).toBeLessThan(14)
  })

  it('evens out the shadow', () => {
    const column = (from: number) => {
      const w = Math.round(tile.width / pattern.nx)
      let sum = 0
      for (let y = 0; y < tile.height; y++) for (let x = from; x < from + w; x++) sum += grey(x, y)
      return sum / (w * tile.height)
    }
    const last = Math.floor((tile.width / pattern.nx) * (pattern.nx - 1))
    expect(Math.abs(column(0) - column(last))).toBeLessThan(5)
  })
})

describe('real-world scale', () => {
  const base = {
    is_plain: false, crop_width_cm: null, crop_height_cm: null,
    repeats_x: null, repeat_width_cm: null, repeat_height_cm: null,
  }
  const plane = makePlane(CORNERS, PHOTO_W, PHOTO_H)
  const pattern = suggestCrop(0.1, 0.1 * (plane.width / plane.height))

  it('never invents centimetres when the size is skipped', () => {
    expect(resolveRepeatCm({ method: 'skip' }, pattern, plane, PHOTO_W, PHOTO_H)).toBeNull()
  })

  it('uses a typed size for both sides of a square repeat', () => {
    const size = resolveRepeatCm(
      { method: 'typed', widthCm: 1.5, heightCm: null }, pattern, plane, PHOTO_W, PHOTO_H,
    )
    expect(size).toEqual({ width: 1.5, height: 1.5 })
  })

  it('draws the whole crop at its real size', () => {
    expect(tileSizeCm({ ...base, crop_width_cm: 12, crop_height_cm: 16 }))
      .toEqual({ widthCm: 12, heightCm: 16, isExample: false })
  })

  it('marks the 1 cm per repeat stand-in as an example', () => {
    expect(tileSizeCm({ ...base, repeats_x: 7 }))
      .toEqual({ widthCm: 7, heightCm: null, isExample: true })
  })
})
