import { z } from 'zod'

const point = z.object({ x: z.number(), y: z.number() })

/** Everything needed to reopen the editor on the original photo. */
export const editSettingsSchema = z.object({
  version: z.literal(1),
  corners: z.tuple([point, point, point, point]), // fractions of the photo
  pattern: z.object({
    plain: z.boolean(),
    x0: z.number(),
    y0: z.number(),
    periodX: z.number().positive(),
    periodY: z.number().positive(),
    nx: z.number().int().positive(),
    ny: z.number().int().positive(),
  }),
  size: z.object({
    method: z.enum(['ruler', 'typed', 'skip']),
    marks: z.array(point).max(2),
    rulerCm: z.string(),
    widthCm: z.string(),
    heightCm: z.string(),
    differentHeight: z.boolean(),
  }),
  evenLight: z.boolean(),
  // null = follow the suggestion (also true for fabrics saved before modes)
  mode: z.enum(['clean', 'photo']).nullable().default(null),
  colours: z.array(z.string().regex(/^#[0-9a-f]{6}$/i).nullable()).default([]),
})

export type EditSettings = z.infer<typeof editSettingsSchema>
export type SizeForm = EditSettings['size']
export type TileMode = NonNullable<EditSettings['mode']>

const optionalText = z.string().trim().max(120, 'Please keep this under 120 characters.')

export const detailsSchema = z.object({
  name: z.string().trim().min(1, 'Please enter a name for this fabric.').max(120),
  sort_ref_no: optionalText,
  fabric_width: optionalText,
  gsm: optionalText,
  yarn_count: optionalText,
  composition: optionalText,
  supplier: optionalText,
})

export type FabricDetails = z.infer<typeof detailsSchema>

export const DETAIL_FIELDS = [
  { key: 'sort_ref_no', label: 'Sort / Ref No' },
  { key: 'fabric_width', label: 'Width' },
  { key: 'gsm', label: 'GSM' },
  { key: 'yarn_count', label: 'Yarn count' },
  { key: 'composition', label: 'Composition' },
  { key: 'supplier', label: 'Supplier' },
] as const

const text = z.string().nullable().default(null)
const number = z.coerce.number().nullable().default(null)

export const fabricRowSchema = z.object({
  id: z.string(),
  user_id: z.string(),
  name: z.string(),
  storage_path: z.string(),
  repeat_width_cm: number,
  repeat_height_cm: number,
  original_path: text,
  edit_settings: z.unknown().default(null),
  is_plain: z.boolean().default(false),
  repeats_x: number,
  repeats_y: number,
  crop_width_cm: number,
  crop_height_cm: number,
  label_path: text,
  sort_ref_no: text,
  fabric_width: text,
  gsm: text,
  yarn_count: text,
  composition: text,
  supplier: text,
  pattern_description: text,
  created_at: z.string(),
  updated_at: z.string(),
})
