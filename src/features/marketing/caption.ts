/**
 * Instagram caption for a design. Pure. The saved product description (which the
 * owner wrote or approved in the studio's Describe tab) is used as it is; when
 * there is none, a short factual line is built from the design's own choices,
 * with no claims about feel, quality, size or price.
 */
import { COLLAR_OPTIONS, SLEEVE_OPTIONS } from '@/features/garments/boys-shirt/config'
import { pocketSummary, type Trims } from '@/features/garments/boys-shirt/trims'
import type { DesignRow } from '@/features/designs/placement/schema'
import { trimsOf } from '@/features/designs/placement/schema'

export const MAX_CAPTION = 2200 // Instagram's own limit

export interface Caption {
  text: string
  /** true = written by the owner in the studio; false = the plain built-in line */
  fromDescription: boolean
}

const sleeveWord = (design: DesignRow) =>
  design.sleeve === 'threequarter' ? 'three-quarter' : SLEEVE_OPTIONS[design.sleeve].label.toLowerCase()

export function builtInCaption(design: DesignRow, brand: string | null, trims: Trims = trimsOf(design)): string {
  const lead = brand ? `New from ${brand}: ` : 'New: '
  const collar = COLLAR_OPTIONS[design.collar].label.toLowerCase()
  return `${lead}a boys' shirt with a ${collar} collar, ${sleeveWord(design)} sleeves and ${pocketSummary(trims)}.`
}

export function buildCaption(design: DesignRow, brand: string | null): Caption {
  const own = design.description?.trim()
  const text = (own || builtInCaption(design, brand)).slice(0, MAX_CAPTION)
  return { text, fromDescription: !!own }
}
