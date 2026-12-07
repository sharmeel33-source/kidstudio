/**
 * "Clean pattern": reads the bands and colours of a check or stripe from the
 * straightened photo, then draws a perfect tile from those numbers.
 */
import { renderPlane, type Plane, type Raster } from './geometry.ts'
import { flattenLighting } from './lighting.ts'
import type { Pattern } from './pattern.ts'

export type Rgb = [number, number, number]

export interface Structure {
  /** band widths as shares of one repeat (each list adds up to 1) */
  xBands: number[]
  yBands: number[]
  /** colour number of the crossing of x band i and y band j: cells[j][i] */
  cells: number[][]
  palette: Rgb[]
  /** 0…1: how much of the photo's pattern these straight bands explain */
  score: number
  /** true when it really is a grid of stripes / checks (or one solid colour) */
  regular: boolean
}

const REGULAR_SCORE = 0.8
const SAME_COLOUR = 22   // colours closer than this are one swatch
const MIN_EDGE = 7       // weaker changes are texture, not a band edge
const MAX_BANDS = 24

const colourDistance = (a: ArrayLike<number>, i: number, b: ArrayLike<number>, j: number) =>
  Math.sqrt(((a[i] - b[j]) ** 2) * 0.9 + ((a[i + 1] - b[j + 1]) ** 2) * 1.5 + ((a[i + 2] - b[j + 2]) ** 2) * 0.6)

const median = (values: number[]) => {
  values.sort((a, b) => a - b)
  return values[values.length >> 1] ?? 0
}

const wrap = (i: number, n: number) => ((i % n) + n) % n

// ── 1. one clean "average repeat" ───────────────────────────────────────────

/**
 * Cuts the picture into repeat-sized pieces, slides each to line up (cloth is
 * never perfectly straight) and takes the middle value of every spot, which
 * throws away wrinkles, specks and shadows.
 */
function averageRepeat(img: Raster, periodW: number, periodH: number, w: number, h: number): Float32Array {
  const cols = Math.max(1, Math.floor(img.width / periodW))
  const rows = Math.max(1, Math.floor(img.height / periodH))
  const cells: Float32Array[] = []
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      const cell = new Float32Array(w * h * 3)
      for (let v = 0; v < h; v++) {
        const y = Math.min(img.height - 1, Math.floor(cy * periodH + ((v + 0.5) / h) * periodH))
        for (let u = 0; u < w; u++) {
          const x = Math.min(img.width - 1, Math.floor(cx * periodW + ((u + 0.5) / w) * periodW))
          const o = (y * img.width + x) * 4
          cell.set([img.data[o], img.data[o + 1], img.data[o + 2]], (v * w + u) * 3)
        }
      }
      cells.push(cell)
    }
  }

  // brightness and edge strength along one direction, used to line pieces up
  const signature = (cell: Float32Array, across: boolean) => {
    const n = across ? w : h
    const other = across ? h : w
    const at = (i: number, k: number) => (across ? (k * w + i) : (i * w + k)) * 3
    const mean = new Float32Array(n)
    const edge = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < other; k++) {
        const o = at(i, k)
        mean[i] += (cell[o] + cell[o + 1] + cell[o + 2]) / (3 * other)
        edge[i] += colourDistance(cell, at(wrap(i + 1, n), k), cell, at(wrap(i - 1, n), k)) / other
      }
    }
    const centre = (s: Float32Array) => {
      const m = s.reduce((a, b) => a + b, 0) / s.length
      return s.map(x => x - m)
    }
    return [centre(mean), centre(edge)]
  }

  const bestShift = (piece: Float32Array[], reference: Float32Array[], n: number) => {
    const reach = Math.floor(n * 0.35)
    let best = 0
    let bestScore = -Infinity
    for (let s = -reach; s <= reach; s++) {
      let score = -Math.abs(s) * 0.001 // prefer not moving when nothing differs
      for (let k = 0; k < 2; k++) {
        for (let i = 0; i < n; i++) score += piece[k][wrap(i + s, n)] * reference[k][i]
      }
      if (score > bestScore) { bestScore = score; best = s }
    }
    return best
  }

  const signatures = cells.map(c => [signature(c, true), signature(c, false)])
  let average = cells[Math.floor(rows / 2) * cols + Math.floor(cols / 2)]
  const stack: number[] = new Array(cells.length)

  for (let round = 0; round < 2; round++) {
    const reference = [signature(average, true), signature(average, false)]
    const shifts = signatures.map(s => [bestShift(s[0], reference[0], w), bestShift(s[1], reference[1], h)])
    const next = new Float32Array(w * h * 3)
    for (let v = 0; v < h; v++) {
      for (let u = 0; u < w; u++) {
        for (let c = 0; c < 3; c++) {
          for (let k = 0; k < cells.length; k++) {
            const [dx, dy] = shifts[k]
            stack[k] = cells[k][(wrap(v + dy, h) * w + wrap(u + dx, w)) * 3 + c]
          }
          next[(v * w + u) * 3 + c] = median(stack.slice())
        }
      }
    }
    average = next
  }
  return average
}

// ── 2. where the bands start and end ────────────────────────────────────────

/** Edge positions (in pixels of the average repeat) along one direction. */
function boundaries(repeat: Float32Array, w: number, h: number, across: boolean): number[] {
  const n = across ? w : h
  const other = across ? h : w
  const at = (i: number, k: number) => (across ? (k * w + i) : (i * w + k)) * 3
  const edge = new Float32Array(n) // change between pixel i and i+1
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < other; k++) {
      edge[i] += colourDistance(repeat, at(i, k), repeat, at(wrap(i + 1, n), k)) / other
    }
  }
  // a blurred edge spreads over a few pixels: gather it back up
  const wide = edge.map((_, i) => edge[wrap(i - 1, n)] + edge[i] + edge[wrap(i + 1, n)])
  const sorted = Array.from(wide).sort((a, b) => a - b)
  const quiet = sorted[Math.floor(n * 0.2)]
  const limit = Math.max(MIN_EDGE, quiet * 2.2, sorted[n - 1] * 0.3)

  const gap = Math.max(2, Math.round(n * 0.03))
  const found: { at: number; strength: number }[] = []
  const order = Array.from(wide.keys()).sort((a, b) => wide[b] - wide[a])
  for (const i of order) {
    if (wide[i] < limit) break
    if (found.some(f => Math.min(Math.abs(f.at - i), n - Math.abs(f.at - i)) <= gap)) continue
    found.push({ at: i, strength: wide[i] })
  }
  const positions = found.map(({ at: i }) => {
    const a = wide[wrap(i - 1, n)], b = wide[i], c = wide[wrap(i + 1, n)]
    const bend = a - 2 * b + c
    return wrap(i + 1 + (bend ? (a - c) / (2 * bend) : 0), n)
  }).sort((a, b) => a - b)
  return positions.length < 2 ? [] : positions
}

interface Bands {
  widths: number[]     // shares of the repeat
  starts: number[]     // pixels
  /** band number of each pixel, -1 on a soft edge */
  of: Int16Array
}

function bands(edges: number[], n: number): Bands {
  const starts = edges.length ? edges : [0]
  const lengths = starts.map((s, i) => (i + 1 < starts.length ? starts[i + 1] - s : n - s + starts[0]))
  const of = new Int16Array(n).fill(-1)
  const soft = edges.length ? Math.max(1, n * 0.03) : 0
  for (let p = 0; p < n; p++) {
    const into = lengths.findIndex((len, i) => wrap(p + 0.5 - starts[i], n) < len)
    const offset = wrap(p + 0.5 - starts[into], n)
    const margin = Math.min(soft, lengths[into] * 0.25)
    if (offset >= margin && offset <= lengths[into] - margin) of[p] = into
  }
  return { widths: lengths.map(l => l / n), starts, of }
}

// ── 3. colours ──────────────────────────────────────────────────────────────

function buildPalette(colours: Rgb[], weights: number[]) {
  const groups: { sum: Rgb; weight: number; members: number[] }[] = []
  const order = colours.map((_, i) => i).sort((a, b) => weights[b] - weights[a])
  for (const i of order) {
    const c = colours[i]
    const near = groups.find(g => colourDistance(c, 0, g.sum.map(s => s / g.weight), 0) < SAME_COLOUR)
    const target = near ?? { sum: [0, 0, 0] as Rgb, weight: 0, members: [] }
    if (!near) groups.push(target)
    for (let k = 0; k < 3; k++) target.sum[k] += c[k] * weights[i]
    target.weight += weights[i]
    target.members.push(i)
  }
  // lightest first, which reads naturally as swatches
  groups.sort((a, b) =>
    (b.sum[0] + b.sum[1] + b.sum[2]) / b.weight - (a.sum[0] + a.sum[1] + a.sum[2]) / a.weight)
  const index = new Array<number>(colours.length)
  groups.forEach((g, n) => g.members.forEach(i => { index[i] = n }))
  return { palette: groups.map(g => g.sum.map(s => Math.round(s / g.weight)) as Rgb), index }
}

/**
 * In woven stripes and checks every crossing colour is a mix of one warp colour
 * and one weft colour (colour = column part + row part). Dots, florals and
 * pictures are not. Returns 0…1: how much of the colour variation fits.
 */
function wovenFit(colours: Rgb[], widthsX: number[], widthsY: number[]): number {
  const cols = widthsX.length
  let error = 0, spread = 0
  for (let c = 0; c < 3; c++) {
    const value = (i: number, j: number) => colours[j * cols + i][c]
    let mean = 0
    widthsY.forEach((h, j) => widthsX.forEach((w, i) => { mean += value(i, j) * w * h }))
    const row = widthsY.map((_, j) => widthsX.reduce((sum, w, i) => sum + value(i, j) * w, 0))
    const col = widthsX.map((_, i) => widthsY.reduce((sum, h, j) => sum + value(i, j) * h, 0))
    widthsY.forEach((h, j) => widthsX.forEach((w, i) => {
      error += (value(i, j) - row[j] - col[i] + mean) ** 2 * w * h
      spread += (value(i, j) - mean) ** 2 * w * h
    }))
  }
  return spread > 0 ? 1 - error / spread : 1
}

/** One colour for plain cloth: the middle value of the flattened picture. */
function solid(img: Raster): Structure {
  const channels: number[][] = [[], [], []]
  for (let i = 0; i < img.data.length; i += 4 * 7) {
    for (let c = 0; c < 3; c++) channels[c].push(img.data[i + c])
  }
  return {
    xBands: [1], yBands: [1], cells: [[0]],
    palette: [channels.map(median) as Rgb], score: 1, regular: true,
  }
}

export function analyseStructure(photo: Raster, plane: Plane, pattern: Pattern): Structure {
  // work at a size where one repeat is a comfortable number of pixels
  const target = (periodPx: number) => Math.max(32, Math.min(128, Math.round(periodPx)))
  const w = target(pattern.periodX * plane.width)
  const h = target(pattern.periodY * plane.height)
  let width = pattern.plain ? 400 : Math.round(w / pattern.periodX)
  let height = pattern.plain ? Math.round((400 * plane.height) / plane.width) : Math.round(h / pattern.periodY)
  const shrink = Math.min(1, 1400 / Math.max(width, height))
  width = Math.round(width * shrink)
  height = Math.round(height * shrink)

  const img = renderPlane(photo, plane, 0, 0, plane.width, plane.height, width, height)
  const periodW = pattern.periodX * width
  const periodH = pattern.periodY * height
  flattenLighting(img, pattern.plain ? width / 4 : periodW, pattern.plain ? height / 4 : periodH)
  if (pattern.plain) return solid(img)

  const repeat = averageRepeat(img, periodW, periodH, w, h)
  const x = bands(boundaries(repeat, w, h, true), w)
  const y = bands(boundaries(repeat, w, h, false), h)

  const samples: number[][][][] = y.widths.map(() => x.widths.map(() => [[], [], []]))
  for (let v = 0; v < h; v++) {
    for (let u = 0; u < w; u++) {
      const i = x.of[u], j = y.of[v]
      if (i < 0 || j < 0) continue
      for (let c = 0; c < 3; c++) samples[j][i][c].push(repeat[(v * w + u) * 3 + c])
    }
  }
  const colours: Rgb[] = []
  const weights: number[] = []
  samples.forEach((row, j) => row.forEach((cell, i) => {
    colours.push(cell.map(median) as Rgb)
    weights.push(x.widths[i] * y.widths[j])
  }))

  // how well do flat rectangles of those colours match the real pattern?
  const mean = [0, 0, 0]
  for (let p = 0; p < w * h; p++) for (let c = 0; c < 3; c++) mean[c] += repeat[p * 3 + c] / (w * h)
  let error = 0, spread = 0
  for (let v = 0; v < h; v++) {
    for (let u = 0; u < w; u++) {
      const i = x.of[u], j = y.of[v]
      if (i < 0 || j < 0) continue
      for (let c = 0; c < 3; c++) {
        const value = repeat[(v * w + u) * 3 + c]
        error += (value - colours[j * x.widths.length + i][c]) ** 2
        spread += (value - mean[c]) ** 2
      }
    }
  }
  const flat = spread > 0 ? Math.max(0, 1 - error / spread) : 0
  const woven = wovenFit(colours, x.widths, y.widths)
  const score = Math.min(flat, woven)
  const { palette, index } = buildPalette(colours, weights)

  return {
    xBands: x.widths,
    yBands: y.widths,
    cells: y.widths.map((_, j) => x.widths.map((_, i) => index[j * x.widths.length + i])),
    palette,
    score,
    regular: score >= REGULAR_SCORE && palette.length > 1
      && x.widths.length <= MAX_BANDS && y.widths.length <= MAX_BANDS,
  }
}

// ── 4. drawing the tile ─────────────────────────────────────────────────────

/** Repeats drawn in one clean tile (more pixels each when bands are fine). */
export function cleanRepeats(structure: Structure, aspect: number) {
  const finest = Math.min(...structure.xBands, ...structure.yBands)
  const x = finest < 0.06 ? 2 : 4
  return { x, y: Math.max(1, Math.min(12, Math.round(x / aspect))) }
}

/** For each pixel, how much of it falls in each band (smooth, exact edges). */
function coverage(widths: number[], pixels: number, repeats: number): Float32Array[] {
  const span = pixels / repeats
  return Array.from({ length: pixels }, (_, p) => {
    const share = new Float32Array(widths.length)
    for (let r = Math.floor(p / span) - 1; r <= Math.floor((p + 1) / span); r++) {
      let start = r * span
      widths.forEach((width, i) => {
        const end = start + width * span
        share[i] += Math.max(0, Math.min(end, p + 1) - Math.max(start, p))
        start = end
      })
    }
    return share
  })
}

function random(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 2 ** 32 - 0.5
  }
}

/**
 * The tile: exact bands, plus a faint weave so it does not look printed on.
 * Everything wraps around, so there are no seams.
 */
export function renderClean(
  structure: Structure, palette: Rgb[], aspect: number, maxSide = 1024,
): Raster {
  const repeats = cleanRepeats(structure, aspect)
  const ratio = (repeats.y * aspect) / repeats.x
  const width = Math.round(ratio > 1 ? maxSide / ratio : maxSide)
  const height = Math.round(ratio > 1 ? maxSide : maxSide * ratio)

  const across = coverage(structure.xBands, width, repeats.x)
  const down = coverage(structure.yBands, height, repeats.y)

  // threads about 4px wide, a whole number of them so the weave wraps
  const threadsX = Math.max(2, Math.round(width / 8) * 2)
  const threadsY = Math.max(2, Math.round(height / 8) * 2)
  const rand = random(7)
  const warp = Array.from({ length: threadsX }, rand)
  const weft = Array.from({ length: threadsY }, rand)

  const data = new Uint8ClampedArray(width * height * 4)
  const rows = structure.yBands.length
  const cols = structure.xBands.length
  for (let y = 0; y < height; y++) {
    const ty = (y / height) * threadsY
    const row = down[y]
    for (let x = 0; x < width; x++) {
      const tx = (x / width) * threadsX
      let r = 0, g = 0, b = 0, total = 0
      for (let j = 0; j < rows; j++) {
        if (!row[j]) continue
        for (let i = 0; i < cols; i++) {
          const share = row[j] * across[x][i]
          if (!share) continue
          const c = palette[structure.cells[j][i]]
          r += c[0] * share; g += c[1] * share; b += c[2] * share
          total += share
        }
      }
      const warpOnTop = ((tx | 0) + (ty | 0)) % 2 === 0
      const rounded = Math.sin(Math.PI * ((warpOnTop ? tx : ty) % 1)) // threads are round
      const grain = warpOnTop ? warp[tx | 0] : weft[ty | 0]
      const light = (1 + (rounded - 0.64) * 0.07 + grain * 0.05) / total
      const o = (y * width + x) * 4
      data[o] = r * light
      data[o + 1] = g * light
      data[o + 2] = b * light
      data[o + 3] = 255
    }
  }
  return { data, width, height }
}

export const toHex = (c: Rgb) => `#${c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`

export const fromHex = (hex: string): Rgb =>
  [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as Rgb

/** Detected colours, replaced by the user's picks where given. */
export function applyColours(structure: Structure, picks: (string | null)[] | null): Rgb[] {
  return structure.palette.map((c, i) => (picks?.[i] ? fromHex(picks[i]!) : c))
}
