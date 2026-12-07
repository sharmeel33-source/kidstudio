import { z } from 'zod'
import { POSITIONS } from '@/features/garments/boys-shirt/placement'
import { ACROSS_REFERENCES, DOWN_REFERENCES } from '@/features/designs/placement/measure'
import { METHODS } from '@/features/designs/placement/schema'

/** "custom" is not a position a business can standardise. */
export const STANDARD_POSITIONS = POSITIONS.filter(p => p !== 'custom')

export const STATUSES = ['draft', 'proposed', 'approved'] as const

const storedCm = z.coerce.number().nullable()

export const standardRowSchema = z.object({
  id: z.string(),
  size_label: z.string(),
  position: z.enum(POSITIONS),
  method: z.enum(METHODS).nullable(),
  // z.coerce would turn an empty value into 0, so keep null as null
  logo_width_cm: z.null().or(storedCm),
  logo_height_cm: z.null().or(storedCm),
  down_cm: z.null().or(storedCm),
  across_cm: z.null().or(storedCm),
  down_from: z.enum(DOWN_REFERENCES),
  across_from: z.enum(ACROSS_REFERENCES),
  status: z.enum(STATUSES),
})

export type Standard = z.infer<typeof standardRowSchema>

/** A typed measurement: empty stays empty, it is never filled in. */
const typedCm = z.string().trim().transform((text, context) => {
  if (!text) return null
  const value = Number(text.replace(',', '.'))
  if (!Number.isFinite(value) || value < 0 || value > 200) {
    context.addIssue({ code: 'custom', message: 'Enter a number of centimetres.' })
    return z.NEVER
  }
  return value
})

export const standardFormSchema = z.object({
  size_label: z.string().trim().min(1, 'Enter the size, as your size chart names it.').max(40),
  position: z.enum(POSITIONS),
  method: z.enum(METHODS).or(z.literal('')).transform(m => m || null),
  logo_width_cm: typedCm,
  logo_height_cm: typedCm,
  down_cm: typedCm,
  across_cm: typedCm,
  status: z.enum(STATUSES),
}).superRefine((value, context) => {
  if (value.status !== 'approved') return
  for (const key of ['logo_width_cm', 'down_cm', 'across_cm'] as const) {
    if (value[key] === null) context.addIssue({ code: 'custom', path: [key], message: 'Needed before approving.' })
  }
})

export type StandardForm = z.input<typeof standardFormSchema>

/** The sizes that have standards, in natural order. */
export function sizeLabels(standards: Standard[]): string[] {
  return [...new Set(standards.map(s => s.size_label))]
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
}

/** Names of the values still missing from a standard. */
export function missingValues(standard: Standard): string[] {
  return [
    standard.logo_width_cm === null && 'logo width',
    standard.down_cm === null && 'distance down',
    standard.across_cm === null && 'distance across',
  ].filter((v): v is string => !!v)
}
