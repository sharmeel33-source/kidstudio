/**
 * Extra colourways saved with a design (designs.colourways, see
 * supabase/phase7-colourways.sql). Pure functions. A colourway is only a choice of
 * fabric and button colour: nothing here is a measurement.
 */
import { z } from 'zod'
import type { Fabric } from '@/types/database'
import { buttonThreadFor } from '@/features/garments/boys-shirt/trims'
import type { ExtraColourway } from './build'

export const MAX_EXTRA_COLOURWAYS = 5

const hex = z.string().regex(/^#[0-9a-f]{6}$/i)

export const colourwaySchema = z.object({
  id: z.string().min(1).max(60),
  fabric_id: z.string().nullable(),
  button_colour: hex.nullable(),
})
export type SavedColourway = z.infer<typeof colourwaySchema>

/** Reads what the database holds; anything that does not fit is dropped, never guessed. */
export function readColourways(value: unknown): SavedColourway[] {
  if (!Array.isArray(value)) return []
  return value
    .flatMap(item => { const parsed = colourwaySchema.safeParse(item); return parsed.success ? [parsed.data] : [] })
    .slice(0, MAX_EXTRA_COLOURWAYS)
}

/** What the tech pack builder wants. Thread is chosen to suit a changed button, as in the studio. */
export function toExtra(saved: SavedColourway, fabrics: Pick<Fabric, 'id'>[]): ExtraColourway {
  return {
    fabric: (fabrics.find(f => f.id === saved.fabric_id) as Fabric | undefined) ?? null,
    buttonColour: saved.button_colour,
    buttonThread: saved.button_colour ? buttonThreadFor(saved.button_colour) : null,
  }
}

/** Is the database error "this column does not exist yet" (the migration has not been run)? */
export function isMissingColumn(error: { code?: string; message?: string } | null | undefined): boolean {
  return !!error && (error.code === '42703' || error.code === 'PGRST204' || /colourways/.test(error.message ?? ''))
}
