/**
 * Real-world size of the fabric. Centimetres only ever come from the user's
 * ruler taps or typed numbers — never from guessing.
 */
import type { Plane, Point } from './geometry.ts'
import { applyMatrix } from './geometry.ts'
import type { Pattern } from './pattern.ts'

/** Repeats whose sides differ by less than this are treated as square. */
export const SQUARE_TOLERANCE = 0.1

/** Example only, used on screen when no size was given. */
export const EXAMPLE_REPEAT_CM = 1
export const EXAMPLE_PLAIN_CM = 10

/** One repeat outside this range is probably a typing or ruler mistake, not real cloth. */
export const REPEAT_WARN_MAX_CM = 30
export const REPEAT_WARN_MIN_CM = 0.3
/** A saved tile bigger than this (either side) is unusual for shirt fabric. */
export const TILE_WARN_MAX_CM = 100

/** Plain-words warnings about a size; empty when it looks reasonable. Never changes the size. */
export function sizeWarnings(repeat: RepeatCm | null, tile: { widthCm: number; heightCm: number } | null, usedRuler = false): string[] {
  const out: string[] = []
  const rulerNote = usedRuler ? ', and that the ruler marks sit on the right marks' : ''
  if (repeat) {
    const big = Math.max(repeat.width, repeat.height)
    const small = Math.min(repeat.width, repeat.height)
    if (big > REPEAT_WARN_MAX_CM) {
      out.push(`One repeat is ${big.toFixed(1)} cm, which is very large for shirt fabric. Check the number is in cm (not mm)${rulerNote}.`)
    } else if (small < REPEAT_WARN_MIN_CM) {
      out.push(`One repeat is only ${small.toFixed(2)} cm, which is very small. Check the number is in cm (not inches)${rulerNote}.`)
    }
  }
  if (tile && Math.max(tile.widthCm, tile.heightCm) > TILE_WARN_MAX_CM) {
    out.push(`The saved tile would be ${tile.widthCm.toFixed(0)} × ${tile.heightCm.toFixed(0)} cm, far bigger than usual. The size of one repeat is probably wrong.`)
  }
  return out
}

export interface RulerMarks {
  a: Point // fractions of the photo
  b: Point
  cm: number
}

export type SizeInput =
  | { method: 'ruler'; ruler: RulerMarks }
  | { method: 'typed'; widthCm: number; heightCm: number | null }
  | { method: 'skip' }

export interface RepeatCm { width: number; height: number }

/** Height ÷ width of one repeat on the cloth. */
export function repeatAspect(pattern: Pattern, plane: Plane): number {
  const ratio = (pattern.periodY * plane.height) / (pattern.periodX * plane.width)
  return Math.abs(ratio - 1) < SQUARE_TOLERANCE ? 1 : ratio
}

/** Centimetres per straightened pixel, from two taps on a ruler in the photo. */
export function cmPerPlanePixel(
  marks: RulerMarks, plane: Plane, photoWidth: number, photoHeight: number,
): number | null {
  const onPlane = (p: Point) =>
    applyMatrix(plane.fromPhoto, { x: p.x * photoWidth, y: p.y * photoHeight })
  const a = onPlane(marks.a)
  const b = onPlane(marks.b)
  const pixels = Math.hypot(a.x - b.x, a.y - b.y)
  if (!(pixels > 2 && marks.cm > 0)) return null
  return marks.cm / pixels
}

/** One repeat in cm, or null when the user skipped (or gave unusable input). */
export function resolveRepeatCm(
  size: SizeInput, pattern: Pattern, plane: Plane, photoWidth: number, photoHeight: number,
): RepeatCm | null {
  if (pattern.plain || size.method === 'skip') return null
  const aspect = repeatAspect(pattern, plane)

  if (size.method === 'typed') {
    if (!(size.widthCm > 0)) return null
    const height = size.heightCm && size.heightCm > 0 ? size.heightCm : size.widthCm * aspect
    return { width: size.widthCm, height }
  }

  const scale = cmPerPlanePixel(size.ruler, plane, photoWidth, photoHeight)
  if (!scale) return null
  const width = pattern.periodX * plane.width * scale
  const height = pattern.periodY * plane.height * scale
  if (aspect !== 1) return { width, height }
  const side = (width + height) / 2
  return { width: side, height: side }
}

export interface TileSize {
  widthCm: number
  /** null = follow the picture's own proportions */
  heightCm: number | null
  isExample: boolean
}

export interface ScaleFields {
  is_plain: boolean
  crop_width_cm: number | null
  crop_height_cm: number | null
  repeats_x: number | null
  repeat_width_cm: number | null
  repeat_height_cm: number | null
}

/** How big one texture tile is on the shirt. */
export function tileSizeCm(fabric: ScaleFields): TileSize {
  if (fabric.crop_width_cm && fabric.crop_height_cm) {
    return { widthCm: fabric.crop_width_cm, heightCm: fabric.crop_height_cm, isExample: false }
  }
  if (fabric.is_plain) {
    return { widthCm: EXAMPLE_PLAIN_CM, heightCm: null, isExample: false } // no pattern, no scale
  }
  if (fabric.repeats_x) {
    return { widthCm: fabric.repeats_x * EXAMPLE_REPEAT_CM, heightCm: null, isExample: true }
  }
  // fabrics saved before automatic detection
  if (fabric.repeat_width_cm || fabric.repeat_height_cm) {
    return {
      widthCm: fabric.repeat_width_cm ?? fabric.repeat_height_cm!,
      heightCm: fabric.repeat_height_cm,
      isExample: false,
    }
  }
  return { widthCm: EXAMPLE_PLAIN_CM, heightCm: null, isExample: true }
}
