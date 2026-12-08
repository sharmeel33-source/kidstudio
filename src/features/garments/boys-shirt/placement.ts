/**
 * Where logos can go on the boys' shirt.
 *
 * Every area has its own frame in millimetres of cloth:
 *   x = across from the centre line (positive = to the right as you look at it)
 *   y = down the pattern
 * Reference points are read from the model itself, never typed in by hand.
 */
import {
  createPiece, framePoint, islands, pieceVertices, surfaceAt, type MeshData, type Piece,
} from '../surface'
import type { SleeveOption } from './config'
import { drawPocket, EXAMPLE_POCKET, type PocketPart, type Spot } from './pocket'
import { pocketSides, type Side, type Trims } from './trims'

export const AREAS = ['front', 'back', 'sleeve_left', 'sleeve_right'] as const
export type Area = (typeof AREAS)[number]

export const AREA_LABELS: Record<Area, string> = {
  front: 'Front',
  back: 'Back',
  sleeve_left: 'Left sleeve',
  sleeve_right: 'Right sleeve',
}

/** Left and right are the wearer's. */
export const POSITIONS = [
  'left_chest', 'right_chest', 'centre_chest', 'back_yoke', 'left_sleeve', 'right_sleeve', 'custom',
] as const
export type Position = (typeof POSITIONS)[number]

export const POSITION_LABELS: Record<Position, string> = {
  left_chest: 'Left chest',
  right_chest: 'Right chest',
  centre_chest: 'Centre chest',
  back_yoke: 'Back yoke',
  left_sleeve: 'Left sleeve',
  right_sleeve: 'Right sleeve',
  custom: 'Custom',
}

/** Part names whose cloth can carry a logo. */
export function logoParts(sleeve: SleeveOption): Record<Area, string[]> {
  return {
    front: ['body_front_left', 'body_front_right'],
    back: ['body_yoke', 'body_back'],
    sleeve_left: [`sleeve_${sleeve}_left`],
    sleeve_right: [`sleeve_${sleeve}_right`],
  }
}

export interface AreaFrame {
  area: Area
  pieces: Piece[]
  /** y of the high point of the shoulder (sleeves: top of the shoulder seam) */
  highPointY: (x: number) => number
  /** y of the neck seam on the centre line; null on sleeves */
  neckCentreY: number | null
  /** sleeves: which x direction points to the front of the arm */
  frontSign: 1 | -1
  /** front only: pockets lying on top of the cloth */
  pockets?: PocketLayers[]
}

export interface PocketLayers {
  side: Side
  pocket: Piece
  /** folded band of a plain pocket */
  hem: Piece | null
  flap: Piece | null
  /** everything to draw for this pocket, stitching and shading included */
  parts: Record<string, PocketPart>
  /** where the flap button goes, and where the model has it */
  button: { from: Spot; to: Spot }
}

/** Every piece of cloth a logo can be drawn on in an area, pockets included. */
export const surfaces = (frame: AreaFrame): Piece[] => [
  ...frame.pieces,
  ...(frame.pockets ?? []).flatMap(p => [p.pocket, p.hem, p.flap].filter((piece): piece is Piece => !!piece)),
]

export type ShirtFrames = Record<Area, AreaFrame>

const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]

/** The highest point of a piece in the pattern. */
function topPoint(piece: Piece) {
  return pieceVertices(piece)
    .map(v => framePoint(piece, v))
    .reduce((best, p) => (p.y < best.y ? p : best))
}

/** y values of a piece's points close to its centre line. */
function nearCentre(piece: Piece, within = 10): number[] {
  return pieceVertices(piece)
    .map(v => framePoint(piece, v))
    .filter(p => Math.abs(p.x) < within)
    .map(p => p.y)
}

/** u of the button line on a front panel, found from the buttons' 3D positions. */
function buttonLine(panel: MeshData, buttons: MeshData): number {
  const heights: { y: number; sum: number[]; count: number }[] = []
  for (let i = 0; i < buttons.positions.length / 3; i++) {
    const point = [0, 1, 2].map(k => buttons.positions[i * 3 + k])
    let group = heights.find(g => Math.abs(g.y - point[1]) < 0.02)
    if (!group) heights.push(group = { y: point[1], sum: [0, 0, 0], count: 0 })
    group.sum = group.sum.map((s, k) => s + point[k])
    group.count++
  }

  return median(heights.map(({ sum, count }) => {
    const centre = sum.map(s => s / count)
    let u = 0
    let best = Infinity
    for (let v = 0; v < panel.positions.length / 3; v++) {
      const d = Math.hypot(...centre.map((c, k) => c - panel.positions[v * 3 + k]))
      if (d < best) { best = d; u = panel.uvs[v * 2] }
    }
    return u
  }))
}

function sleeveFrame(area: Area, name: string, data: MeshData): AreaFrame {
  const main = islands(data)[0]
  const cap = topPoint(createPiece(name, data, 0, 0, main))
  const piece = createPiece(name, data, -cap.x, 0, main)
  const toward = (x: number) => surfaceAt(piece, x, cap.y + 120).position[2]
  return {
    area,
    pieces: [piece],
    highPointY: () => cap.y,
    neckCentreY: null,
    frontSign: toward(40) > toward(-40) ? 1 : -1,
  }
}

export function buildShirtFrames(
  meshes: Record<string, MeshData>,
  sleeve: SleeveOption,
): ShirtFrames {
  const parts = logoParts(sleeve)
  const need = (name: string) => {
    const mesh = meshes[name]
    if (!mesh) throw new Error(`The 3D model has no part called ${name}.`)
    return mesh
  }

  // front: both panels share the pattern height; x counts from the button line
  const [leftName, rightName] = parts.front
  const buttons = need('buttons_front')
  const left = createPiece(leftName, need(leftName), -buttonLine(need(leftName), buttons))
  const right = createPiece(rightName, need(rightName), -buttonLine(need(rightName), buttons))
  const leftHigh = topPoint(left).y
  const rightHigh = topPoint(right).y
  const front: AreaFrame = {
    area: 'front',
    pieces: [left, right],
    highPointY: x => (x >= 0 ? leftHigh : rightHigh),
    neckCentreY: Math.min(...nearCentre(left), ...nearCentre(right)),
    frontSign: 1,
  }

  // back: the panel below the yoke is shifted so it starts where the yoke ends
  const [yokeName, backName] = parts.back
  const yoke = createPiece(yokeName, need(yokeName))
  const flatBack = createPiece(backName, need(backName))
  const seam = Math.max(...nearCentre(yoke)) - Math.min(...nearCentre(flatBack))
  const backPanel = createPiece(backName, need(backName), 0, seam)
  const yokeHigh = topPoint(yoke).y
  const back: AreaFrame = {
    area: 'back',
    pieces: [yoke, backPanel],
    highPointY: () => yokeHigh,
    neckCentreY: Math.min(...nearCentre(yoke)),
    frontSign: 1,
  }

  const [sleeveLeft] = parts.sleeve_left
  const [sleeveRight] = parts.sleeve_right
  return {
    front,
    back,
    sleeve_left: sleeveFrame('sleeve_left', sleeveLeft, need(sleeveLeft)),
    sleeve_right: sleeveFrame('sleeve_right', sleeveRight, need(sleeveRight)),
  }
}

/** Adds the chosen pockets. They share the pattern of the front panel under them. */
export function withPockets(
  frames: ShirtFrames,
  { pockets: count, pocketStyle, pocketSize }: Trims,
): ShirtFrames {
  const pockets = pocketSides(count).map((side): PocketLayers => {
    const panel = frames.front.pieces[side === 'left' ? 0 : 1]
    const high = frames.front.highPointY(side === 'left' ? 1 : -1)
    const { parts, button } = drawPocket(panel, high, side, pocketSize, pocketStyle)
    const piece = (name: string) => {
      const part = parts[`${name}_${side}`]
      return part ? createPiece(`${name}_${side}`, part.data, panel.dx, panel.dy) : null
    }
    return {
      side,
      pocket: piece('pocket')!,
      hem: piece('hem'),
      flap: piece('flap'),
      parts,
      // the model's flap buttons sit where the example pocket would put them
      button: { from: drawPocket(panel, high, side, EXAMPLE_POCKET, 'flap').button, to: button },
    }
  })
  return pockets.length ? { ...frames, front: { ...frames.front, pockets } } : frames
}

function extent(piece: Piece) {
  const points = pieceVertices(piece).map(v => framePoint(piece, v))
  const xs = points.map(p => p.x)
  const ys = points.map(p => p.y)
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) }
}

const chestSide = (position: Position): Side | null =>
  position === 'left_chest' ? 'left' : position === 'right_chest' ? 'right' : null

export const pocketAt = (position: Position, frames: ShirtFrames): PocketLayers | null =>
  frames.front.pockets?.find(p => p.side === chestSide(position)) ?? null

export interface StartingPlace {
  area: Area
  x: number
  y: number
  /** longest side of the logo */
  sizeMm: number
}

/** The middle of the open part of a pocket, below its flap or hem. */
function onPocket(layers: PocketLayers): StartingPlace {
  const pocket = extent(layers.pocket)
  const cover = layers.flap ?? layers.hem
  const top = cover ? extent(cover).bottom : pocket.top
  const bottom = pocket.bottom - 10 // the lower edge comes to a gentle point
  return {
    area: 'front',
    x: (pocket.left + pocket.right) / 2,
    y: (top + bottom) / 2,
    sizeMm: Math.floor(Math.min(70, pocket.right - pocket.left - 30, bottom - top - 8)),
  }
}

/** Just above a chest pocket, or null if that side has none. */
export function abovePocket(position: Position, frames: ShirtFrames): StartingPlace | null {
  const layers = pocketAt(position, frames)
  if (!layers) return null
  const pocket = extent(layers.pocket)
  const top = layers.flap ? extent(layers.flap).top : pocket.top
  const sizeMm = 55
  return { area: 'front', x: (pocket.left + pocket.right) / 2, y: top - 8 - sizeMm / 2, sizeMm }
}

/**
 * Starting positions for the preview, so a logo appears somewhere sensible.
 * They are NOT the business's placement standards and are never saved as such.
 */
export function startingPlace(position: Exclude<Position, 'custom'>, frames: ShirtFrames): StartingPlace {
  const { front, back } = frames
  const pocket = pocketAt(position, frames)
  if (pocket) return onPocket(pocket)
  switch (position) {
    case 'left_chest':
      return { area: 'front', x: 100, y: front.highPointY(1) + 200, sizeMm: 80 }
    case 'right_chest':
      return { area: 'front', x: -100, y: front.highPointY(-1) + 200, sizeMm: 80 }
    case 'centre_chest':
      return { area: 'front', x: 0, y: front.highPointY(1) + 220, sizeMm: 140 }
    case 'back_yoke': {
      const bottom = Math.max(...nearCentre(back.pieces[0]))
      return { area: 'back', x: 0, y: (back.neckCentreY! + bottom) / 2, sizeMm: 70 }
    }
    case 'left_sleeve':
      return { area: 'sleeve_left', x: 0, y: frames.sleeve_left.highPointY(0) + 120, sizeMm: 70 }
    case 'right_sleeve':
      return { area: 'sleeve_right', x: 0, y: frames.sleeve_right.highPointY(0) + 120, sizeMm: 70 }
  }
}
