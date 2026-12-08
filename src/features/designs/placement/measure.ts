/** Size, distances and warnings for a placed logo. All values are along the cloth. */
import { edgeCrossings, locate } from '@/features/garments/surface'
import type { AreaFrame } from '@/features/garments/boys-shirt/placement'

export const DOWN_REFERENCES = ['high_point_shoulder', 'neck_seam'] as const
export const ACROSS_REFERENCES = ['centre_line', 'side_edge'] as const
export type DownReference = (typeof DOWN_REFERENCES)[number]
export type AcrossReference = (typeof ACROSS_REFERENCES)[number]

export interface References {
  down: DownReference
  across: AcrossReference
}

export const DEFAULT_REFERENCES: References = { down: 'high_point_shoulder', across: 'centre_line' }

export const DOWN_LABELS: Record<DownReference, string> = {
  high_point_shoulder: 'High point of shoulder',
  neck_seam: 'Neck seam at centre',
}

export const ACROSS_LABELS: Record<AcrossReference, string> = {
  centre_line: 'Centre front / centre back',
  side_edge: 'Side seam / armhole edge',
}

export interface Box {
  x_mm: number
  y_mm: number
  width_mm: number
  height_mm: number
  rotation_deg: number
  /** a circle as wide as width_mm */
  round?: boolean
}

/** Half the width and height of the upright box around a rotated logo. */
export function halfExtent({ width_mm, height_mm, rotation_deg, round }: Box) {
  if (round) return { x: width_mm / 2, y: width_mm / 2 }
  const r = (rotation_deg * Math.PI) / 180
  const cos = Math.abs(Math.cos(r))
  const sin = Math.abs(Math.sin(r))
  return {
    x: (width_mm * cos + height_mm * sin) / 2,
    y: (width_mm * sin + height_mm * cos) / 2,
  }
}

/** Is a frame position on the logo? `slop` enlarges the target for fingers. */
export function insideBox(box: Box, x: number, y: number, slop = 0): boolean {
  const r = (box.rotation_deg * Math.PI) / 180
  const dx = x - box.x_mm
  const dy = y - box.y_mm
  const lx = dx * Math.cos(r) + dy * Math.sin(r)
  const ly = -dx * Math.sin(r) + dy * Math.cos(r)
  return Math.abs(lx) <= box.width_mm / 2 + slop && Math.abs(ly) <= box.height_mm / 2 + slop
}

/**
 * Row-major 3×3 matrix taking a piece's pattern UV (mm) to the logo picture (0–1),
 * so the artwork is drawn flat on the cloth at its real size.
 */
export function logoUvMatrix(box: Box, dx: number, dy: number): number[] {
  const r = (box.rotation_deg * Math.PI) / 180
  const cos = Math.cos(r)
  const sin = Math.sin(r)
  const ox = dx - box.x_mm
  const oy = dy - box.y_mm
  const w = box.width_mm
  const h = box.height_mm
  return [
    cos / w, sin / w, (cos * ox + sin * oy) / w + 0.5,
    -sin / h, cos / h, (-sin * ox + cos * oy) / h + 0.5,
    0, 0, 1,
  ]
}

export interface Offsets {
  /** to the TOP edge of the logo; negative = above the reference */
  downCm: number
  downFrom: string
  /** to the CENTRE of the logo; null if the reference does not exist there */
  acrossCm: number | null
  acrossFrom: string
  /** which way from the reference, in the wearer's words */
  acrossSide: string
}

const toCm = (mm: number) => Math.round(mm) / 10

export function offsets(frame: AreaFrame, box: Box, refs: References): Offsets {
  const top = box.y_mm - halfExtent(box).y
  const sleeve = frame.area === 'sleeve_left' || frame.area === 'sleeve_right'
  const x = box.x_mm

  if (sleeve) {
    // shoulder and centre front are on other pieces, so sleeves use their own seam
    return {
      downCm: toCm(top - frame.highPointY(x)),
      downFrom: 'Shoulder seam',
      acrossCm: toCm(Math.abs(x)),
      acrossFrom: 'Sleeve centre line',
      acrossSide: Math.abs(x) < 0.5 ? 'centred' : x * frame.frontSign > 0 ? 'towards front' : 'towards back',
    }
  }

  const useNeck = refs.down === 'neck_seam' && frame.neckCentreY !== null
  const downY = useNeck ? frame.neckCentreY! : frame.highPointY(x)
  // seen from the front, the wearer's left is on your right; from behind it is not
  const wearer = (x >= 0) === (frame.area === 'front') ? "wearer's left" : "wearer's right"
  const centreName = frame.area === 'front' ? 'Centre front' : 'Centre back'

  let acrossCm: number | null = toCm(Math.abs(x))
  let acrossFrom = centreName
  if (refs.across === 'side_edge') {
    const crossings = frame.pieces.flatMap(p => edgeCrossings(p, box.y_mm))
    const edge = crossings.length ? (x >= 0 ? Math.max(...crossings) : Math.min(...crossings)) : null
    acrossCm = edge === null ? null : toCm(Math.abs(edge - x))
    acrossFrom = 'Side seam / armhole edge'
  }

  return {
    downCm: toCm(top - downY),
    downFrom: useNeck ? `Neck seam at ${centreName.toLowerCase()}` : 'High point of shoulder',
    acrossCm,
    acrossFrom,
    acrossSide: Math.abs(x) < 0.5 ? 'centred' : wearer,
  }
}

/**
 * The reverse of `offsets`: where a standard's distances put the middle of the
 * logo. Null when the standard does not give both distances.
 */
export function placeFromStandard(
  frame: AreaFrame,
  position: string,
  standard: { down_cm: number | null; across_cm: number | null; down_from: DownReference; across_from: AcrossReference },
  box: Box,
): { x: number; y: number } | null {
  if (standard.down_cm === null || standard.across_cm === null) return null
  const sleeve = frame.area === 'sleeve_left' || frame.area === 'sleeve_right'
  // front: the wearer's left is positive x; sleeves: measured towards the front
  const side = sleeve ? frame.frontSign : position === 'right_chest' ? -1 : 1
  const across = standard.across_cm * 10
  const useNeck = !sleeve && standard.down_from === 'neck_seam' && frame.neckCentreY !== null
  const half = halfExtent(box).y
  const yFrom = (x: number) => (useNeck ? frame.neckCentreY! : frame.highPointY(x)) + standard.down_cm! * 10 + half

  if (!sleeve && standard.across_from === 'side_edge') {
    const y = yFrom(side)
    const crossings = frame.pieces.flatMap(p => edgeCrossings(p, y))
    if (!crossings.length) return null
    const edge = side > 0 ? Math.max(...crossings) : Math.min(...crossings)
    return { x: edge - side * across, y }
  }
  const x = across * side || 0
  return { x, y: yFrom(x) }
}

export interface Fit {
  /** part of the logo is not on the cloth of this area */
  offPanel: boolean
  crossesPlacket: boolean
  crossesYokeSeam: boolean
  /** how the logo meets a pocket; left out when it does not touch one */
  pocket?: 'on' | 'edge' | 'flap' | 'hem'
}

const STEPS = 6

/** Checks a grid of points over the logo against the cloth under it. */
export function fit(frame: AreaFrame, box: Box): Fit {
  const r = (box.rotation_deg * Math.PI) / 180
  let offPanel = false
  let both = false
  const touched = new Set<number>()
  const pockets = frame.pockets ?? []
  let samples = 0
  const hits = { pocket: 0, flap: 0, hem: 0 }

  for (let i = 0; i <= STEPS; i++) {
    for (let j = 0; j <= STEPS; j++) {
      // stay a hair inside the edge so touching a seam is not "off"
      const lx = (i / STEPS - 0.5) * box.width_mm * 0.98
      const ly = (j / STEPS - 0.5) * box.height_mm * 0.98
      // a circle has no corners to check
      if (box.round && Math.hypot(lx, ly) > box.width_mm / 2) continue
      const x = box.x_mm + lx * Math.cos(r) - ly * Math.sin(r)
      const y = box.y_mm + lx * Math.sin(r) + ly * Math.cos(r)
      const on = frame.pieces.map((p, k) => (locate(p, x, y) ? k : -1)).filter(k => k >= 0)
      if (on.length === 0) offPanel = true
      if (on.length > 1) both = true
      on.forEach(k => touched.add(k))
      samples++
      for (const key of ['pocket', 'flap', 'hem'] as const) {
        if (pockets.some(p => p[key] && locate(p[key], x, y))) hits[key]++
      }
    }
  }

  const pocket = hits.flap ? 'flap' : hits.hem ? 'hem'
    : hits.pocket === samples ? 'on' : hits.pocket ? 'edge' : undefined

  return {
    offPanel,
    crossesPlacket: frame.area === 'front' && both,
    crossesYokeSeam: frame.area === 'back' && touched.size > 1,
    ...(pocket && { pocket }),
  }
}
