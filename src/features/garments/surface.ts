/**
 * Maths on a garment piece in "pattern space".
 *
 * The model's UVs are the sewing pattern in millimetres, so a distance measured
 * here is a distance along the cloth. Each piece is shifted into a shared frame
 * (x across, y down) so neighbouring pieces line up.
 */

export interface MeshData {
  positions: ArrayLike<number> // xyz, metres
  normals: ArrayLike<number> // xyz
  uvs: ArrayLike<number> // uv, millimetres
  indices: ArrayLike<number>
}

export interface Piece {
  /** node name in the model */
  name: string
  data: MeshData
  /** frame position = uv + (dx, dy) */
  dx: number
  dy: number
  /** first index of every triangle that belongs to this piece */
  triangles: number[]
}

export type Vec3 = [number, number, number]

export function allTriangles(data: MeshData): number[] {
  return Array.from({ length: data.indices.length / 3 }, (_, t) => t * 3)
}

export function createPiece(name: string, data: MeshData, dx = 0, dy = 0, triangles = allTriangles(data)): Piece {
  return { name, data, dx, dy, triangles }
}

const frameX = (p: Piece, vertex: number) => p.data.uvs[vertex * 2] + p.dx
const frameY = (p: Piece, vertex: number) => p.data.uvs[vertex * 2 + 1] + p.dy

function corners(p: Piece, start: number): [number, number, number] {
  const { indices } = p.data
  return [indices[start], indices[start + 1], indices[start + 2]]
}

export function pieceVertices(p: Piece): number[] {
  return [...new Set(p.triangles.flatMap(t => corners(p, t)))]
}

export function framePoint(p: Piece, vertex: number): { x: number; y: number } {
  return { x: frameX(p, vertex), y: frameY(p, vertex) }
}

interface Located {
  vertices: [number, number, number]
  weights: [number, number, number]
}

const CELL_MM = 20
const grids = new WeakMap<Piece, Map<string, number[]>>()

/** Triangles sorted into squares, so a lookup only tests the nearby ones (dragging stays smooth). */
function grid(p: Piece): Map<string, number[]> {
  let cells = grids.get(p)
  if (cells) return cells
  cells = new Map()
  for (const start of p.triangles) {
    const t = corners(p, start)
    const xs = t.map(v => Math.floor(frameX(p, v) / CELL_MM))
    const ys = t.map(v => Math.floor(frameY(p, v) / CELL_MM))
    for (let i = Math.min(...xs); i <= Math.max(...xs); i++) {
      for (let j = Math.min(...ys); j <= Math.max(...ys); j++) {
        const cell = cells.get(`${i},${j}`)
        if (cell) cell.push(start)
        else cells.set(`${i},${j}`, [start])
      }
    }
  }
  grids.set(p, cells)
  return cells
}

/** The triangle under a frame position, or null if the position is off the piece. */
export function locate(p: Piece, x: number, y: number): Located | null {
  for (const start of grid(p).get(`${Math.floor(x / CELL_MM)},${Math.floor(y / CELL_MM)}`) ?? []) {
    const [a, b, c] = corners(p, start)
    const ax = frameX(p, a), ay = frameY(p, a)
    const bx = frameX(p, b), by = frameY(p, b)
    const cx = frameX(p, c), cy = frameY(p, c)
    const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if (Math.abs(det) < 1e-9) continue
    const wa = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / det
    const wb = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / det
    const wc = 1 - wa - wb
    if (wa >= -1e-6 && wb >= -1e-6 && wc >= -1e-6) {
      return { vertices: [a, b, c], weights: [wa, wb, wc] }
    }
  }
  return null
}

/** 3D position and outward direction at a frame position (nearest point if off the piece). */
export function surfaceAt(p: Piece, x: number, y: number): { position: Vec3; normal: Vec3 } {
  const hit = locate(p, x, y)
  let vertices: number[]
  let weights: number[]
  if (hit) {
    vertices = hit.vertices
    weights = hit.weights
  } else {
    let best = 0
    let bestDistance = Infinity
    for (const v of pieceVertices(p)) {
      const d = Math.hypot(frameX(p, v) - x, frameY(p, v) - y)
      if (d < bestDistance) { best = v; bestDistance = d }
    }
    vertices = [best]
    weights = [1]
  }
  const mix = (source: ArrayLike<number>) =>
    [0, 1, 2].map(k => vertices.reduce((sum, v, i) => sum + source[v * 3 + k] * weights[i], 0)) as Vec3
  return { position: mix(p.data.positions), normal: mix(p.data.normals) }
}

/** Where the piece's outline crosses a horizontal line, as x positions. */
export function edgeCrossings(p: Piece, y: number): number[] {
  // an edge used by one triangle only is on the outline
  const edges = new Map<string, { a: number; b: number; uses: number }>()
  const key = (v: number) => `${frameX(p, v).toFixed(2)},${frameY(p, v).toFixed(2)}`
  for (const start of p.triangles) {
    const t = corners(p, start)
    for (let i = 0; i < 3; i++) {
      const a = t[i], b = t[(i + 1) % 3]
      const id = [key(a), key(b)].sort().join('|')
      const edge = edges.get(id)
      if (edge) edge.uses++
      else edges.set(id, { a, b, uses: 1 })
    }
  }
  const out: number[] = []
  for (const { a, b, uses } of edges.values()) {
    if (uses !== 1) continue
    const ay = frameY(p, a), by = frameY(p, b)
    if (ay === by || y < Math.min(ay, by) || y > Math.max(ay, by)) continue
    out.push(frameX(p, a) + ((y - ay) / (by - ay)) * (frameX(p, b) - frameX(p, a)))
  }
  return out
}

/** Splits a mesh into its separate pattern pieces, largest first. */
export function islands(data: MeshData): number[][] {
  const { positions, uvs } = data
  const key = (v: number) =>
    [positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]].map(n => n.toFixed(5)).join() +
    `,${uvs[v * 2].toFixed(1)},${uvs[v * 2 + 1].toFixed(1)}`

  const parent = new Map<string, string>()
  const find = (k: string): string => {
    let current = k
    while (parent.has(current) && parent.get(current) !== current) {
      const up = parent.get(current)!
      parent.set(current, parent.get(up) ?? up)
      current = parent.get(current)!
    }
    return current
  }

  const triangles = allTriangles(data)
  const keys = triangles.map(t => [0, 1, 2].map(i => key(data.indices[t + i])))
  for (const [a, b, c] of keys) {
    const root = find(a)
    parent.set(root, root)
    parent.set(find(b), root)
    parent.set(find(c), root)
  }

  const groups = new Map<string, number[]>()
  triangles.forEach((t, i) => {
    const root = find(keys[i][0])
    const group = groups.get(root)
    if (group) group.push(t)
    else groups.set(root, [t])
  })
  return [...groups.values()].sort((a, b) => b.length - a.length)
}
