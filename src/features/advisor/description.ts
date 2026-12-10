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
    /** what the pattern looks like, from the AI's look at the picture */
    pattern: string | null
    /** the main colours, biggest share first */
    colours: string[]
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
      pattern: fabric.is_plain ? null : pattern,
      colours: colours.slice(0, 3),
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

const and = (items: string[]) =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** "navy and white gingham check" or "plain sky blue". */
function cloth(facts: DescriptionFacts): string | null {
  const fabric = facts.fabric
  if (!fabric) return null
  if (fabric.pattern) return fabric.pattern
  const colours = and(fabric.colours.slice(0, fabric.plain ? 1 : 2).map(c => c.toLowerCase()))
  if (!colours) return null
  return fabric.plain ? `plain ${colours}` : `${colours} patterned fabric`
}

function logoLine(facts: DescriptionFacts, premium: boolean): string | null {
  const logo = facts.logos.find(l => l.position !== 'custom') ?? facts.logos[0]
  if (!logo) return null
  const who = facts.brand ? `${facts.brand} logo` : 'logo'
  const where = logo.position === 'custom' ? '' : ` on the ${logo.position}`
  if (logo.method === 'woven patch') return `${premium ? 'Finished with a' : 'A'} woven ${who} patch${where}.`
  return `${premium ? 'Finished with an' : 'With an'} ${logo.method ?? ''} ${who}${where}.`.replace(/\s+/g, ' ')
    .replace(/\ban ([^aeiou])/i, 'a $1')
}

/** The built-in descriptions: plain sentences from the facts alone. */
export function builtInDescription(facts: DescriptionFacts): Record<Tone, string> {
  const fabric = cloth(facts)
  const brand = facts.brand ? `${facts.brand} ` : ''
  const pockets = facts.pockets === 'no pockets' ? null : facts.pockets
  const buttons = facts.buttons && `${facts.buttons.finish} ${facts.buttons.colour} buttons`

  const simple = [
    `${capital(`${brand}${facts.garment}`)}${fabric ? ` in ${fabric}` : ''}.`,
    `${capital(facts.sleeves)} and a ${facts.collar}${pockets ? `, with ${pockets}` : ''}.`,
    buttons && `${capital(buttons)}.`,
    logoLine(facts, false),
  ]
  const premium = [
    `A smart ${facts.garment}${facts.brand ? ` from ${facts.brand}` : ''}${fabric ? `, cut in ${fabric}` : ''}.`,
    `Designed with ${facts.sleeves}, a ${facts.collar}${pockets ? ` and ${pockets}` : ''}.`,
    buttons && `Fastened with ${buttons}.`,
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
  const pattern = facts.fabric?.pattern?.toLowerCase() ?? ''
  for (const kind of ['gingham', 'check', 'stripe', 'plaid', 'tartan', 'floral', 'print']) {
    if (pattern.includes(kind)) { tags.push(kind === 'print' ? 'printedshirt' : `${kind}shirt`); break }
  }
  const main = facts.fabric?.colours[0]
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
