import { z } from 'zod'
import { AREAS, POSITIONS } from '@/features/garments/boys-shirt/placement'
import { DEFAULT_PATCH, PATCH_SHAPES } from '@/features/logos/effects/patch'
import { FINISHES, POCKET_STYLES, type Trims } from '@/features/garments/boys-shirt/trims'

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
  // designs saved before these existed have no pockets
  button_finish: z.enum(FINISHES).default('matte'),
  button_thread_colour: hex.nullable().default(null),
  pocket_count: z.union([z.literal(0), z.literal(1), z.literal(2)]).default(0),
  pocket_style: z.enum(POCKET_STYLES).default('plain'),
  flap_button: z.boolean().default(false),
  topstitch_colour: hex.nullable().default(null),
  updated_at: z.string(),
})

export type DesignRow = z.infer<typeof designRowSchema>

export const trimsOf = (row: DesignRow): Trims => ({
  pockets: row.pocket_count,
  pocketStyle: row.pocket_style,
  flapButton: row.flap_button,
  buttonColour: row.button_colour,
  buttonFinish: row.button_finish,
  buttonThread: row.button_thread_colour,
  topstitch: row.topstitch_colour,
})

export const trimColumns = (trims: Trims) => ({
  pocket_count: trims.pockets,
  pocket_style: trims.pocketStyle,
  flap_button: trims.flapButton,
  button_colour: trims.buttonColour,
  button_finish: trims.buttonFinish,
  button_thread_colour: trims.buttonThread,
  topstitch_colour: trims.topstitch,
})
