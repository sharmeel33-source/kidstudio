/**
 * Size charts: the shapes stored in Supabase (size_charts, size_chart_versions).
 * All values are cm. A version's status applies to every value in it: only an
 * approved version's values are final.
 */
import { z } from 'zod'
import { DEFAULT_POINTS } from '@/features/garments/boys-shirt/measurements'

export const CHART_STATUSES = ['draft', 'proposed', 'approved'] as const
export type ChartStatus = (typeof CHART_STATUSES)[number]

export const MIN_SIZES = 1
export const MAX_SIZES = 12
export const DEFAULT_SIZE_COUNT = 9

/** A size column. The id never changes, so renaming a size keeps its values. */
export const sizeSchema = z.object({
  id: z.string().min(1),
  label: z.string().max(40),
})
export type Size = z.infer<typeof sizeSchema>

export const pointSchema = z.object({
  id: z.string().min(1),
  label: z.string().max(80),
  /** how the factory measures it; empty until the business fills it in */
  how: z.string().max(200).default(''),
  /** the value should get bigger with each size */
  grows: z.boolean().default(true),
})
export type Point = z.infer<typeof pointSchema>

/** typed by the user, or read from a chart photo and confirmed by the user */
export const VALUE_SOURCES = ['typed', 'read'] as const

export const valueSchema = z.object({
  cm: z.number().positive().max(500),
  source: z.enum(VALUE_SOURCES),
})
export type StoredValue = z.infer<typeof valueSchema>

/** pointId → sizeId → value. A missing entry is a missing value, never 0. */
export const measurementsSchema = z.record(z.string(), z.record(z.string(), valueSchema))
export type Measurements = z.infer<typeof measurementsSchema>

/**
 * Grading for one point: the value typed at the base size, plus a step (cm)
 * between each size and the next. steps[i] is from size i to size i + 1;
 * null = not set yet.
 */
export const gradingRuleSchema = z.object({
  base: z.string(),
  steps: z.array(z.number().min(-100).max(100).nullable()),
})
export type GradingRule = z.infer<typeof gradingRuleSchema>

export const gradingSchema = z.record(z.string(), gradingRuleSchema)
export type Grading = z.infer<typeof gradingSchema>

/** What one version holds. */
export const chartContentSchema = z.object({
  sizes: z.array(sizeSchema).min(MIN_SIZES).max(MAX_SIZES),
  points: z.array(pointSchema).max(60),
  measurements: measurementsSchema,
  grading: gradingSchema,
  /** warning ids ticked as seen */
  acknowledged: z.array(z.string()),
})
export type ChartContent = z.infer<typeof chartContentSchema>

export const chartRowSchema = z.object({
  id: z.string(),
  garment_type: z.string(),
  name: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
})
export type ChartRow = z.infer<typeof chartRowSchema>

export const versionRowSchema = chartContentSchema.extend({
  id: z.string(),
  chart_id: z.string(),
  version: z.number().int().positive(),
  status: z.enum(CHART_STATUSES),
  note: z.string().nullable().default(null),
  proposed_at: z.string().nullable().default(null),
  approved_at: z.string().nullable().default(null),
  created_at: z.string(),
  updated_at: z.string(),
})
export type VersionRow = z.infer<typeof versionRowSchema>

/** A new, empty chart: placeholder size names, the garment's points, no values. */
export function emptyChart(newId: () => string = () => crypto.randomUUID()): ChartContent {
  return {
    sizes: Array.from({ length: DEFAULT_SIZE_COUNT }, (_, i) => ({ id: newId(), label: `Size ${i + 1}` })),
    points: DEFAULT_POINTS.map(({ id, label, grows }) => ({ id, label, how: '', grows })),
    measurements: {},
    grading: {},
    acknowledged: [],
  }
}
