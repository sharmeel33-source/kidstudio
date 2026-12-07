/** Size of a woven patch around a logo. */
import type { Box } from '@/features/designs/placement/measure'

export const PATCH_SHAPES = ['rectangle', 'rounded', 'circle', 'outline'] as const
export type PatchShape = (typeof PATCH_SHAPES)[number]

export const PATCH_SHAPE_LABELS: Record<PatchShape, string> = {
  rectangle: 'Rectangle',
  rounded: 'Rounded',
  circle: 'Circle',
  outline: 'Follow logo',
}

export interface Patch {
  shape: PatchShape
  background: string
  border: string
  margin_mm: number
}

/** Preview starting values, adjustable. Not factory standards. */
export const DEFAULT_PATCH: Patch = {
  shape: 'rounded', background: '#ffffff', border: '#2b2a28', margin_mm: 5,
}

/** Blank space kept around the artwork in its effect maps, as a share of its longest side. */
export const MAP_PADDING = 0.25

/** The space between logo and patch edge that can actually be drawn. */
export function patchMargin(logo: Box, patch: Patch): number {
  if (patch.shape !== 'outline') return patch.margin_mm
  return Math.min(patch.margin_mm, Math.max(logo.width_mm, logo.height_mm) * (MAP_PADDING - 0.03))
}

/**
 * The patch's own width and height around a logo.
 * `reach` = how far the artwork extends from its middle, as a share of its width.
 */
export function patchBox(logo: Box, patch: Patch, reach: number): Box {
  const margin = patchMargin(logo, patch)
  if (patch.shape === 'circle') {
    const size = 2 * (reach * logo.width_mm + margin)
    return { ...logo, width_mm: size, height_mm: size, round: true }
  }
  return { ...logo, width_mm: logo.width_mm + 2 * margin, height_mm: logo.height_mm + 2 * margin }
}
