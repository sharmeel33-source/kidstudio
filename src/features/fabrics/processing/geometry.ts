/** Perspective straightening: pure maths on points and raw pixels. */

export interface Point { x: number; y: number }

/** Four corners in order: top-left, top-right, bottom-right, bottom-left. */
export type Quad = [Point, Point, Point, Point]

export interface Raster {
  data: Uint8ClampedArray // RGBA
  width: number
  height: number
}

/** 3×3 projective matrix, row by row. */
export type Matrix = number[]

/**
 * The straightened ("plane") view of the fabric. Plane coordinates are pixels of
 * that flat rectangle; they may lie outside it (same surface, e.g. a ruler).
 */
export interface Plane {
  width: number
  height: number
  toPhoto: Matrix
  fromPhoto: Matrix
}

export function applyMatrix(m: Matrix, p: Point): Point {
  const w = m[6] * p.x + m[7] * p.y + m[8]
  return { x: (m[0] * p.x + m[1] * p.y + m[2]) / w, y: (m[3] * p.x + m[4] * p.y + m[5]) / w }
}

/** Matrix that maps each `from` corner onto the matching `to` corner. */
export function homography(from: Quad, to: Quad): Matrix {
  const rows: number[][] = []
  for (let i = 0; i < 4; i++) {
    const { x, y } = from[i]
    const { x: u, y: v } = to[i]
    rows.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u])
    rows.push([0, 0, 0, x, y, 1, -v * x, -v * y, v])
  }
  // Gaussian elimination with partial pivoting
  for (let col = 0; col < 8; col++) {
    let pivot = col
    for (let r = col + 1; r < 8; r++) {
      if (Math.abs(rows[r][col]) > Math.abs(rows[pivot][col])) pivot = r
    }
    if (Math.abs(rows[pivot][col]) < 1e-12) throw new Error('Corners are in a straight line')
    ;[rows[col], rows[pivot]] = [rows[pivot], rows[col]]
    for (let r = 0; r < 8; r++) {
      if (r === col) continue
      const f = rows[r][col] / rows[col][col]
      for (let c = col; c < 9; c++) rows[r][c] -= f * rows[col][c]
    }
  }
  return [...rows.map((row, i) => row[8] / row[i]), 1]
}

/** True when the corners form a convex, non-crossed shape of a usable size. */
export function isUsableQuad(q: Quad): boolean {
  let sign = 0
  for (let i = 0; i < 4; i++) {
    const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4]
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)
    if (Math.abs(cross) < 1e-9) return false
    if (sign && Math.sign(cross) !== sign) return false
    sign = Math.sign(cross)
  }
  return true
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

/**
 * Width ÷ height of the real rectangle seen at these corners, assuming an
 * ordinary camera with its centre in the middle of the photo
 * (Zhang & He, "Whiteboard scanning"). Falls back to the average side lengths
 * when the photo is taken almost straight on.
 */
export function rectangleAspect(q: Quad, photoWidth: number, photoHeight: number): number {
  const [tl, tr, br, bl] = q
  const bySides = (distance(tl, tr) + distance(bl, br)) / (distance(tl, bl) + distance(tr, br))

  const u0 = photoWidth / 2
  const v0 = photoHeight / 2
  type V = [number, number, number]
  const h = (p: Point): V => [p.x - u0, p.y - v0, 1]
  const cross = (a: V, b: V): V =>
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

  const m1 = h(tl), m2 = h(tr), m3 = h(bl), m4 = h(br)
  const k2 = dot(cross(m1, m4), m3) / dot(cross(m2, m4), m3)
  const k3 = dot(cross(m1, m4), m2) / dot(cross(m3, m4), m2)
  const n2: V = [k2 * m2[0] - m1[0], k2 * m2[1] - m1[1], k2 - 1]
  const n3: V = [k3 * m3[0] - m1[0], k3 * m3[1] - m1[1], k3 - 1]
  if (Math.abs(n2[2]) < 0.01 || Math.abs(n3[2]) < 0.01) return bySides

  const focalSquared = -(n2[0] * n3[0] + n2[1] * n3[1]) / (n2[2] * n3[2])
  const diagonal = Math.hypot(photoWidth, photoHeight)
  const focal = Math.sqrt(focalSquared)
  if (!(focal > diagonal * 0.4 && focal < diagonal * 4)) return bySides

  const length = (n: V) => Math.hypot(n[0] / focal, n[1] / focal, n[2])
  return length(n2) / length(n3)
}

/** Build the flat view for these corners (corners in photo pixels). */
export function makePlane(q: Quad, photoWidth: number, photoHeight: number): Plane {
  const [tl, tr, br, bl] = q
  const aspect = rectangleAspect(q, photoWidth, photoHeight)
  // keep roughly the photo's own detail: size from the longest side of each pair
  let width = Math.max(distance(tl, tr), distance(bl, br))
  let height = width / aspect
  const tallest = Math.max(distance(tl, bl), distance(tr, br))
  if (height < tallest) {
    height = tallest
    width = height * aspect
  }
  const rect: Quad = [{ x: 0, y: 0 }, { x: width, y: 0 }, { x: width, y: height }, { x: 0, y: height }]
  return { width, height, toPhoto: homography(rect, q), fromPhoto: homography(q, rect) }
}

/** Resample the plane region (x, y, w, h) into an outW × outH raster. */
export function renderPlane(
  photo: Raster, plane: Plane,
  x: number, y: number, w: number, h: number,
  outW: number, outH: number,
): Raster {
  const out = new Uint8ClampedArray(outW * outH * 4)
  const m = plane.toPhoto
  const { data, width, height } = photo
  for (let j = 0; j < outH; j++) {
    const py = y + ((j + 0.5) / outH) * h
    for (let i = 0; i < outW; i++) {
      const px = x + ((i + 0.5) / outW) * w
      const d = m[6] * px + m[7] * py + m[8]
      const sx = Math.min(width - 1, Math.max(0, (m[0] * px + m[1] * py + m[2]) / d - 0.5))
      const sy = Math.min(height - 1, Math.max(0, (m[3] * px + m[4] * py + m[5]) / d - 0.5))
      const x0 = sx | 0, y0 = sy | 0
      const x1 = Math.min(width - 1, x0 + 1), y1 = Math.min(height - 1, y0 + 1)
      const fx = sx - x0, fy = sy - y0
      const o = (j * outW + i) * 4
      for (let c = 0; c < 3; c++) {
        const top = data[(y0 * width + x0) * 4 + c] * (1 - fx) + data[(y0 * width + x1) * 4 + c] * fx
        const bottom = data[(y1 * width + x0) * 4 + c] * (1 - fx) + data[(y1 * width + x1) * 4 + c] * fx
        out[o + c] = top * (1 - fy) + bottom * fy
      }
      out[o + 3] = 255
    }
  }
  return { data: out, width: outW, height: outH }
}
