/** Colour maths for the advisor. Screen colours only, never thread or ink codes. */
import type { Rgb } from '@/features/logos/effects/analyse'

export interface ColourShare {
  rgb: Rgb
  /** share of the picture, 0–1 */
  share: number
}

export function toHex(rgb: Rgb): string {
  return `#${rgb.map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`
}

export function fromHex(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** CIE Lab, so that distances roughly match what the eye sees. */
function lab([r, g, b]: Rgb): [number, number, number] {
  const linear = (v: number) => {
    const s = v / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  const [lr, lg, lb] = [linear(r), linear(g), linear(b)]
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  const x = f((0.4124 * lr + 0.3576 * lg + 0.1805 * lb) / 0.95047)
  const y = f(0.2126 * lr + 0.7152 * lg + 0.0722 * lb)
  const z = f((0.0193 * lr + 0.1192 * lg + 0.9505 * lb) / 1.08883)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}

/** How different two colours look: 0 = the same, about 100 = black and white. */
export function difference(a: Rgb, b: Rgb): number {
  const p = lab(a)
  const q = lab(b)
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])
}

const NAMES: [string, string][] = [
  ['White', '#ffffff'], ['Off-white', '#f2eee4'], ['Cream', '#eee0c0'], ['Beige', '#cdb895'],
  ['Light grey', '#c4c4c4'], ['Grey', '#838383'], ['Charcoal', '#3d3d3f'], ['Black', '#151515'],
  ['Navy', '#1f2a4a'], ['Blue', '#2f62b5'], ['Sky blue', '#8cb8e0'], ['Teal', '#1f7f80'],
  ['Dark green', '#24503a'], ['Green', '#4c9a52'], ['Mint', '#b4dcc4'], ['Olive', '#77753a'],
  ['Mustard', '#cf9b2c'], ['Yellow', '#f0d440'], ['Orange', '#dd7a2f'], ['Red', '#b8322c'],
  ['Maroon', '#6e2230'], ['Pink', '#e79ab0'], ['Purple', '#6d4a8c'], ['Brown', '#6f4a31'],
]

/** The nearest everyday name for a colour. */
export function colourName(rgb: Rgb): string {
  let best = NAMES[0]
  for (const entry of NAMES) {
    if (difference(rgb, fromHex(entry[1])) < difference(rgb, fromHex(best[1]))) best = entry
  }
  return best[0]
}

const lightness = (rgb: Rgb) => difference(rgb, [0, 0, 0])

const lower = (name: string) => name.charAt(0).toLowerCase() + name.slice(1)
const rest = (name: string) => name.slice(name.indexOf(' ') + 1)

function lighterName(name: string): string {
  if (name.startsWith('Light ')) return `Pale ${rest(name)}`
  if (name.startsWith('Dark ')) return `Mid ${rest(name)}`
  return `Light ${lower(name)}`
}

function darkerName(name: string): string {
  if (name.startsWith('Dark ')) return `Deep ${rest(name)}`
  if (name.startsWith('Light ')) return `Mid ${rest(name)}`
  return `Dark ${lower(name)}`
}

/**
 * Names for a set of colours shown together, each one different. When two share
 * a name, the one nearest that name keeps it and the others become lighter or
 * darker versions ("Light grey" and "Pale grey", "Charcoal" and "Dark charcoal").
 */
export function colourNames(colours: Rgb[]): string[] {
  const names = colours.map(colourName)
  const reference = new Map(NAMES)
  for (const name of new Set(names)) {
    const group = colours.map((rgb, i) => ({ rgb, i })).filter(({ i }) => names[i] === name)
    if (group.length < 2) continue
    const ref = fromHex(reference.get(name)!)
    const keeper = group.reduce((a, b) => (difference(b.rgb, ref) < difference(a.rgb, ref) ? b : a))
    for (const { rgb, i } of group) {
      if (i !== keeper.i) names[i] = lightness(rgb) > lightness(keeper.rgb) ? lighterName(name) : darkerName(name)
    }
  }
  // still the same (three or more close shades): number them
  const seen = new Map<string, number>()
  return names.map(name => {
    const count = (seen.get(name) ?? 0) + 1
    seen.set(name, count)
    return count > 1 ? `${name} ${count}` : name
  })
}
