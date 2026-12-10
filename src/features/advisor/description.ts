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

/** "an embroidered logo on the left chest", "a woven logo patch on the back yoke". */
function logoPhrase(facts: DescriptionFacts): string | null {
  const logo = facts.logos.find(l => l.position !== 'custom') ?? facts.logos[0]
  if (!logo) return null
  const where = logo.position === 'custom' ? '' : ` on the ${logo.position}`
  const thing = logo.method === 'woven patch' ? 'woven logo patch' : `${logo.method ? `${logo.method} ` : ''}logo`
  return `${/^[aeiou]/i.test(thing) ? 'an' : 'a'} ${thing}${where}`
}

/**
 * The built-in descriptions: an opening line, then the details woven into short
 * sentences with no more than three details each.
 */
export function builtInDescription(facts: DescriptionFacts): Record<Tone, string> {
  const look = facts.fabric?.look ?? null
  const shirt = `${facts.brand ? `${facts.brand} ` : ''}${facts.garment}`
  const logo = logoPhrase(facts)
  const details = and([
    ...(facts.pockets === 'no pockets' ? [] : [facts.pockets]),
    ...(facts.buttons ? [`${facts.buttons.colour} ${facts.buttons.finish} buttons`] : []),
    ...(logo ? [logo] : []),
  ])
  const seed = JSON.stringify(facts)

  const simple = [
    pick(OPENINGS.simple, seed),
    `This ${shirt}${look ? ` comes in ${look},` : ' comes'} with ${facts.sleeves} and a ${facts.collar}.`,
    details && `It’s finished with ${details}.`,
  ]
  const premium = [
    pick(OPENINGS.premium, seed),
    `${look ? `Cut in ${look}, this` : 'This'} ${shirt} pairs a ${facts.collar} with ${facts.sleeves}.`,
    details && `Refined details include ${details}.`,
  ]
  const allowed = allowedWords(facts)
  const tidy = (lines: (string | null | '')[]) => withoutClaims(lines.filter(Boolean).join(' '), allowed)
  return { simple: tidy(simple), premium: tidy(premium) }
}

/**
 * True if a sentence reads like a spec list: four or more details strung
 * together with commas ("a print, a collar, long sleeves, a pocket and…").
 * KEEP IN STEP with the copy in supabase/functions/ai-advisor/index.ts.
 */
export function isListy(sentence: string): boolean {
  const parts = sentence.split(',')
  const items = parts.length + (parts.length > 1 && /\band\b/.test(parts[parts.length - 1]) ? 1 : 0)
  return items >= 4
}

/**
 * True if a sentence talks about the shirt's buttons as one button ("a button
 * fastens the shirt"). A pocket flap's own button is fine.
 * KEEP IN STEP with the copy in supabase/functions/ai-advisor/index.ts.
 */
export function singleButton(sentence: string): boolean {
  if (/\bflaps?\b/i.test(sentence)) return false
  return /\b(?:a|an|one|single|the)\s+(?:[\w-]+\s+){0,2}button\b(?![s-]|\s*(?:placket|hole|down|stand))/i.test(sentence)
}

export const PROBLEMS = ['empty', 'claims', 'list', 'brand', 'button'] as const
export type Problem = (typeof PROBLEMS)[number]

/** Plain words for why a tone's AI text was replaced. */
export const PROBLEM_WORDS: Record<Problem, string> = {
  empty: 'the AI gave no text for it',
  claims: 'every sentence made a claim your design details do not support',
  list: 'it listed the features in one long sentence',
  brand: 'it left out your brand name',
  button: 'it spoke of a single button instead of the buttons',
}

/** Why a written description cannot be used as it is, or null if it reads well. */
export function writingProblem(text: string, brand: string | null): Problem | null {
  if (!text.trim()) return 'empty'
  const sentences = text.split(/(?<=[.!?])\s+/)
  if (sentences.some(isListy)) return 'list'
  if (brand && !text.toLowerCase().includes(brand.toLowerCase())) return 'brand'
  if (sentences.some(singleButton)) return 'button'
  return null
}

/** Hashtags in this many letters or fewer read naturally (#abstractprint). */
export const MAX_HASHTAG = 20

/**
 * Short, natural hashtags only: no long phrases, and no counts such as
 * #onechestpocket. Runs after the claims check.
 * KEEP IN STEP with the copy in supabase/functions/ai-advisor/index.ts.
 */
export const naturalHashtags = (tags: string[]) =>
  tags.filter(tag => tag.length - 1 <= MAX_HASHTAG && !/^#(?:one|two|three|four|single|double|pair)/.test(tag))

/**
 * The brand's own hashtag, whatever its length: letters and numbers only
 * ("Little Loom & Co." → #littleloomco). Null with no brand.
 */
export function brandHashtag(brand: string | null): string | null {
  const word = brand?.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '') ?? ''
  return word ? `#${word}` : null
}

/** The brand's hashtag first, then the others, each once. */
const withBrandTag = (tags: string[], brand: string | null) => {
  const own = brandHashtag(brand)
  return own ? [own, ...tags.filter(tag => tag !== own)] : tags
}

/** Hashtags from the facts alone. */
export function builtInHashtags(facts: DescriptionFacts): string[] {
  const words = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '')
  const tags = ['boysshirt', 'boyswear', 'kidswear', 'kidsfashion']
  const pattern = facts.fabric?.look?.toLowerCase() ?? ''
  const kinds: [string, string][] = [
    ['gingham', 'gingham'], ['check', 'checkshirt'], ['stripe', 'stripedshirt'], ['plaid', 'plaidshirt'],
    ['tartan', 'tartan'], ['floral', 'floralprint'], ['abstract', 'abstractprint'], ['print', 'printedshirt'],
  ]
  const kind = kinds.find(([word]) => pattern.includes(word))
  if (kind) tags.push(kind[1])
  const main = facts.fabric?.colour
  if (main) tags.push(`${words(main)}shirt`)
  const method = facts.logos.find(l => l.method)?.method
  const methodTag = Object.values(METHOD_WORDS).find(m => m.made === method)?.tag
  if (methodTag) tags.push(methodTag)
  return withBrandTag(naturalHashtags(cleanHashtags(tags, allowedWords(facts))), facts.brand)
}

export const descriptionAnswerSchema = z.object({
  simple: z.string(),
  premium: z.string(),
  hashtags: z.array(z.string()),
  /** why the function blanked a tone, if it did */
  problems: z.record(z.string(), z.string()).optional(),
})
export type DescriptionAnswer = z.infer<typeof descriptionAnswerSchema>

/**
 * The AI's answer, checked again in the app. A tone with nothing left after the
 * checks gets the built-in text instead.
 */
export function checkedAnswer(
  answer: DescriptionAnswer,
  facts: DescriptionFacts,
): Omit<DescriptionAnswer, 'problems'> & { fallback: { tone: Tone; problem: Problem }[] } {
  const allowed = allowedWords(facts)
  const builtIn = builtInDescription(facts)
  const fallback: { tone: Tone; problem: Problem }[] = []
  const tone = (t: Tone) => {
    const kept = withoutClaims(answer[t], allowed).slice(0, 600)
    let problem = writingProblem(kept, facts.brand)
    if (!problem) return kept
    if (problem === 'empty') {
      // the function's own reason, or: there was text, but all of it made claims
      const told = answer.problems?.[t]
      problem = PROBLEMS.find(p => p === told) ?? (answer[t].trim() ? 'claims' : 'empty')
    }
    fallback.push({ tone: t, problem })
    return builtIn[t]
  }
  const hashtags = withBrandTag(naturalHashtags(cleanHashtags(answer.hashtags, allowed)), facts.brand)
  return {
    simple: tone('simple'),
    premium: tone('premium'),
    hashtags: hashtags.some(tag => tag !== brandHashtag(facts.brand)) ? hashtags : builtInHashtags(facts),
    fallback,
  }
}

/** "The Premium text was replaced with the built-in one because it left out your brand name." */
export function fallbackMessage(fallback: { tone: Tone; problem: Problem }[]): string | null {
  if (!fallback.length) return null
  return fallback
    .map(({ tone, problem }) =>
      `The AI’s ${TONE_LABELS[tone]} text was replaced with the built-in one because ${PROBLEM_WORDS[problem]}.`)
    .join(' ')
}

/** The text that goes in the box: the description, then the hashtags. */
export const withHashtags = (text: string, hashtags: string[], on: boolean) =>
  on && hashtags.length ? `${text}\n\n${hashtags.join(' ')}` : text
