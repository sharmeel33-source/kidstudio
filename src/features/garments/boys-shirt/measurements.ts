/**
 * The boys' shirt's default measurement points for a new size chart.
 * Names and order only: never values. Each chart can rename, reorder, add or
 * remove points. How each one is measured is left empty for the business to fill.
 */
import type { SleeveOption } from './config'

export interface DefaultPoint {
  id: string
  label: string
  /** most points get bigger with each size; the switch is per chart */
  grows: boolean
  /** a sleeve length point, used only by designs with that sleeve */
  sleeve?: SleeveOption
  /** one of the four pocket points the factory needs for a design with pockets */
  pocket?: true
}

export const DEFAULT_POINTS: DefaultPoint[] = [
  { id: 'chest', label: 'Chest', grows: true },
  { id: 'body_length', label: 'Body length', grows: true },
  { id: 'shoulder', label: 'Shoulder', grows: true },
  { id: 'sleeve_long', label: 'Sleeve length, long', grows: true, sleeve: 'full' },
  { id: 'sleeve_threequarter', label: 'Sleeve length, ¾', grows: true, sleeve: 'threequarter' },
  { id: 'sleeve_half', label: 'Sleeve length, half', grows: true, sleeve: 'half' },
  { id: 'collar', label: 'Collar', grows: true },
  { id: 'cuff', label: 'Cuff', grows: true },
  { id: 'hem_width', label: 'Hem width', grows: true },
  { id: 'pocket_width', label: 'Pocket width', grows: true, pocket: true },
  { id: 'pocket_height', label: 'Pocket height', grows: true, pocket: true },
  { id: 'pocket_down', label: 'Pocket position, down from high point of shoulder', grows: true, pocket: true },
  { id: 'pocket_across', label: 'Pocket position, across from centre front', grows: true, pocket: true },
]

/** The pocket points: all must be filled for every size before pockets are factory-ready. */
export const POCKET_POINT_IDS = DEFAULT_POINTS.filter(p => p.pocket).map(p => p.id)

/** The sleeve length point for each sleeve option. */
export const SLEEVE_POINT_IDS: Record<SleeveOption, string> = {
  full: 'sleeve_long',
  threequarter: 'sleeve_threequarter',
  half: 'sleeve_half',
}

/** Sleeve points from longest to shortest: each should be shorter than the one before. */
export const SLEEVE_ORDER = ['sleeve_long', 'sleeve_threequarter', 'sleeve_half']
