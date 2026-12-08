/** A fabric's main colours, and colours that go with them. No AI involved. */
import { reduceColours } from '@/features/logos/effects/analyse'
import { colourName, difference, fromHex, toHex, type ColourShare } from './colour'

const FABRIC_COLOURS = 5

/** The main colours of RGBA pixels, largest first. */
export function mainColours(rgba: Uint8ClampedArray, count = FABRIC_COLOURS): ColourShare[] {
  const { labels, palette } = reduceColours(rgba, count)
  const pixels = palette.map(() => 0)
  let total = 0
  for (const label of labels) {
    if (label < 0) continue
    pixels[label]++
    total++
  }
  return palette
    .map((rgb, i) => ({ rgb, share: total ? pixels[i] / total : 0 }))
    .sort((a, b) => b.share - a.share)
}

/** Everyday trim and logo colours to choose from. Not a supplier's shade card. */
export const CANDIDATES = [
  '#f7f5f0', '#eee0c0', '#1f1e1d', '#1f2a44', '#6b4a33',
  '#a8342f', '#2f5d43', '#7fa8d1', '#cf9b2c',
]

/** How well a colour stands out from the whole fabric. */
function standsOut(hex: string, fabric: ColourShare[]): number {
  const rgb = fromHex(hex)
  return fabric.reduce((sum, f) => sum + f.share * Math.min(60, difference(rgb, f.rgb)), 0)
}

export interface Suggestion {
  hex: string
  name: string
  why: string
}

export interface Matches {
  thread: Suggestion[]
  buttons: Suggestion[]
  logo: Suggestion[]
}

export function matchingColours(fabric: ColourShare[]): Matches {
  if (!fabric.length) return { thread: [], buttons: [], logo: [] }
  const hexOf = (c: ColourShare) => toHex(c.rgb)
  const suggestion = (hex: string, why: string): Suggestion => ({ hex, name: colourName(fromHex(hex)), why })

  const base = fabric[0]
  // the pattern colour that differs most from the background colour
  const accent = fabric.slice(1)
    .filter(c => c.share >= 0.05 && difference(c.rgb, base.rgb) > 20)
    .sort((a, b) => difference(b.rgb, base.rgb) - difference(a.rgb, base.rgb))[0]
  const ranked = [...CANDIDATES].sort((a, b) => standsOut(b, fabric) - standsOut(a, fabric))
  const neutrals = ranked.filter(hex => CANDIDATES.indexOf(hex) < 5)

  const unique = (list: Suggestion[]) =>
    list.filter((s, i) => list.findIndex(o => o.name === s.name) === i)

  return {
    thread: unique([
      suggestion(hexOf(base), 'Tone-on-tone: stitching blends in'),
      ...(accent ? [suggestion(hexOf(accent), 'Picks up a pattern colour')] : []),
      suggestion(neutrals[0], 'Contrast stitching'),
    ]),
    buttons: unique([
      suggestion(hexOf(base), 'Matches the fabric'),
      ...(accent ? [suggestion(hexOf(accent), 'Picks up a pattern colour')] : []),
      suggestion(neutrals[0], 'Classic contrast'),
      suggestion('#f2eee4', 'Classic shirt button'),
    ]),
    logo: unique(ranked.slice(0, 4).map(hex => suggestion(hex, 'Shows up well'))).slice(0, 3),
  }
}
