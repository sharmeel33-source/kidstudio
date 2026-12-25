import { z } from 'zod'
import { readColourways } from '@/features/techpack/colourways'
import { AREAS, POSITIONS } from '@/features/garments/boys-shirt/placement'
import { DEFAULT_PATCH, PATCH_SHAPES } from '@/features/logos/effects/patch'
import { BUTTON_COUNT_LIMITS, FINISHES, POCKET_STYLES, type Trims } from '@/features/garments/boys-shirt/trims'
import { EXAMPLE_POCKET, POCKET_LIMITS } from '@/features/garments/boys-shirt/pocket'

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
  // typed by the owner (column added by supabase/stage3-button-count.sql; absent = to be confirmed)
  button_count: z.number().int().min(BUTTON_COUNT_LIMITS.min).max(BUTTON_COUNT_LIMITS.max).nullable().default(null),
  // preview settings only — not a factory spec
  pocket_width_mm: z.number().int().min(POCKET_LIMITS.width.min).max(POCKET_LIMITS.width.max)
    .default(EXAMPLE_POCKET.width),
  pocket_height_mm: z.number().int().min(POCKET_LIMITS.height.min).max(POCKET_LIMITS.height.max)
    .default(EXAMPLE_POCKET.height),
  pocket_shift_mm: z.number().int().min(POCKET_LIMITS.shift.min).max(POCKET_LIMITS.shift.max)
    .default(EXAMPLE_POCKET.shift),
  // the product description, as the user edited it
  description: z.string().max(2200).nullable().default(null),
  description_tone: z.enum(['simple', 'premium']).nullable().default(null),
  // the APPROVED size chart version this design uses (null = none chosen)
  size_chart_version_id: z.string().nullable().default(null),
  // extra colourways for the tech pack (column added by supabase/phase7-colourways.sql; absent = none)
  colourways: z.unknown().transform(readColourways).default([]),
  updated_at: z.string(),
})

export type DesignRow = z.infer<typeof designRowSchema>

export const trimsOf = (row: DesignRow): Trims => ({
  pockets: row.pocket_count,
  pocketStyle: row.pocket_style,
  flapButton: row.flap_button,
  pocketSize: { width: row.pocket_width_mm, height: row.pocket_height_mm, shift: row.pocket_shift_mm },
  buttonColour: row.button_colour,
  buttonFinish: row.button_finish,
  buttonThread: row.button_thread_colour,
  topstitch: row.topstitch_colour,
  buttonCount: row.button_count,
})

/**
 * `countOnFile`: the design already has a button count saved. The count is sent only when there is one to save
 * or one to clear, so saving still works on a database that does not have the column yet.
 */
export const trimColumns = (trims: Trims, countOnFile = false) => ({
  pocket_count: trims.pockets,
  pocket_style: trims.pocketStyle,
  flap_button: trims.flapButton,
  pocket_width_mm: trims.pocketSize.width,
  pocket_height_mm: trims.pocketSize.height,
  pocket_shift_mm: trims.pocketSize.shift,
  button_colour: trims.buttonColour,
  button_finish: trims.buttonFinish,
  button_thread_colour: trims.buttonThread,
  topstitch_colour: trims.topstitch,
  ...((trims.buttonCount !== null || countOnFile) && { button_count: trims.buttonCount }),
})
