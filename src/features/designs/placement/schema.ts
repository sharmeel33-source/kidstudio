import { z } from 'zod'
import { AREAS, POSITIONS } from '@/features/garments/boys-shirt/placement'
import { DEFAULT_PATCH, PATCH_SHAPES } from '@/features/logos/effects/patch'

export const METHODS = ['embroidery', 'screen_print', 'heat_transfer', 'woven_patch'] as const
export type Method = (typeof METHODS)[number]

export const METHOD_LABELS: Record<Method, string> = {
  embroidery: 'Embroidery',
  screen_print: 'Screen print',
  heat_transfer: 'Heat transfer',
  woven_patch: 'Woven patch',
}

export const MIN_WIDTH_MM = 10
export const MAX_WIDTH_MM = 300

export const MIN_COLOURS = 2
export const MAX_COLOURS = 8
export const DEFAULT_COLOURS = 6

const hex = z.string().regex(/^#[0-9a-f]{6}$/i)

const patchSchema = z.object({
  shape: z.enum(PATCH_SHAPES),
  background: hex,
  border: hex,
  margin_mm: z.number().min(2).max(15),
})

export const placementSchema = z.object({
  id: z.string(),
  logo_id: z.string(),
  position: z.enum(POSITIONS),
  area: z.enum(AREAS),
  x_mm: z.number(),
  y_mm: z.number(),
  width_mm: z.number().positive(),
  /** artwork width ÷ height; the height always follows it */
  aspect: z.number().positive(),
  rotation_deg: z.number().min(-180).max(180),
  /** null until the user chooses one */
  method: z.enum(METHODS).nullable(),
  /** most solid thread or ink colours in the preview */
  colour_count: z.number().int().min(MIN_COLOURS).max(MAX_COLOURS).default(DEFAULT_COLOURS),
  /** logo colours changed for production (preview colours, not codes) */
  colour_swaps: z.array(z.object({ from: hex, to: hex })).max(8).default([]),
  /** used when the method is a woven patch */
  patch: patchSchema.default(DEFAULT_PATCH),
  /** x/y refer to this version of the 3D model's pattern */
  model_version: z.literal(1),
})

export type Placement = z.infer<typeof placementSchema>

export const designRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  fabric_id: z.string().nullable(),
  sleeve: z.enum(['full', 'threequarter', 'half']),
  collar: z.enum(['regular', 'mandarin']),
  placements: z.array(placementSchema),
  thumbnail: z.string().nullable(),
  button_colour: hex.nullable().default(null),
  updated_at: z.string(),
})

export type DesignRow = z.infer<typeof designRowSchema>
