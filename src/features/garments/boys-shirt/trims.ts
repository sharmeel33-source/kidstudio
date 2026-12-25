/**
 * Buttons, pockets and stitching of the boys' shirt. Pure data and functions.
 *
 * Colours are screen colours, not supplier codes. The pocket's size and position
 * live only in the 3D model, as an example: no pocket measurement is stored.
 */
import { visibleParts, type ShirtSelection } from './config'
import { EXAMPLE_POCKET, type PocketSpec } from './pocket'

export const POCKET_COUNTS = [0, 1, 2] as const
export type PocketCount = (typeof POCKET_COUNTS)[number]
export const POCKET_COUNT_LABELS: Record<PocketCount, string> = { 0: 'None', 1: 'One, left chest', 2: 'Two, both chests' }

export const POCKET_STYLES = ['plain', 'flap'] as const
export type PocketStyle = (typeof POCKET_STYLES)[number]
export const POCKET_STYLE_LABELS: Record<PocketStyle, string> = { plain: 'Plain', flap: 'Flap' }

export const FINISHES = ['matte', 'glossy', 'pearl', 'wood', 'metal'] as const
export type Finish = (typeof FINISHES)[number]
export const FINISH_LABELS: Record<Finish, string> = {
  matte: 'Matte', glossy: 'Glossy', pearl: 'Pearl', wood: 'Wood', metal: 'Metal',
}

export const BUTTON_SWATCHES = [
  { name: 'White', hex: '#f4f2ec' },
  { name: 'Black', hex: '#1f1e1d' },
  { name: 'Navy', hex: '#1f2a44' },
  { name: 'Cream', hex: '#eee0c0' },
  { name: 'Brown', hex: '#6b4a33' },
]

/** The colour of the 3D model's own buttons. */
export const MODEL_BUTTON_HEX = '#30333a'

export interface Trims {
  pockets: PocketCount
  pocketStyle: PocketStyle
  flapButton: boolean
  /** preview only — not a factory spec; mm of the pattern */
  pocketSize: PocketSpec
  /** null = the model's own buttons */
  buttonColour: string | null
  buttonFinish: Finish
  /** null = picked to suit the button */
  buttonThread: string | null
  /** null = the fabric's main colour, a little darker */
  topstitch: string | null
  /** buttons on the whole shirt, as agreed with the factory; typed by the owner, NEVER counted from the 3D model. null = to be confirmed */
  buttonCount: number | null
}

export const BUTTON_COUNT_LIMITS = { min: 1, max: 40 }

export const DEFAULT_TRIMS: Trims = {
  pockets: 0,
  pocketStyle: 'plain',
  flapButton: false,
  pocketSize: EXAMPLE_POCKET,
  buttonColour: null,
  buttonFinish: 'matte',
  buttonThread: null,
  topstitch: null,
  buttonCount: null,
}

export type Side = 'left' | 'right'

/** One pocket is on the wearer's left. */
export const pocketSides = (count: PocketCount): Side[] => (['left', 'right'] as const).slice(0, count)

/** Parts of the model used by the chosen pockets; the pockets themselves are drawn by the app. */
export function pocketParts({ pockets, pocketStyle, flapButton }: Trims): string[] {
  return pocketStyle === 'flap' && flapButton ? pocketSides(pockets).map(side => `buttons_flap_${side}`) : []
}

/** Every part of the model to show, including the stitches on each button. */
export function shownParts(shirt: ShirtSelection, trims: Trims): string[] {
  const parts = [...visibleParts(shirt), ...pocketParts(trims)]
  return [...parts, ...parts.filter(p => p.startsWith('buttons_')).map(p => p.replace('buttons_', 'thread_'))]
}

type Rgb = [number, number, number]

const parse = (hex: string): Rgb => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as Rgb
const write = (rgb: number[]) =>
  `#${rgb.map(v => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`
const brightness = (hex: string) => {
  const [r, g, b] = parse(hex)
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255
}

/** Default topstitching: the fabric's main colour, slightly darker. */
export const topstitchFor = (fabricHex: string) => write(parse(fabricHex).map(v => v * 0.75))

/** Default button thread: a shade away from the button so it can be seen. */
export const buttonThreadFor = (buttonHex: string) =>
  write(parse(buttonHex).map(v => (brightness(buttonHex) > 0.5 ? v * 0.7 : v + (255 - v) * 0.35)))

/** How strongly to light the pocket edges: shadows alone vanish on dark cloth. */
export const edgeLightFor = (fabricHex: string) =>
  Math.min(1, Math.max(0, (0.55 - brightness(fabricHex)) / 0.35)) * 0.45

export function pocketSummary({ pockets, pocketStyle, flapButton }: Trims): string {
  if (!pockets) return 'no pockets'
  const flap = pocketStyle === 'flap' ? `flap${flapButton ? ' with button' : ''}` : 'plain'
  return `${pockets === 1 ? 'one chest pocket' : 'two chest pockets'}, ${flap}`
}

export interface TrimItem {
  item: string
  detail: string
  /** null = to be confirmed with the factory; never counted from the 3D model */
  quantity: number | null
}

/** The trims for a bill of materials. */
export function trimList(trims: Trims): TrimItem[] {
  const colour = trims.buttonColour ?? 'original preview colour'
  const items: TrimItem[] = [
    { item: 'Buttons', detail: `${FINISH_LABELS[trims.buttonFinish]}, ${colour}`, quantity: trims.buttonCount },
    { item: 'Button thread', detail: trims.buttonThread ?? 'to suit the buttons', quantity: null },
  ]
  if (trims.pockets) {
    items.push(
      { item: 'Chest pocket', detail: POCKET_STYLE_LABELS[trims.pocketStyle], quantity: trims.pockets },
      { item: 'Pocket topstitching thread', detail: trims.topstitch ?? 'to match the fabric, slightly darker', quantity: null },
    )
    if (trims.pocketStyle === 'flap' && trims.flapButton) {
      items.push({ item: 'Flap button', detail: 'Same as the other buttons', quantity: trims.pockets })
    }
  }
  return items
}
