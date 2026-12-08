/**
 * Label reader: where the label is in a photo, and what to do with the values
 * read from it. Pure functions only. Nothing here fills a field by itself, and
 * a width unit that is not printed is never added.
 */
import { z } from 'zod'
import { DETAIL_FIELDS, type FabricDetails } from '../schema'
import type { Raster } from '../processing/geometry'

export type DetailKey = (typeof DETAIL_FIELDS)[number]['key']
export type Details = Pick<FabricDetails, DetailKey>

/** Part of a photo, as fractions of its width and height. */
export interface Area { left: number; top: number; right: number; bottom: number }

/** Used when no label can be picked out: most of the photo. */
export const DEFAULT_AREA: Area = { left: 0.1, top: 0.1, right: 0.9, bottom: 0.9 }

/**
 * A first guess at where the label is: the largest pale, uncoloured patch that
 * is roughly a rectangle. Meant for a small copy of the photo.
 */
export function findLabelArea({ data, width, height }: Raster): Area {
  const pale = (i: number) => {
    const [r, g, b] = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]]
    return (r + g + b) / 3 > 150 && Math.max(r, g, b) - Math.min(r, g, b) < 55
  }
  const seen = new Uint8Array(width * height)
  let best = { count: 0, left: 0, top: 0, right: 0, bottom: 0 }

  for (let start = 0; start < width * height; start++) {
    if (seen[start] || !pale(start)) continue
    const patch = { count: 0, left: width, top: height, right: 0, bottom: 0 }
    const stack = [start]
    seen[start] = 1
    while (stack.length) {
      const i = stack.pop()!
      const x = i % width
      const y = Math.floor(i / width)
      patch.count++
      patch.left = Math.min(patch.left, x)
      patch.right = Math.max(patch.right, x + 1)
      patch.top = Math.min(patch.top, y)
      patch.bottom = Math.max(patch.bottom, y + 1)
      for (const next of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) {
        if (next < 0 || next >= width * height || seen[next] || !pale(next)) continue
        seen[next] = 1
        stack.push(next)
      }
    }
    if (patch.count > best.count) best = patch
  }

  const box = (best.right - best.left) * (best.bottom - best.top)
  const share = box / (width * height)
  // too small, nearly the whole photo, or a ragged shape: not a label
  if (share < 0.03 || share > 0.9 || best.count / box < 0.5) return DEFAULT_AREA
  const margin = 0.02
  return {
    left: Math.max(0, best.left / width - margin),
    top: Math.max(0, best.top / height - margin),
    right: Math.min(1, best.right / width + margin),
    bottom: Math.min(1, best.bottom / height + margin),
  }
}

const text = z.string().default('')

/** What the ai-advisor function sends back: empty = not printed or unreadable. */
export const labelAnswerSchema = z.object({
  sort_ref_no: text,
  fabric_width: text,
  /** the unit as printed for the width, empty if none is */
  width_unit: text,
  gsm: text,
  yarn_count: text,
  composition: text,
  supplier: text,
})

export type LabelAnswer = z.infer<typeof labelAnswerSchema>

const UNIT_AT_END = /\s*(?:inch(?:es)?|ins?\.?|["″”]|''|cms?\.?|mm|met(?:re|er)s?|m)\s*$/i

export interface Suggestions {
  values: Partial<Details>
  /** the width has no printed unit, so the user must choose one */
  widthNeedsUnit: boolean
}

export function toSuggestions(answer: LabelAnswer): Suggestions {
  const values: Partial<Details> = {}
  for (const { key } of DETAIL_FIELDS) {
    const value = answer[key].trim().slice(0, 120)
    if (value) values[key] = value
  }
  const width = values.fabric_width
  let widthNeedsUnit = false
  if (width) {
    const unit = answer.width_unit.trim()
    const bare = width.replace(UNIT_AT_END, '').trim()
    if (!unit) {
      // a unit the AI added on its own is taken off again
      values.fabric_width = bare
      widthNeedsUnit = true
    } else if (bare === width) {
      values.fabric_width = `${width} ${unit}`
    }
  }
  return { values, widthNeedsUnit }
}

export const WIDTH_UNITS = ['inch', 'cm'] as const

const same = (a: string, b: string) =>
  a.replace(/\s+/g, '').toLowerCase() === b.replace(/\s+/g, '').toLowerCase()

/** How a suggestion compares with what is in the field now. */
export function compare(current: string, suggested: string, needsUnit = false): 'same' | 'empty' | 'differs' {
  if (!current.trim()) return 'empty'
  // "58 inch" already typed agrees with a label that only says "58"
  return same(needsUnit ? current.replace(UNIT_AT_END, '') : current, suggested) ? 'same' : 'differs'
}

/**
 * The changes "Fill all empty fields" makes. Typed values are left alone, and so
 * is a width whose unit has not been chosen.
 */
export function fillEmpty(current: Details, { values, widthNeedsUnit }: Suggestions): Partial<Details> {
  const changes: Partial<Details> = {}
  for (const { key } of DETAIL_FIELDS) {
    const value = values[key]
    if (!value || current[key].trim() || (key === 'fabric_width' && widthNeedsUnit)) continue
    changes[key] = value
  }
  return changes
}
