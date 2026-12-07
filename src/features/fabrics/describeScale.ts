import type { Fabric } from '@/types/database'
import { tileSizeCm } from './processing/scale'

/** One short line about a fabric's pattern size. */
export function describeScale(fabric: Fabric): string {
  if (fabric.is_plain) return 'Plain fabric'
  if (tileSizeCm(fabric).isExample) return 'Scale is an example only'
  const w = fabric.repeat_width_cm
  const h = fabric.repeat_height_cm
  return `${w ?? h} × ${h ?? w} cm repeat`
}
