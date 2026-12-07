/**
 * Pure image analysis for the production-method previews: solid colours, edge
 * distances, stitch directions and the "too fine to embroider" check.
 */

export type Rgb = [number, number, number]

/** Pixels below this are not part of the design. */
const SOLID_ALPHA = 128
/** Colours closer than this are treated as the same thread or ink. */
const SAME_COLOUR = 40

const distance2 = (a: Rgb, b: Rgb) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2

function nearest(colour: Rgb, palette: Rgb[]): number {
  let best = 0
  for (let i = 1; i < palette.length; i++) {
    if (distance2(colour, palette[i]) < distance2(colour, palette[best])) best = i
  }
  return best
}

/** Reduces a picture to at most `count` solid colours. Label -1 = see-through. */
export function reduceColours(rgba: Uint8ClampedArray, count: number): { labels: Int8Array; palette: Rgb[] } {
  const pixels = rgba.length / 4
  const labels = new Int8Array(pixels).fill(-1)

  // group similar pixels first, so the work does not depend on picture size
  const bins = new Map<number, { sum: Rgb; n: number }>()
  let total = 0
  for (let i = 0; i < pixels; i++) {
    if (rgba[i * 4 + 3] < SOLID_ALPHA) continue
    const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2]
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)
    let bin = bins.get(key)
    if (!bin) bins.set(key, bin = { sum: [0, 0, 0], n: 0 })
    bin.sum[0] += r
    bin.sum[1] += g
    bin.sum[2] += b
    bin.n++
    total++
  }
  if (total === 0) return { labels, palette: [] }

  const points = [...bins.values()]
    .map(({ sum, n }) => ({ colour: sum.map(s => s / n) as Rgb, n }))
    .sort((a, b) => b.n - a.n)

  let palette: Rgb[] = [points[0].colour]
  while (palette.length < count) {
    let best: Rgb | null = null
    let score = 0
    for (const p of points) {
      const d = distance2(p.colour, palette[nearest(p.colour, palette)])
      // tiny groups are mostly blurred edges, not real colours
      if (d < SAME_COLOUR ** 2 || p.n < total * 0.003) continue
      if (d * Math.sqrt(p.n) > score) { score = d * Math.sqrt(p.n); best = p.colour }
    }
    if (!best) break
    palette.push(best)
  }

  let weights: number[] = []
  for (let round = 0; round < 8; round++) {
    const sums = palette.map(() => [0, 0, 0, 0])
    for (const p of points) {
      const s = sums[nearest(p.colour, palette)]
      for (let k = 0; k < 3; k++) s[k] += p.colour[k] * p.n
      s[3] += p.n
    }
    weights = sums.map(s => s[3])
    palette = palette.map((c, i) => (sums[i][3] ? sums[i].slice(0, 3).map(v => v / sums[i][3]) as Rgb : c))
  }
  palette = palette
    .filter((_, i) => weights[i] >= total * 0.005)
    .map(c => c.map(Math.round) as Rgb)

  for (let i = 0; i < pixels; i++) {
    if (rgba[i * 4 + 3] >= SOLID_ALPHA) {
      labels[i] = nearest([rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]], palette)
    }
  }
  return { labels, palette }
}

const FAR = 1e12

/** One row of the exact distance transform (Felzenszwalb & Huttenlocher). */
function transform1d(f: Float64Array, n: number, out: Float64Array, v: Int32Array, z: Float64Array) {
  let k = 0
  v[0] = 0
  z[0] = -Infinity
  z[1] = Infinity
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k])
    while (s <= z[k]) {
      k--
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k])
    }
    v[++k] = q
    z[k] = s
    z[k + 1] = Infinity
  }
  k = 0
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++
    out[q] = (q - v[k]) ** 2 + f[v[k]]
  }
}

/** Distance in pixels from every pixel to the nearest target pixel. */
export function distanceTo(isTarget: (i: number) => boolean, width: number, height: number): Float32Array {
  const grid = new Float64Array(width * height)
  for (let i = 0; i < grid.length; i++) grid[i] = isTarget(i) ? 0 : FAR

  const size = Math.max(width, height)
  const f = new Float64Array(size)
  const out = new Float64Array(size)
  const v = new Int32Array(size)
  const z = new Float64Array(size + 1)
  const pass = (start: number, step: number, n: number) => {
    for (let i = 0; i < n; i++) f[i] = grid[start + i * step]
    transform1d(f, n, out, v, z)
    for (let i = 0; i < n; i++) grid[start + i * step] = out[i]
  }
  for (let x = 0; x < width; x++) pass(x, width, height)
  for (let y = 0; y < height; y++) pass(y * width, 1, width)

  const result = new Float32Array(grid.length)
  for (let i = 0; i < grid.length; i++) result[i] = Math.sqrt(grid[i])
  return result
}

/** Positive inside the shape, negative outside, in pixels from its outline. */
export function signedDistance(inside: Uint8Array, width: number, height: number): Float32Array {
  const toOutside = distanceTo(i => !inside[i], width, height)
  const toInside = distanceTo(i => !!inside[i], width, height)
  const result = new Float32Array(inside.length)
  for (let i = 0; i < inside.length; i++) result[i] = inside[i] ? toOutside[i] - 0.5 : 0.5 - toInside[i]
  return result
}

/** The four pixels beside pixel i, or -1 at the picture's edge. */
function neighbour(i: number, side: number, width: number, length: number): number {
  if (side === 0) return i % width > 0 ? i - 1 : -1
  if (side === 1) return i % width < width - 1 ? i + 1 : -1
  if (side === 2) return i - width // already negative on the top row
  return i + width < length ? i + width : -1
}

/** Connected groups of pixels sharing a value (4 neighbours). */
function regions(values: ArrayLike<number>, width: number, wanted: (v: number) => boolean): number[][] {
  const seen = new Uint8Array(values.length)
  const out: number[][] = []
  for (let start = 0; start < values.length; start++) {
    if (seen[start] || !wanted(values[start])) continue
    seen[start] = 1
    const group = [start]
    for (let head = 0; head < group.length; head++) {
      for (let side = 0; side < 4; side++) {
        const n = neighbour(group[head], side, width, values.length)
        if (n >= 0 && !seen[n] && values[n] === values[start]) {
          seen[n] = 1
          group.push(n)
        }
      }
    }
    out.push(group)
  }
  return out
}

/** The design's outline with its holes filled in (for a patch that follows the logo). */
export function silhouette(labels: Int8Array, width: number, height: number): Uint8Array {
  const out = new Uint8Array(labels.length).fill(1)
  const empty = Uint8Array.from(labels, l => (l < 0 ? 1 : 0))
  for (const group of regions(empty, width, v => v === 1)) {
    const open = group.some(i => {
      const x = i % width
      const y = (i - x) / width
      return x === 0 || y === 0 || x === width - 1 || y === height - 1
    })
    if (open) for (const i of group) out[i] = 0
  }
  return out
}

/**
 * Satin stitches run across the short way of a shape. Returns, per pixel, the
 * stitch direction as a fraction of half a turn (0–1).
 */
export function stitchAngles(labels: Int8Array, width: number): Float32Array {
  const angles = new Float32Array(labels.length).fill(0.25)
  for (const group of regions(labels, width, v => v >= 0)) {
    let mx = 0, my = 0
    for (const i of group) { mx += i % width; my += Math.floor(i / width) }
    mx /= group.length
    my /= group.length
    let xx = 0, yy = 0, xy = 0
    for (const i of group) {
      const dx = (i % width) - mx
      const dy = Math.floor(i / width) - my
      xx += dx * dx
      yy += dy * dy
      xy += dx * dy
    }
    // round shapes have no long side, so give each colour its own slant
    const stretched = Math.hypot(xx - yy, 2 * xy) > 0.2 * (xx + yy)
    const turn = stretched
      ? 0.5 * Math.atan2(2 * xy, xx - yy) + Math.PI / 2
      : Math.PI / 4 + labels[group[0]] * 0.7
    const value = (((turn / Math.PI) % 1) + 1) % 1
    for (const i of group) angles[i] = value
  }
  return angles
}

/** For every see-through pixel, the closest solid pixel (so edges never fade to black). */
export function nearestSolid(labels: Int8Array, width: number): Int32Array {
  const source = new Int32Array(labels.length).fill(-1)
  const queue: number[] = []
  labels.forEach((l, i) => { if (l >= 0) { source[i] = i; queue.push(i) } })
  for (let head = 0; head < queue.length; head++) {
    for (let side = 0; side < 4; side++) {
      const n = neighbour(queue[head], side, width, labels.length)
      if (n >= 0 && source[n] < 0) {
        source[n] = source[queue[head]]
        queue.push(n)
      }
    }
  }
  return source
}

/** Replaces one-pixel slivers (blurred edges) with the colour around them. */
function tidy(labels: Int8Array, width: number): Int8Array {
  const height = labels.length / width
  const out = labels.slice()
  const counts = new Map<number, number>()
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      counts.clear()
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const l = labels[(y + dy) * width + x + dx]
          counts.set(l, (counts.get(l) ?? 0) + 1)
        }
      }
      for (const [label, n] of counts) if (n >= 6) out[y * width + x] = label
    }
  }
  return out
}

/** The thinnest line or gap we expect embroidery to hold. A rule of thumb, not a factory limit. */
export const MIN_STITCH_MM = 1
const MIN_RUN_MM = 3

/** The part of a picture holding one value, with some room around it. */
function crop(values: Int8Array, width: number, value: number, room: number) {
  const height = values.length / width
  let left = width, top = height, right = 0, bottom = 0
  for (let i = 0; i < values.length; i++) {
    if (values[i] !== value) continue
    const x = i % width
    const y = (i - x) / width
    if (x < left) left = x
    if (x > right) right = x
    if (y < top) top = y
    if (y > bottom) bottom = y
  }
  left = Math.max(0, left - room)
  top = Math.max(0, top - room)
  const w = Math.min(width, right + room + 1) - left
  const h = Math.min(height, bottom + room + 1) - top
  const mask = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) mask[y * w + x] = values[(y + top) * width + x + left] === value ? 1 : 0
  }
  return { mask, width: w, height: h }
}

/** Does the design have lines or gaps thinner than `minMm` at this size? */
export function hasFineDetail(labels: Int8Array, width: number, mmPerPixel: number, minMm = MIN_STITCH_MM): boolean {
  const radius = minMm / 2 / mmPerPixel
  const clean = tidy(labels, width)

  for (const value of new Set(clean)) {
    const part = crop(clean, width, value, Math.ceil(radius) + 2)
    const { mask } = part
    const toEdge = distanceTo(i => !mask[i], part.width, part.height)
    // what is left after shaving `radius` off every side, then growing it back
    const toCore = distanceTo(i => !!mask[i] && toEdge[i] > radius, part.width, part.height)
    const lost = new Uint8Array(mask.length)
    for (let i = 0; i < mask.length; i++) lost[i] = mask[i] && toCore[i] > radius + 0.5 ? 1 : 0

    const thin = regions(lost, part.width, v => v === 1).some(group => {
      let left = Infinity, right = 0, top = Infinity, bottom = 0
      for (const i of group) {
        const x = i % part.width
        const y = (i - x) / part.width
        left = Math.min(left, x)
        right = Math.max(right, x)
        top = Math.min(top, y)
        bottom = Math.max(bottom, y)
      }
      // pointed corners also lose a little; only a run of MIN_RUN_MM or more counts
      return Math.max(right - left, bottom - top) * mmPerPixel >= MIN_RUN_MM
    })
    if (thin) return true
  }
  return false
}
