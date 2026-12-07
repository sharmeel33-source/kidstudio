import { z } from 'zod'
import { AREAS, POSITIONS } from '@/features/garments/boys-shirt/placement'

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
  updated_at: z.string(),
})

export type DesignRow = z.infer<typeof designRowSchema>
