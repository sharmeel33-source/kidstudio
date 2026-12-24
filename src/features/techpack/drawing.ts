/**
 * A schematic front flat of the boys' shirt for the tech pack (Phase 7).
 * Pure geometry. IT IS NOT TO SCALE and says so on the page: it only shows the
 * garment's parts and WHERE each measurement is taken, keyed by letter to the
 * measurement table. No proportion here is a measurement.
 */
import type { CollarOption, SleeveOption } from '@/features/garments/boys-shirt/config'
import type { PocketCount, PocketStyle } from '@/features/garments/boys-shirt/trims'
import { SLEEVE_POINT_IDS } from '@/features/garments/boys-shirt/measurements'

export const VIEW = { width: 230, height: 240 }

export interface DrawingInput {
  sleeve: SleeveOption
  collar: CollarOption
  pockets: PocketCount
  pocketStyle: PocketStyle
  /** pointId → letter used in the table; only these are drawn */
  refs: Record<string, string>
}

/** The measurements that have a place on the drawing, in table order. */
export function drawingPointIds(sleeve: SleeveOption, pockets: PocketCount): string[] {
  return [
    'chest', 'body_length', 'shoulder', SLEEVE_POINT_IDS[sleeve], 'collar',
    ...(sleeve === 'full' ? ['cuff'] : []),
    'hem_width',
    ...(pockets ? ['pocket_width', 'pocket_height'] : []),
  ]
}

/** Letters A, B, C… for the points that appear, in drawing order. */
export function assignRefs(present: string[], sleeve: SleeveOption, pockets: PocketCount): Record<string, string> {
  const wanted = drawingPointIds(sleeve, pockets).filter(id => present.includes(id))
  return Object.fromEntries(wanted.map((id, i) => [id, String.fromCharCode(65 + i)]))
}

type Pt = [number, number]
export interface Shape { kind: 'path' | 'line'; d?: string; from?: Pt; to?: Pt; dashed?: boolean; fill?: boolean }
export interface Callout { pointId: string; ref: string; from: Pt; to: Pt; badge: Pt }

const SLEEVE_END: Record<SleeveOption, number> = { full: 190, threequarter: 150, half: 98 }

const mirror = ([x, y]: Pt): Pt => [VIEW.width - x, y]
const pathOf = (points: Pt[]) => `M${points.map(([x, y]) => `${x},${y}`).join(' L')} Z`

/** The garment's outline and details. Left of the picture is the wearer's right. */
export function shapes(input: DrawingInput): Shape[] {
  const out: Shape[] = []
  const cx = VIEW.width / 2
  const end = SLEEVE_END[input.sleeve]
  const body: Pt[] = [[cx - 30, 18], [cx + 30, 18], [cx + 58, 32], [cx + 52, 70], [cx + 56, 215], [cx - 56, 215], [cx - 52, 70], [cx - 58, 32]]
  out.push({ kind: 'path', d: pathOf(body) })

  const right: Pt[] = [[cx + 58, 32], [cx + 92, 58], [cx + 98, end], [cx + 76, end + 2], [cx + 54, 84]]
  out.push({ kind: 'path', d: pathOf(right) }, { kind: 'path', d: pathOf(right.map(mirror)) })

  if (input.collar === 'regular') {
    const left: Pt[] = [[cx - 30, 18], [cx - 4, 24], [cx - 14, 48], [cx - 28, 32]]
    out.push({ kind: 'path', d: pathOf(left) }, { kind: 'path', d: pathOf(left.map(mirror)) })
  } else {
    out.push({ kind: 'path', d: pathOf([[cx - 30, 18], [cx - 27, 10], [cx + 27, 10], [cx + 30, 18]]) })
  }
  // the front opening (placket); buttons are not drawn because their number is to be confirmed
  out.push({ kind: 'line', from: [cx, 26], to: [cx, 215], dashed: true })

  // wearer's left chest is on the right of the picture
  const sides: number[] = input.pockets === 2 ? [-1, 1] : input.pockets === 1 ? [1] : []
  for (const side of sides) {
    const x = cx + side * 30 - 14
    out.push({ kind: 'path', d: pathOf([[x, 74], [x + 28, 74], [x + 28, 102], [x, 102]]) })
    if (input.pocketStyle === 'flap') out.push({ kind: 'path', d: pathOf([[x, 74], [x + 28, 74], [x + 14, 84]]) })
  }
  return out
}

/** Where each measurement is taken. Only the points in `refs` get a callout. */
export function callouts(input: DrawingInput): Callout[] {
  const cx = VIEW.width / 2
  const end = SLEEVE_END[input.sleeve]
  const sleeveId = SLEEVE_POINT_IDS[input.sleeve]
  const pocketX = cx + 30 - 14
  const spec: Record<string, { from: Pt; to: Pt; badge: Pt }> = {
    chest: { from: [cx - 52, 78], to: [cx + 52, 78], badge: [cx - 52, 78] },
    body_length: { from: [cx - 44, 32], to: [cx - 44, 215], badge: [cx - 44, 124] },
    shoulder: { from: [cx - 58, 36], to: [cx + 58, 36], badge: [cx - 58, 36] },
    [sleeveId]: { from: [cx + 58, 32], to: [cx + 98, end], badge: [cx + 106, end - 10] },
    collar: { from: [cx - 30, 6], to: [cx + 30, 6], badge: [cx + 30, 6] },
    cuff: { from: [cx + 76, end + 2], to: [cx + 98, end], badge: [cx + 88, end + 14] },
    hem_width: { from: [cx - 56, 226], to: [cx + 56, 226], badge: [cx + 56, 226] },
    pocket_width: { from: [pocketX, 108], to: [pocketX + 28, 108], badge: [pocketX + 14, 118] },
    pocket_height: { from: [pocketX - 6, 74], to: [pocketX - 6, 102], badge: [pocketX - 6, 88] },
  }
  return Object.entries(input.refs).flatMap(([pointId, ref]) =>
    spec[pointId] ? [{ pointId, ref, ...spec[pointId] }] : [])
}
