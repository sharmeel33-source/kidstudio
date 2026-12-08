/**
 * Fabric advisor: the fixed lists the AI may choose from, and the built-in
 * rules used without it. Pure functions only.
 *
 * Everything here is a styling rule of thumb. Nothing is a measurement.
 */
import { z } from 'zod'
import { tileSizeCm } from '@/features/fabrics/processing/scale'
import {
  COLLAR_OPTIONS, SLEEVE_OPTIONS, type CollarOption, type ShirtSelection, type SleeveOption,
} from '@/features/garments/boys-shirt/config'
import type { PocketCount, PocketStyle, Trims } from '@/features/garments/boys-shirt/trims'
import type { Fabric } from '@/types/database'
import { colourName, difference, type ColourShare } from './colour'
import { isBusy } from './rules'

export const GARMENT_IDEAS = [
  { id: 'boys_shirt', label: 'Boys’ shirt', available: true },
  { id: 'dress', label: 'Dress', available: false },
  { id: 't_shirt', label: 'T-shirt', available: false },
  { id: 'polo', label: 'Polo', available: false },
  { id: 'shorts', label: 'Shorts', available: false },
  { id: 'trousers', label: 'Trousers', available: false },
  { id: 'jacket', label: 'Jacket', available: false },
  { id: 'baby_wear', label: 'Baby wear', available: false },
  { id: 'coord_set', label: 'Co-ord set', available: false },
] as const

export const POCKET_CHOICES = {
  none: { label: 'No pocket', pockets: 0, pocketStyle: 'plain' },
  one_plain: { label: 'One plain pocket', pockets: 1, pocketStyle: 'plain' },
  one_flap: { label: 'One flap pocket', pockets: 1, pocketStyle: 'flap' },
  two_plain: { label: 'Two plain pockets', pockets: 2, pocketStyle: 'plain' },
  two_flap: { label: 'Two flap pockets', pockets: 2, pocketStyle: 'flap' },
} as const satisfies Record<string, { label: string; pockets: PocketCount; pocketStyle: PocketStyle }>

export type PocketChoice = keyof typeof POCKET_CHOICES

const keys = <K extends string>(record: Record<K, unknown>) => Object.keys(record) as [K, ...K[]]

export const shirtStyleSchema = z.object({
  sleeve: z.enum(keys<SleeveOption>(SLEEVE_OPTIONS)),
  collar: z.enum(keys<CollarOption>(COLLAR_OPTIONS)),
  pocket: z.enum(keys<PocketChoice>(POCKET_CHOICES)),
})

export type ShirtStyle = z.infer<typeof shirtStyleSchema>

export const styleLabel = ({ sleeve, collar, pocket }: ShirtStyle): string =>
  [
    `${SLEEVE_OPTIONS[sleeve].label} sleeves`,
    `${COLLAR_OPTIONS[collar].label} collar`,
    POCKET_CHOICES[pocket].label.toLowerCase(),
  ].join(' · ')

/** The design with a suggested style on it; colours, finishes and sizes are kept. */
export function withStyle(trims: Trims, style: ShirtStyle): { shirt: ShirtSelection; trims: Trims } {
  const { pockets, pocketStyle } = POCKET_CHOICES[style.pocket]
  return {
    shirt: { sleeve: style.sleeve, collar: style.collar },
    trims: { ...trims, pockets, pocketStyle },
  }
}

export function ruleStyle(colours: ColourShare[], plain: boolean): ShirtStyle & { reason: string } {
  if (plain) {
    return {
      sleeve: 'full', collar: 'mandarin', pocket: 'one_flap',
      reason: 'A plain cloth can carry more detail, such as a flap pocket.',
    }
  }
  if (isBusy(colours)) {
    return {
      sleeve: 'half', collar: 'regular', pocket: 'none',
      reason: 'A busy pattern looks cleanest with a simple shape and no pocket.',
    }
  }
  return {
    sleeve: 'full', collar: 'regular', pocket: 'one_plain',
    reason: 'A calm pattern suits a classic shirt.',
  }
}

/** Repeats narrower than these (cm) count as small or medium. Rules of thumb. */
const SMALL_REPEAT_CM = 2
const MEDIUM_REPEAT_CM = 6

/** A word for the pattern's size, only when the real size was measured. */
export function patternSize(fabric: Fabric): 'small' | 'medium' | 'large' | null {
  if (fabric.is_plain || tileSizeCm(fabric).isExample) return null
  const repeat = fabric.repeat_width_cm ?? fabric.repeat_height_cm
  if (!repeat) return null
  return repeat < SMALL_REPEAT_CM ? 'small' : repeat < MEDIUM_REPEAT_CM ? 'medium' : 'large'
}

/** What a partner fabric could be used for. The AI picks from these. */
export const PAIRING_USES = {
  contrast_collar_cuffs: { label: 'Contrast collar and cuffs' },
  contrast_pocket: { label: 'Contrast pocket or placket' },
  coord_shorts: { label: 'Matching shorts for a co-ord set' },
  coord_trousers: { label: 'Matching trousers for a co-ord set' },
  layer_jacket: { label: 'A jacket to wear over it' },
} as const

export type PairingUse = keyof typeof PAIRING_USES

export const pairingUseSchema = z.enum(keys<PairingUse>(PAIRING_USES))

export interface Look {
  plain: boolean
  colours: ColourShare[]
}

/** The most other fabrics whose pictures are sent to the AI. */
export const SHORTLIST = 5

const NEUTRALS = new Set(['White', 'Off-white', 'Cream', 'Beige', 'Light grey', 'Grey', 'Charcoal', 'Black', 'Navy'])
const SAME_COLOUR = 18
/** Smaller patches of colour than this are not noticed. */
const NOTICED = 0.1

/** How promising another fabric is, from colours alone. */
function promise(fabric: Look, other: Look): number {
  const noticed = (look: Look) => look.colours.filter(c => c.share >= NOTICED)
  const shared = noticed(other).some(o => noticed(fabric).some(f => difference(f.rgb, o.rgb) < SAME_COLOUR))
  const busy = (look: Look) => !look.plain && isBusy(look.colours)

  let points = shared ? 3 : 0
  if (!fabric.plain && other.plain) points += 2
  if (fabric.plain && !other.plain && shared) points += 2
  const main = other.colours[0]
  if (main && NEUTRALS.has(colourName(main.rgb))) points += 1
  // two strong patterns fight each other
  if (busy(fabric) && busy(other)) points -= 6
  return points
}

/**
 * Which fabrics to show the AI, most promising first. This does not say that
 * they go together: only the AI, seeing them, decides that.
 */
export function shortlist(fabric: Look, others: (Look & { id: string })[]): string[] {
  return others
    .map(other => ({ id: other.id, points: promise(fabric, other) }))
    .sort((a, b) => b.points - a.points)
    .slice(0, SHORTLIST)
    .map(other => other.id)
}
