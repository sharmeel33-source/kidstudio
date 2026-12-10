/**
 * Button and colour advisor: "looks" for the buttons, stitching and logo, the
 * colours the AI may choose from, and the built-in looks used without it.
 * Pure functions only. Screen colours, never supplier, thread or ink codes.
 */
import { BUTTON_SWATCHES, type Finish, type Trims } from '@/features/garments/boys-shirt/trims'
import { colourNames, difference, fromHex, toHex, type ColourShare } from './colour'
import type { ColourSwap } from './options'
import { CANDIDATES, matchingColours } from './palette'

export interface Look {
  button: string
  finish: Finish
  thread: string
  logo: string
}

export const sameLook = (a: Look | null, b: Look) =>
  !!a && a.button === b.button && a.finish === b.finish && a.thread === b.thread && a.logo === b.logo

export interface ColourChoice {
  id: string
  hex: string
  name: string
  fromFabric: boolean
}

/** Colours closer than this count as the same choice. */
const SAME = 8

/** The fabric's own colours, then everyday button and trim colours. */
export function colourChoices(fabric: ColourShare[]): ColourChoice[] {
  const found: { hex: string; fromFabric: boolean }[] = []
  const add = (hex: string, fromFabric: boolean) => {
    if (!found.some(c => difference(fromHex(c.hex), fromHex(hex)) < SAME)) found.push({ hex, fromFabric })
  }
  fabric.forEach(c => add(toHex(c.rgb), true))
  for (const hex of [...BUTTON_SWATCHES.map(s => s.hex), ...CANDIDATES]) add(hex, false)
  const names = colourNames(found.map(c => fromHex(c.hex)))
  return found.map((c, i) => ({ id: `c${i + 1}`, name: names[i], ...c }))
}

/** Three looks from colour rules alone. */
export function ruleLooks(fabric: ColourShare[]): (Look & { reason: string })[] {
  const { buttons, logo } = matchingColours(fabric)
  if (!buttons.length) return []
  const base = buttons[0].hex
  const second = buttons[1] ?? buttons[0]
  return [
    {
      button: base, finish: 'matte', thread: base, logo: logo[0].hex,
      reason: 'Tone-on-tone: buttons and stitching blend into the fabric.',
    },
    {
      button: second.hex, finish: 'glossy', thread: second.hex, logo: (logo[1] ?? logo[0]).hex,
      reason: `${second.why}.`,
    },
    {
      button: '#f2eee4', finish: 'pearl', thread: base, logo: logo[0].hex,
      reason: 'A classic pearl shirt button with quiet stitching.',
    },
  ]
}

/** The trims in a look. The thread also stitches the pockets, if there are any. */
export function withLook(trims: Trims, look: Look): Trims {
  return {
    ...trims,
    buttonColour: look.button,
    buttonFinish: look.finish,
    buttonThread: look.thread,
    topstitch: trims.pockets ? look.thread : trims.topstitch,
  }
}

/**
 * A logo's colour changes with its main (largest) colour made `to`. Its other
 * colours are left as they are.
 */
export function withMainColour(swaps: ColourSwap[], logo: ColourShare[], to: string): ColourSwap[] {
  const main = logo[0]
  if (!main) return swaps
  const from = toHex(main.rgb)
  const others = swaps.filter(s => s.from !== from)
  // already that colour: nothing to change
  return difference(main.rgb, fromHex(to)) < SAME ? others : [...others, { from, to }].slice(-8)
}
