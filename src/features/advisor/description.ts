/**
 * Product description writer: the facts about a design, and the built-in
 * descriptions used without the AI. Pure functions only.
 *
 * Only what the design's data says is described. Never sizes, prices, ages,
 * measurements, certifications or fabric qualities that are not in the data.
 */
import { z } from 'zod'
import type { ShirtSelection } from '@/features/garments/boys-shirt/config'
import { POSITION_LABELS } from '@/features/garments/boys-shirt/placement'
import { FINISH_LABELS, type Trims } from '@/features/garments/boys-shirt/trims'
import type { Method, Placement } from '@/features/designs/placement/schema'
import { allowedWords, cleanHashtags, withoutClaims } from './claims'

export const TONES = ['simple', 'premium'] as const
export type Tone = (typeof TONES)[number]
export const TONE_LABELS: Record<Tone, string> = { simple: 'Simple', premium: 'Premium' }

export const MAX_DESCRIPTION = 2200 // Instagram's caption limit

const SLEEVE_WORDS: Record<ShirtSelection['sleeve'], string> = {
  full: 'long sleeves',
  threequarter: 'three-quarter sleeves',
  half: 'half sleeves',
}

const METHOD_WORDS: Record<Method, { made: string; tag: string }> = {
  embroidery: { made: 'embroidered', tag: 'embroidered' },
  screen_print: { made: 'printed', tag: 'printedshirt' },
  heat_transfer: { made: 'printed', tag: 'printedshirt' },
  woven_patch: { made: 'woven patch', tag: 'patchdetail' },
}

export interface DescriptionFacts {
  /** null = leave the brand out */
  brand: string | null
  garment: string
  sleeves: string
  collar: string
  fabric: {
    plain: boolean
    /**
     * How the cloth looks, as one phrase with at most two colour words: the
     * pattern words if known ("small navy gingham check"), else "plain sky
     * blue" or "beige-and-grey pattern". Never a list of shades.
     */
    look: string | null
    /** the main colour family, for a hashtag */
    colour: string | null
    /** only when filled in on the fabric */
    composition?: string
    gsm?: string
  } | null
  pockets: string
  /** null = no button colour chosen yet */
  buttons: { colour: string; finish: string } | null
  logos: { method: string | null; position: string }[]
}

export function descriptionFacts(input: {
  brand: string | null
  shirt: ShirtSelection
  trims: Trims
  fabric: { is_plain: boolean; composition: string | null; gsm: string | null } | null
  pattern: string | null
  colours: string[]
  buttonColour: string | null
  placements: Pick<Placement, 'method' | 'position'>[]
}): DescriptionFacts {
  const { brand, shirt, trims, fabric, pattern, colours, buttonColour, placements } = input
  const { pockets, pocketStyle, flapButton } = trims
  return {
    brand: brand?.trim() || null,
    garment: 'boys’ shirt',
    sleeves: SLEEVE_WORDS[shirt.sleeve],
    collar: `${shirt.collar} collar`,
    fabric: fabric && {
      plain: fabric.is_plain,
      look: lookOf(fabric.is_plain, fabric.is_plain ? null : pattern, colours),
      colour: colourFamilies(colours)[0] ?? null,
      ...(fabric.composition?.trim() && { composition: fabric.composition.trim() }),
      ...(fabric.gsm?.trim() && { gsm: fabric.gsm.trim() }),
    },
    pockets: !pockets ? 'no pockets'
      : `${pockets === 1 ? 'one chest pocket' : 'two chest pockets'}${pocketStyle === 'flap'
        ? ` with ${pockets === 1 ? 'a flap' : 'flaps'}${flapButton ? ' and button' : ''}` : ''}`,
    buttons: buttonColour ? { colour: buttonColour.toLowerCase(), finish: FINISH_LABELS[trims.buttonFinish].toLowerCase() } : null,
    logos: placements
      .filter(p => p.position !== 'custom' || p.method)
      .map(p => ({
        method: p.method && METHOD_WORDS[p.method].made,
        position: p.position === 'custom' ? 'custom' : POSITION_LABELS[p.position].toLowerCase(),
      })),
  }
}

/** "Light grey", "Mid grey 2" → "grey": shades of one colour count once. */
const family = (name: string) =>
  name.toLowerCase().replace(/\s+\d+$/, '').replace(/^(?:(?:very|light|pale|dark|mid|deep)\s+)+/, '')

/** The distinct colour families, biggest share first. */
export function colourFamilies(names: string[]): string[] {
  return [...new Set(names.map(family).filter(Boolean))]
}

/** One phrase for the cloth, with no more than two colour words. */
export function lookOf(plain: boolean, pattern: string | null, colours: string[]): string | null {
  if (pattern) return pattern
  if (!colours.length) return null
  if (plain) return `plain ${colours[0].toLowerCase().replace(/\s+\d+$/, '')}`
  const [first, second] = colourFamilies(colours)
  return second ? `${first}-and-${second} pattern` : `tonal ${first} pattern`
}

const and = (items: string[]) =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`

/** A steady choice: the same design always gets the same opening line. */
const pick = <T,>(options: readonly T[], seed: string) =>
  options[[...seed].reduce((sum, c) => sum + c.charCodeAt(0), 0) % options.length]

export const OPENINGS: Record<Tone, readonly string[]> = {
  simple: ['Meet his new favourite shirt.', 'Smart looks, made easy.', 'Ready for every little adventure.'],
  premium: ['Quiet elegance, in miniature.', 'Effortless polish, made small.', 'A modern classic, made for him.'],
}

function logoLine(facts: DescriptionFacts, premium: boolean): string | null {
  const logo = facts.logos.find(l => l.position !== 'custom') ?? facts.logos[0]
  if (!logo) return null
  const who = facts.brand ? `${facts.brand} logo` : 'logo'
  const where = logo.position === 'custom' ? '' : ` on the ${logo.position}`
  const thing = logo.method === 'woven patch' ? `woven ${who} patch` : `${logo.method ? `${logo.method} ` : ''}${who}`
  const article = /^[aeiou]/i.test(thing) ? 'An' : 'A'
  return premium
    ? `${article} ${thing}${where} adds a signature finish.`
    : `${article} ${thing}${where} completes the look.`
}

/** The built-in descriptions: an opening line, then the details woven in. */
export function builtInDescription(facts: DescriptionFacts): Record<Tone, string> {
  const look = facts.fabric?.look ?? null
  const shirt = `${facts.brand ? `${facts.brand} ` : ''}${facts.garment}`
  const pockets = facts.pockets === 'no pockets' ? null : facts.pockets
  const buttons = facts.buttons && `${facts.buttons.colour} ${facts.buttons.finish} buttons`
  const seed = JSON.stringify(facts)

  const simple = [
    pick(OPENINGS.simple, seed),
    `This ${shirt}${look ? ` comes in ${look}` : ''}, with ${and([
      facts.sleeves, `a ${facts.collar}`, ...(pockets ? [pockets] : []), ...(buttons ? [buttons] : []),
    ])}.`,
    logoLine(facts, false),
  ]
  const premium = [
    pick(OPENINGS.premium, seed),
    `${look ? `Cut in ${look}, this` : 'This'} ${shirt} pairs a ${facts.collar} with ${facts.sleeves}${
      pockets ? ` and ${pockets}` : ''}${buttons ? `, fastened with ${buttons}` : ''}.`,
    logoLine(facts, true),
  ]
  const allowed = allowedWords(facts)
  const tidy = (lines: (string | null)[]) => withoutClaims(lines.filter(Boolean).join(' '), allowed)
  return { simple: tidy(simple), premium: tidy(premium) }
}

/** Hashtags from the facts alone. */
export function builtInHashtags(facts: DescriptionFacts): string[] {
  const words = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '')
  const tags = ['boysshirt', 'boyswear', 'kidswear', 'kidsfashion']
  if (facts.brand && words(facts.brand)) tags.unshift(words(facts.brand))
  const pattern = facts.fabric?.look?.toLowerCase() ?? ''
  for (const kind of ['gingham', 'check', 'stripe', 'plaid', 'tartan', 'floral', 'print']) {
    if (pattern.includes(kind)) { tags.push(kind === 'print' ? 'printedshirt' : `${kind}shirt`); break }
  }
  const main = facts.fabric?.colour
  if (main) tags.push(`${words(main)}shirt`)
  const method = facts.logos.find(l => l.method)?.method
  const methodTag = Object.values(METHOD_WORDS).find(m => m.made === method)?.tag
  if (methodTag) tags.push(methodTag)
  return cleanHashtags(tags, allowedWords(facts))
}

export const descriptionAnswerSchema = z.object({
  simple: z.string(),
  premium: z.string(),
  hashtags: z.array(z.string()),
})
export type DescriptionAnswer = z.infer<typeof descriptionAnswerSchema>

/**
 * The AI's answer, checked again in the app. A tone with nothing left after the
 * checks gets the built-in text instead.
 */
export function checkedAnswer(answer: DescriptionAnswer, facts: DescriptionFacts): DescriptionAnswer & { fallback: Tone[] } {
  const allowed = allowedWords(facts)
  const builtIn = builtInDescription(facts)
  const fallback: Tone[] = []
  const tone = (t: Tone) => {
    const kept = withoutClaims(answer[t], allowed).slice(0, 600)
    if (kept) return kept
    fallback.push(t)
    return builtIn[t]
  }
  const hashtags = cleanHashtags(answer.hashtags, allowed)
  return {
    simple: tone('simple'),
    premium: tone('premium'),
    hashtags: hashtags.length ? hashtags : builtInHashtags(facts),
    fallback,
  }
}

/** The text that goes in the box: the description, then the hashtags. */
export const withHashtags = (text: string, hashtags: string[], on: boolean) =>
  on && hashtags.length ? `${text}\n\n${hashtags.join(' ')}` : text
