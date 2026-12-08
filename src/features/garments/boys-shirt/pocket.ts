/**
 * Draws a chest pocket on the front panel.
 *
 * The pocket is a new layer lying on the cloth. It uses the panel's own pattern
 * coordinates, so stripes and checks line up, and logos keep their true size.
 *
 * Every size here is for the 3D PREVIEW ONLY — not a factory spec. The preview
 * shirt is still adult-sized.
 */
import { surfaceAt, type MeshData, type Piece, type Vec3 } from '../surface'
import type { Side } from './trims'

export interface PocketSpec {
  /** mm of the pattern */
  width: number
  height: number
  /** lower (+) or higher (-) than the example position */
  shift: number
}

export const EXAMPLE_POCKET: PocketSpec = { width: 112, height: 125, shift: 0 }

/** What the sliders allow. All of it stays on the front panel. */
export const POCKET_LIMITS = {
  width: { min: 85, max: 130 },
  height: { min: 95, max: 155 },
  shift: { min: -25, max: 40 },
}

export const POCKET_PRESETS = [
  { label: 'S', width: 96, height: 108 },
  { label: 'M', width: 112, height: 125 },
  { label: 'L', width: 126, height: 142 },
]

const FROM_CENTRE = 105 // pocket centre line from the button line
const BELOW_SHOULDER = 195 // example height of the pocket mouth
const POINT = 13 // how far the lower edge comes to a point
const FLAP = { extraWidth: 4, depth: 38, point: 14, abovePocket: 9 }
const HEM_DEPTH = 18
const POCKET_LIFT = 0.0018 // metres above the shirt
const HEM_LIFT = 0.0026
const FLAP_LIFT = 0.004
const BEVEL = 1.3 // mm over which an edge rounds down
const STITCH = { inset: 2.5, length: 2.4, gap: 0.9, width: 0.5, lift: 0.00035 }
const SHADOW = 1.8

export interface PocketPart {
  data: MeshData
  /** shadows and edge lights: colour and see-through amount per vertex */
  fade?: Float32Array
}

export interface Spot {
  position: Vec3
  normal: Vec3
}

/** A point of an outline: x across from the pocket's centre line, y UP from its top. */
type Point = [number, number]

const unit = (v: Vec3): Vec3 => {
  const length = Math.hypot(...v) || 1
  return [v[0] / length, v[1] / length, v[2] / length]
}
const lerp = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
const distance = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1])

function cross(a: Vec3, b: Vec3, c: Vec3): Vec3 {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
  return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
}

/** Corners of a pocket or flap, anticlockwise from the top left. */
function outline(width: number, depth: number, point: number): Point[] {
  const w = width / 2
  const lower: Point[] = point ? [[0, -(depth + point)]] : []
  return [[-w, 0], [-w, -depth], ...lower, [w, -depth], [w, 0]]
}

/** Moves every edge of an outline inwards (+) or outwards (-) by its own distance. */
function offset(corners: Point[], distances: number[]): Point[] {
  const lines = corners.map((a, i) => {
    const b = corners[(i + 1) % corners.length]
    const length = distance(a, b)
    const along: Point = [(b[0] - a[0]) / length, (b[1] - a[1]) / length]
    const from: Point = [a[0] - along[1] * distances[i], a[1] + along[0] * distances[i]]
    return { from, along }
  })
  return corners.map((_, i) => {
    const p = lines[(i + corners.length - 1) % corners.length]
    const q = lines[i]
    const turn = p.along[0] * q.along[1] - p.along[1] * q.along[0]
    const dx = q.from[0] - p.from[0]
    const dy = q.from[1] - p.from[1]
    const k = Math.abs(turn) > 1e-6
      ? (dx * q.along[1] - dy * q.along[0]) / turn
      : dx * p.along[0] + dy * p.along[1]
    return [p.from[0] + p.along[0] * k, p.from[1] + p.along[1] * k]
  })
}

/** Collects triangles, then hands them over as one mesh. */
class Builder {
  private positions: number[] = []
  private normals: number[] = []
  private uvs: number[] = []
  private fades: number[] = []
  private indices: number[] = []

  vertex(position: Vec3, normal: Vec3, uv: Point, fade?: number[]): number {
    this.positions.push(...position)
    this.normals.push(...normal)
    this.uvs.push(...uv)
    if (fade) this.fades.push(...fade)
    return this.positions.length / 3 - 1
  }

  face(a: number, b: number, c: number, d: number) {
    this.indices.push(a, b, c, a, c, d)
  }

  at(i: number): Vec3 {
    return [this.positions[i * 3], this.positions[i * 3 + 1], this.positions[i * 3 + 2]]
  }

  /** Smooth normals from the faces, so shared edges look rounded. */
  smooth() {
    const sum = new Array<number>(this.positions.length).fill(0)
    for (let t = 0; t < this.indices.length; t += 3) {
      const tri = this.indices.slice(t, t + 3)
      const n = cross(this.at(tri[0]), this.at(tri[1]), this.at(tri[2]))
      for (const v of tri) for (let k = 0; k < 3; k++) sum[v * 3 + k] += n[k]
    }
    for (let i = 0; i < sum.length; i += 3) {
      this.normals.splice(i, 3, ...unit([sum[i], sum[i + 1], sum[i + 2]]))
    }
  }

  part(): PocketPart {
    return {
      data: { positions: this.positions, normals: this.normals, uvs: this.uvs, indices: this.indices },
      ...(this.fades.length > 0 && { fade: new Float32Array(this.fades) }),
    }
  }
}

/** Draws layers over one spot of a front panel. */
function painter(panel: Piece, centreX: number, topY: number) {
  /** the shirt under a point, and that point's place in the pattern */
  const cloth = ([x, y]: Point) => {
    const frameX = centreX + x
    const frameY = topY - y
    const surface = surfaceAt(panel, frameX, frameY)
    return {
      position: surface.position,
      normal: unit(surface.normal),
      uv: [frameX - panel.dx, frameY - panel.dy] as Point,
    }
  }
  const raised = (point: Point, lift: number) => {
    const c = cloth(point)
    const position = c.position.map((v, k) => v + c.normal[k] * lift) as Vec3
    return { ...c, position }
  }

  /** a flat quad facing away from the shirt */
  const quad = (b: Builder, points: Point[], lifts: number[], fades?: number[][]) => {
    const corners = points.map((p, i) => raised(p, lifts[i]))
    const outward = cross(corners[0].position, corners[1].position, corners[2].position)
      .reduce((sum, v, k) => sum + v * corners[0].normal[k], 0) >= 0
    const [a, c, d, e] = corners.map((v, i) => b.vertex(v.position, v.normal, v.uv, fades?.[i]))
    if (outward) b.face(a, c, d, e)
    else b.face(e, d, c, a)
  }

  return {
    cloth: raised,

    /** a layer of the same cloth with rounded, thick edges */
    layer(width: number, depth: number, point: number, lift: number, floor = 0.0001, rows = 18): PocketPart {
      const b = new Builder()
      const half = width / 2
      const steps = (low: number, high: number, count: number) => [
        low,
        ...Array.from({ length: count + 1 }, (_, i) => low + BEVEL + ((high - low - 2 * BEVEL) * i) / count),
        high,
      ]
      const xs = steps(-half, half, 18)
      if (point && !xs.some(x => Math.abs(x) < 0.01)) xs.push(0)
      xs.sort((a, c) => a - c)

      const points: Point[][] = xs.map(x => {
        const bottom = -(depth + (point ? point * (1 - Math.abs(x) / half) : 0))
        return steps(bottom, 0, rows).reverse().map(y => [x, y] as Point)
      })
      const last = points[0].length - 1
      const grid = points.map((column, i) => column.map((p, j) => {
        const edge = i === 0 || i === xs.length - 1 || j === 0 || j === last
        const v = raised(p, floor + (lift - floor) * (edge ? 0.55 : 1))
        return b.vertex(v.position, v.normal, v.uv)
      }))

      // one winding for the whole piece, chosen so it faces away from the shirt
      const first = cross(b.at(grid[1][1]), b.at(grid[1][2]), b.at(grid[2][2]))
      const outward = first.reduce((sum, v, k) => sum + v * cloth(points[1][1]).normal[k], 0) >= 0
      const face = (a: number, c: number, d: number, e: number) => {
        if (outward) b.face(a, c, d, e)
        else b.face(e, d, c, a)
      }

      for (let i = 0; i < grid.length - 1; i++) {
        for (let j = 0; j < last; j++) face(grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j])
      }

      // close the edge down so it has thickness
      type Ref = [number, number]
      const ring: Ref[] = [
        ...grid.map((_, i): Ref => [i, 0]),
        ...grid[0].slice(1).map((_, j): Ref => [grid.length - 1, j + 1]),
        ...grid.map((_, i): Ref => [grid.length - 1 - i, last]).slice(1),
        ...grid[0].map((_, j): Ref => [0, last - j]).slice(1, -1),
      ]
      const below = ring.map(([i, j]) => {
        const v = raised(points[i][j], floor)
        return b.vertex(v.position, v.normal, v.uv)
      })
      ring.forEach(([i, j], k) => {
        const next = (k + 1) % ring.length
        const [ni, nj] = ring[next]
        face(grid[ni][nj], grid[i][j], below[k], below[next])
      })
      b.smooth()
      return b.part()
    },

    /** small separate stitches along some paths */
    stitches(paths: Point[][], lift: number): PocketPart {
      const b = new Builder()
      for (const path of paths) {
        for (let s = 0; s < path.length - 1; s++) {
          const from = path[s]
          const length = distance(from, path[s + 1])
          const along: Point = [(path[s + 1][0] - from[0]) / length, (path[s + 1][1] - from[1]) / length]
          const side: Point = [(-along[1] * STITCH.width) / 2, (along[0] * STITCH.width) / 2]
          const count = Math.max(1, Math.round(length / (STITCH.length + STITCH.gap)))
          for (let i = 0; i < count; i++) {
            const at = (d: number, sign: number): Point =>
              [from[0] + along[0] * d + side[0] * sign, from[1] + along[1] * d + side[1] * sign]
            const start = (length * i) / count + STITCH.gap / 2
            const end = (length * (i + 1)) / count - STITCH.gap / 2
            const height = lift + STITCH.lift
            quad(b, [at(start, 1), at(start, -1), at(end, -1), at(end, 1)], [height, height, height, height])
          }
        }
      }
      return b.part()
    },

    /** a soft dark fringe around an edge */
    shadow(corners: Point[], reach: number[], strength: number[], lift: number): PocketPart {
      const b = new Builder()
      const rings: [Point[], number][] = [
        [offset(corners, corners.map(() => 0.6)), 1],
        [offset(corners, reach.map(r => -r * 0.5)), 0.45],
        [offset(corners, reach.map(r => -r * 1.2)), 0],
      ]
      corners.forEach((corner, edge) => {
        const next = (edge + 1) % corners.length
        const pieces = Math.max(1, Math.floor(distance(corner, corners[next]) / 6))
        for (let i = 0; i < pieces; i++) {
          for (let r = 0; r < rings.length - 1; r++) {
            const [inner, a] = rings[r]
            const [outer, c] = rings[r + 1]
            const along = (ring: Point[], k: number) => lerp(ring[edge], ring[next], k / pieces)
            const fade = (value: number) => [0, 0, 0, Math.min(0.85, value * strength[edge] * SHADOW)]
            quad(
              b,
              [along(inner, i), along(outer, i), along(outer, i + 1), along(inner, i + 1)],
              [lift, lift, lift, lift],
              [fade(a), fade(c), fade(c), fade(a)].map(([, , , alpha]) => [1, 1, 1, alpha]),
            )
          }
        }
      })
      return b.part()
    },

    /** a fine rim along the rounded edge, faded in on dark fabrics */
    edgeLight(corners: Point[], strength: number[], lift: number, floor = 0.0001): PocketPart {
      const b = new Builder()
      const inner = offset(corners, corners.map(() => BEVEL))
      const low = floor + (lift - floor) * 0.55 + 0.00015
      const high = lift + 0.00015
      corners.forEach((corner, edge) => {
        if (!strength[edge]) return
        const next = (edge + 1) % corners.length
        const pieces = Math.max(1, Math.floor(distance(corner, corners[next]) / 6))
        for (let i = 0; i < pieces; i++) {
          const [from, to] = [i / pieces, (i + 1) / pieces]
          quad(
            b,
            [
              lerp(corners[edge], corners[next], from), lerp(inner[edge], inner[next], from),
              lerp(inner[edge], inner[next], to), lerp(corners[edge], corners[next], to),
            ],
            [low, high, high, low],
            [1, 0.25, 0.25, 1].map(alpha => [1, 1, 1, alpha * strength[edge]]),
          )
        }
      })
      return b.part()
    },
  }
}

export interface DrawnPocket {
  /** named like the model's parts, e.g. `stitching_flap_left` */
  parts: Record<string, PocketPart>
  /** where the flap button goes */
  button: Spot
}

export function drawPocket(
  panel: Piece,
  highPointY: number,
  side: Side,
  spec: PocketSpec,
  style: 'plain' | 'flap',
): DrawnPocket {
  const centreX = (side === 'left' ? 1 : -1) * FROM_CENTRE
  const topY = highPointY + BELOW_SHOULDER + spec.shift
  const main = painter(panel, centreX, topY)
  const parts: Record<string, PocketPart> = {}
  const add = (name: string, part: PocketPart) => { parts[`${name}_${side}`] = part }

  // pocket: stitched down both sides and the bottom
  const edge = outline(spec.width, spec.height, POINT)
  add('pocket', main.layer(spec.width, spec.height, POINT, POCKET_LIFT))
  add('stitching_pocket', main.stitches([offset(edge, [...edge.slice(1).map(() => STITCH.inset), 0])], POCKET_LIFT))
  add('shadow_pocket', main.shadow(edge, [2.6, 3.8, 3.8, 2.6, 1.2], [0.34, 0.45, 0.45, 0.3, 0.15], 0.00018))
  add('edge_pocket', main.edgeLight(edge, [1, 1, 1, 1, 0], POCKET_LIFT))

  // the flap is also drawn for a plain pocket's button position
  const flapTop = painter(panel, centreX, topY - FLAP.abovePocket)
  const button = flapTop.cloth([0, -(FLAP.depth - 2)], FLAP_LIFT)

  if (style === 'plain') {
    // a folded hem band across the mouth, with its own stitching
    const hem = outline(spec.width, HEM_DEPTH, 0)
    const low = -HEM_DEPTH + STITCH.inset
    const reach = spec.width / 2 - STITCH.inset
    add('hem', main.layer(spec.width, HEM_DEPTH, 0, HEM_LIFT, POCKET_LIFT, 3))
    add('stitching_hem', main.stitches([
      [[-reach, low], [reach, low]],
      // the side seams carry on up through the hem
      [[-reach, 0], [-reach, -HEM_DEPTH]],
      [[reach, 0], [reach, -HEM_DEPTH]],
    ], HEM_LIFT))
    add('shadow_hem', main.shadow(hem, [0.4, 2.8, 0.4, 0.4], [0, 0.42, 0, 0], POCKET_LIFT + 0.00012))
    add('edge_hem', main.edgeLight(hem, [1, 1, 1, 0], HEM_LIFT, POCKET_LIFT))
  } else {
    // stitched all round, with a shadow falling on the pocket
    const width = spec.width + FLAP.extraWidth
    const flap = outline(width, FLAP.depth, FLAP.point)
    const inner = offset(flap, flap.map(() => STITCH.inset))
    add('flap', flapTop.layer(width, FLAP.depth, FLAP.point, FLAP_LIFT))
    add('stitching_flap', flapTop.stitches([[...inner, inner[0]]], FLAP_LIFT))
    add('shadow_flap', flapTop.shadow(flap, [2.4, 5, 5, 2.4, 1.4], [0.3, 0.55, 0.55, 0.28, 0.18], POCKET_LIFT + 0.00025))
    add('edge_flap', flapTop.edgeLight(flap, [1, 1, 1, 1, 0.4], FLAP_LIFT))
  }

  return { parts, button: { position: button.position, normal: button.normal } }
}
