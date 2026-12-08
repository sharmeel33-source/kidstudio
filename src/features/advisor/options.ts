/**
 * Builds the logo options the advisor may offer. Pure rules: every option is
 * already checked, and sizes come only from the business's standards or from
 * the size the user has chosen. The AI can only pick from this list.
 */
import { POSITION_LABELS, type Area, type Position, type StartingPlace } from '@/features/garments/boys-shirt/placement'
import type { Box, Fit } from '@/features/designs/placement/measure'
import { METHODS, METHOD_LABELS, type Method, type Placement } from '@/features/designs/placement/schema'
import { patchBox, type Patch } from '@/features/logos/effects/patch'
import type { Standard } from '@/features/logos/standards/schema'
import { colourName, difference, fromHex, toHex, type ColourShare } from './colour'
import { matchingColours } from './palette'
import { contrastCheck, hiddenShare, isBusy, methodChecks } from './rules'

export interface ColourSwap { from: string; to: string }

export type OptionChanges = Pick<
  Placement,
  'position' | 'area' | 'x_mm' | 'y_mm' | 'width_mm' | 'rotation_deg' | 'method' | 'colour_swaps' | 'patch'
>

export interface LogoOption {
  id: string
  position: Exclude<Position, 'custom'>
  method: Method
  changes: OptionChanges
  /** the standard the size or position came from, if there is one */
  standard: Standard | null
  sizeNote: string
  placeNote: string
  /** colours the logo would be made in */
  colours: string[]
  colourNote: string | null
  concerns: string[]
  score: number
}

export interface OptionInput {
  current: Placement
  aspect: number
  /** how far the artwork reaches from its middle, as a share of its width */
  reach: number
  logo: ColourShare[]
  shaded: boolean
  /** are there details too fine to embroider at this width? */
  fineDetail: (width_mm: number) => boolean
  fabric: ColourShare[]
  standards: Standard[]
  size: string | null
  geometry: {
    start: (position: Exclude<Position, 'custom'>) => StartingPlace
    fit: (area: Area, box: Box) => Fit
    /** the spot above a chest pocket, if there is one */
    above?: (position: Exclude<Position, 'custom'>) => StartingPlace | null
    /** where a standard's distances put the logo; null if it has none */
    fromStandard: (position: Exclude<Position, 'custom'>, standard: Standard, box: Box) => { x: number; y: number } | null
  }
}

const POSITION_ORDER = ['left_chest', 'back_yoke', 'right_chest', 'left_sleeve', 'right_sleeve', 'centre_chest'] as const

const SEPARATE = 25

/** Changes only the logo colours that would disappear into the fabric. */
export function colourSwaps(logo: ColourShare[], fabric: ColourShare[]): ColourSwap[] {
  const candidates = matchingColours(fabric).logo.map(s => s.hex)
  const used = logo.map(c => c.rgb)
  return logo.flatMap(colour => {
    if (colour.share < 0.05 || hiddenShare([{ rgb: colour.rgb, share: 1 }], fabric) <= 0.5) return []
    const to = candidates.find(hex => used.every(other => difference(fromHex(hex), other) > SEPARATE))
    if (!to) return []
    used.push(fromHex(to))
    return [{ from: toHex(colour.rgb), to }]
  })
}

const swapped = (logo: ColourShare[], swaps: ColourSwap[]): ColourShare[] =>
  logo.map(c => {
    const swap = swaps.find(s => s.from === toHex(c.rgb))
    return swap ? { rgb: fromHex(swap.to), share: c.share } : c
  })

const PATCH_BACKGROUNDS = ['#ffffff', '#eee0c0', '#1f2a44', '#2b2a28']

/** A patch background the logo shows up on. */
function patchFor(logo: ColourShare[], current: Patch): Patch {
  const score = (hex: string) =>
    logo.reduce((sum, c) => sum + c.share * Math.min(60, difference(c.rgb, fromHex(hex))), 0)
  const background = [...PATCH_BACKGROUNDS].sort((a, b) => score(b) - score(a))[0]
  const dark = difference(fromHex(background), [0, 0, 0]) < 50
  return { ...current, background, border: dark ? '#ffffff' : '#2b2a28' }
}

function build(input: OptionInput, position: Exclude<Position, 'custom'>, method: Method): LogoOption | null {
  const { current, aspect, reach, logo, fabric, geometry, size } = input
  const standard = input.standards.find(s => s.position === position && s.size_label === size) ?? null
  if (standard?.method && standard.method !== method) return null

  const place = POSITION_LABELS[position].toLowerCase()
  const unapproved = standard && standard.status !== 'approved' ? `${standard.status} standard, not approved` : null
  const width_mm = standard?.logo_width_cm ? standard.logo_width_cm * 10 : current.width_mm
  const sizeNote = standard?.logo_width_cm
    ? `Size from your size ${size} ${unapproved ?? 'approved standard'}`
    : `No standard set for ${place}: keeps your current size`

  const patch = method === 'woven_patch' ? patchFor(logo, current.patch) : current.patch
  const swaps = method === 'woven_patch' ? [] : colourSwaps(logo, fabric)

  const samePlace = current.position === position
  const start = geometry.start(position)
  const rotation_deg = samePlace && !standard ? current.rotation_deg : 0
  const box: Box = {
    x_mm: samePlace ? current.x_mm : start.x,
    y_mm: samePlace ? current.y_mm : start.y,
    width_mm,
    height_mm: width_mm / aspect,
    rotation_deg,
  }
  const fromStandard = standard ? geometry.fromStandard(position, standard, outer(box)) : null
  if (fromStandard) { box.x_mm = fromStandard.x; box.y_mm = fromStandard.y }
  const placeNote = fromStandard
    ? `Position from your size ${size} ${unapproved ?? 'approved standard'}`
    : samePlace ? 'Keeps where you put it' : 'Starting position — not a standard'

  function outer(logoBox: Box): Box {
    return method === 'woven_patch' ? patchBox(logoBox, patch, reach) : logoBox
  }

  const cutsPocket = (f: Fit) => !!f.pocket && f.pocket !== 'on'
  let fit = geometry.fit(start.area, outer(box))
  // too big for the pocket: try above it, but never move a standard or the user's own spot
  const above = cutsPocket(fit) && !fromStandard && !samePlace ? geometry.above?.(position) : null
  if (above) {
    box.x_mm = above.x
    box.y_mm = above.y
    fit = geometry.fit(above.area, outer(box))
  }
  if (fit.offPanel || fit.crossesPlacket || cutsPocket(fit)) return null

  const background = method === 'woven_patch' ? [{ rgb: fromHex(patch.background), share: 1 }] : fabric
  const after = swapped(logo, swaps)
  const problems = [
    ...methodChecks({
      method, shaded: input.shaded, fineDetail: method === 'embroidery' && input.fineDetail(width_mm),
      busyFabric: isBusy(fabric),
    }),
    contrastCheck(after, background, method === 'woven_patch' ? 'patch' : 'fabric'),
    ...(fit.crossesYokeSeam ? [{ level: 'warn' as const, title: 'Crosses the back yoke seam' }] : []),
  ].filter(check => check.level !== 'ok')

  const score =
    problems.reduce((sum, p) => sum + (p.level === 'fail' ? 10 : 4), 0)
    + POSITION_ORDER.indexOf(position)
    + (swaps.length ? 1 : 0)
    - (standard ? 3 : 0)
    - (method === current.method ? 1 : 0)

  return {
    id: `${position}-${method}`,
    position,
    method,
    standard,
    sizeNote,
    placeNote,
    colours: after.filter(c => c.share >= 0.05).map(c => toHex(c.rgb)),
    colourNote: swaps.length
      ? swaps.map(s => `${colourName(fromHex(s.from))} changed to ${colourName(fromHex(s.to)).toLowerCase()}`).join(', ')
      : method === 'woven_patch' ? `${colourName(fromHex(patch.background))} patch background` : null,
    concerns: problems.map(p => p.title),
    changes: {
      position, area: start.area, x_mm: box.x_mm, y_mm: box.y_mm, width_mm, rotation_deg,
      method, colour_swaps: swaps, patch,
    },
    score,
  }
}

/** The best method for each position, plus runners-up for the left chest. */
export function buildOptions(input: OptionInput): LogoOption[] {
  const options = POSITION_ORDER.flatMap(position => {
    const ranked = METHODS
      .flatMap(method => build(input, position, method) ?? [])
      .sort((a, b) => a.score - b.score)
    return ranked.slice(0, position === 'left_chest' ? 3 : 1)
  })
  return options.sort((a, b) => a.score - b.score)
}

export const optionTitle = (option: LogoOption) =>
  `${POSITION_LABELS[option.position]} · ${METHOD_LABELS[option.method]}`
