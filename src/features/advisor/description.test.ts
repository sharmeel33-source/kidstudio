import { describe, expect, it } from 'vitest'
import { DEFAULT_TRIMS } from '@/features/garments/boys-shirt/trims'
import { allowedWords, cleanHashtags, cleanPattern, supported, withoutClaims } from './claims'
import {
  builtInDescription, builtInHashtags, checkedAnswer, brandHashtag, colourFamilies, descriptionFacts, fallbackMessage, isListy, lookOf, naturalHashtags, OPENINGS, singleButton,
  withHashtags, writingProblem,
} from './description'

const none = new Set<string>()

describe('claims filter', () => {
  it('drops sizes, ages, prices and measurements', () => {
    for (const sentence of [
      'Available in sizes 2 to 12.', 'Perfect for ages 3-10.', 'Only Rs 999!', 'Now on sale.',
      'The pocket is 12 cm wide.', 'Made in India.', 'Priced to please.',
    ]) expect(supported(sentence, none), sentence).toBe(false)
  })

  it('drops certifications, fibres and fabric qualities', () => {
    for (const sentence of [
      'Made from organic cotton.', 'Soft and breathable for all-day comfort.', 'Easy care and wrinkle-free.',
      'OEKO-TEX certified.', 'A lightweight poplin shirt.', 'Durable enough for play.',
    ]) expect(supported(sentence, none), sentence).toBe(false)
  })

  it('keeps plain description of the design', () => {
    expect(supported('A navy gingham shirt with a mandarin collar.', none)).toBe(true)
    expect(supported('Finished with an embroidered chest logo.', none)).toBe(true)
  })

  it('allows words that are in the facts', () => {
    const allowed = allowedWords({ brand: 'Kids4U', fabric: { composition: '100% Cotton' } })
    expect(supported('A Kids4U shirt in 100% cotton.', allowed)).toBe(true)
    expect(supported('A Kids4U shirt in soft cotton.', allowed)).toBe(false)
  })

  it('keeps the supported sentences only', () => {
    expect(withoutClaims('A smart shirt. Super soft. Long sleeves!', none)).toBe('A smart shirt. Long sleeves!')
  })

  it('cleans hashtags', () => {
    expect(cleanHashtags(['#BoysShirt', 'organiccotton', '#kids 4', 'size8', '#boysshirt', 'gingham'], none))
      .toEqual(['#boysshirt', '#gingham'])
    expect(cleanHashtags(['#cottonshirt'], allowedWords({ composition: 'cotton' }))).toEqual(['#cottonshirt'])
  })

  it('keeps a pattern description only when it describes the look', () => {
    expect(cleanPattern('Small green-and-cream gingham check.')).toBe('small green-and-cream gingham check')
    expect(cleanPattern('Soft cotton gingham')).toBeNull()
    expect(cleanPattern('2 cm stripes')).toBeNull()
    expect(cleanPattern('a very long description that goes on and on with far too many words in it')).toBeNull()
    expect(cleanPattern(42)).toBeNull()
  })
})

describe('description facts and built-in text', () => {
  const facts = (changes: Partial<Parameters<typeof descriptionFacts>[0]> = {}) => descriptionFacts({
    brand: 'Little Loom',
    shirt: { sleeve: 'half', collar: 'mandarin' },
    trims: { ...DEFAULT_TRIMS, buttonColour: '#1f2a44', buttonFinish: 'pearl', pockets: 1, pocketStyle: 'flap', flapButton: true },
    fabric: { is_plain: false, composition: null, gsm: '  ' },
    pattern: 'small navy-and-white gingham check',
    colours: ['Navy', 'Off-white'],
    buttonColour: 'Navy',
    placements: [{ method: 'embroidery', position: 'left_chest' }],
    ...changes,
  })

  it('sends only what the design says', () => {
    const f = facts()
    expect(f.brand).toBe('Little Loom')
    expect(f.pockets).toBe('one chest pocket with a flap and button')
    expect(f.fabric).toEqual({ plain: false, look: 'small navy-and-white gingham check', colour: 'navy' })
    expect(f.buttons).toEqual({ colour: 'navy', finish: 'pearl' })
    expect(f.logos).toEqual([{ method: 'embroidered', position: 'left chest' }])
    expect(JSON.stringify(f)).not.toMatch(/\d/)
  })

  it('leaves out an empty brand and an unchosen button colour', () => {
    const f = facts({ brand: '  ', buttonColour: null })
    expect(f.brand).toBeNull()
    expect(f.buttons).toBeNull()
    expect(builtInDescription(f).simple).not.toMatch(/Little Loom/)
  })

  it('writes an opening line, then the details woven in', () => {
    const { simple, premium } = builtInDescription(facts())
    expect(simple.split('. ')[0]).not.toMatch(/shirt in|sleeve|collar/)
    expect(simple).toContain('This Little Loom boys’ shirt comes in small navy-and-white gingham check, with half sleeves and a mandarin collar. It’s finished with one chest pocket with a flap and button, navy pearl buttons and an embroidered logo on the left chest.')
    expect(premium).toContain('Cut in small navy-and-white gingham check, this Little Loom boys’ shirt pairs a mandarin collar with half sleeves. Refined details include')
    expect(builtInDescription(facts())).toEqual({ simple, premium }) // always the same for one design
  })

  it('names the brand in the text itself, not only in hashtags', () => {
    const { simple, premium } = builtInDescription(facts())
    expect(simple).toContain('Little Loom')
    expect(premium).toContain('Little Loom')
  })

  it('describes the cloth with at most two colour words', () => {
    expect(colourFamilies(['Grey', 'Mid grey', 'Light grey', 'Pale grey 2'])).toEqual(['grey'])
    expect(lookOf(false, null, ['Grey', 'Mid grey', 'Light grey'])).toBe('tonal grey pattern')
    expect(lookOf(false, null, ['Beige', 'Light grey', 'Grey'])).toBe('beige-and-grey pattern')
    expect(lookOf(true, null, ['Sky blue', 'White'])).toBe('plain sky blue')
    // the pattern words win, so the colours never contradict them
    expect(lookOf(false, 'muted beige-and-grey abstract print', ['Navy'])).toBe('muted beige-and-grey abstract print')
    const plain = facts({ fabric: { is_plain: true, composition: null, gsm: null }, colours: ['Sky blue'] })
    expect(builtInDescription(plain).simple).toContain('comes in plain sky blue,')
  })

  it('has no claims in any built-in opening line', () => {
    for (const line of [...OPENINGS.simple, ...OPENINGS.premium]) expect(supported(line, none), line).toBe(true)
  })

  it('makes hashtags from the facts', () => {
    expect(builtInHashtags(facts())).toEqual([
      '#littleloom', '#boysshirt', '#boyswear', '#kidswear', '#kidsfashion', '#gingham', '#navyshirt', '#embroidered',
    ])
  })

  it('checks the AI answer again, falling back per tone', () => {
    const checked = checkedAnswer({
      simple: 'Super soft cotton. Sizes 2-10.',
      premium: 'A refined gingham shirt from Little Loom. Breathable all day.',
      hashtags: ['#organic', '#ginghamshirt'],
    }, facts())
    expect(checked.fallback).toEqual([{ tone: 'simple', problem: 'claims' }])
    expect(checked.simple).toBe(builtInDescription(facts()).simple)
    expect(checked.premium).toBe('A refined gingham shirt from Little Loom.')
    expect(checked.hashtags).toEqual(['#littleloom', '#ginghamshirt'])
  })

  it('replaces an AI text that leaves out the brand', () => {
    const checked = checkedAnswer({ simple: 'A smart gingham shirt.', premium: 'A Little Loom shirt.', hashtags: [] }, facts())
    expect(checked.fallback).toEqual([{ tone: 'simple', problem: 'brand' }])
    expect(writingProblem('A smart gingham shirt.', 'Little Loom')).toBe('brand')
    expect(writingProblem('A smart gingham shirt.', null)).toBeNull()
  })

  it('never writes one sentence listing four or more features with commas', () => {
    const spec = 'Discover timeless style with this exquisite piece. It showcases a black and beige abstract line print, a regular collar, long sleeves, one chest pocket, matte charcoal buttons, and a custom embroidered logo.'
    expect(isListy('It has a print, a regular collar, long sleeves and one chest pocket.')).toBe(true)
    expect(isListy('Cut in beige check, this shirt pairs a mandarin collar with half sleeves.')).toBe(false)
    expect(isListy('With half sleeves, a mandarin collar and navy buttons.')).toBe(false)
    expect(writingProblem(spec, null)).toBe('list')

    // the AI's spec list is replaced, in both tones
    const checked = checkedAnswer({ simple: spec, premium: spec, hashtags: [] }, facts({ brand: null }))
    expect(checked.fallback).toEqual([{ tone: 'simple', problem: 'list' }, { tone: 'premium', problem: 'list' }])

    // and no built-in text ever lists, whatever the design has
    for (const brand of [null, 'Little Loom']) {
      for (const pockets of [0, 1, 2] as const) {
        for (const buttonColour of [null, 'Navy']) {
          for (const placements of [[], [{ method: 'embroidery' as const, position: 'left_chest' as const }]]) {
            const f = facts({ brand, buttonColour, placements, trims: { ...DEFAULT_TRIMS, pockets, pocketStyle: 'flap', flapButton: true } })
            for (const text of Object.values(builtInDescription(f))) {
              expect(text.split(/(?<=[.!?])\s+/).filter(isListy), text).toEqual([])
              expect(writingProblem(text, f.brand), text).toBeNull()
            }
          }
        }
      }
    }
  })

  it('always speaks of the buttons in the plural', () => {
    expect(singleButton('A button fastens the shirt.')).toBe(true)
    expect(singleButton('Finished with a single charcoal button.')).toBe(true)
    expect(singleButton('Matte charcoal buttons fasten the front.')).toBe(false)
    expect(singleButton('One chest pocket with a flap and a button.')).toBe(false)
    expect(singleButton('A neat button placket runs down the front.')).toBe(false)
    expect(writingProblem('Meet his new shirt. A button fastens it.', null)).toBe('button')
  })

  it('keeps the brand hashtag whatever its length, spaces removed', () => {
    const long = facts({ brand: 'The Little Loom Kidswear Company' })
    expect(builtInHashtags(long)[0]).toBe('#thelittleloomkidswearcompany')
    const checked = checkedAnswer({ simple: 'A The Little Loom Kidswear Company shirt.', premium: 'The Little Loom Kidswear Company.', hashtags: ['#gingham'] }, long)
    expect(checked.hashtags).toEqual(['#thelittleloomkidswearcompany', '#gingham'])
    expect(brandHashtag('Little Loom & Co.')).toBe('#littleloomco')
    expect(brandHashtag(null)).toBeNull()
  })

  it('keeps hashtags short and natural', () => {
    expect(naturalHashtags(['#abstractprint', '#boysshirt', '#onechestpocket', '#beigeandgreyabstractlineprint', '#twopockets']))
      .toEqual(['#abstractprint', '#boysshirt'])
    const checked = checkedAnswer({
      simple: 'Meet his new Little Loom shirt.', premium: 'A Little Loom classic.',
      hashtags: ['#onechestpocket', '#smallnavyandwhiteginghamcheck', '#gingham', '#kidsfashion'],
    }, facts())
    expect(checked.hashtags).toEqual(['#littleloom', '#gingham', '#kidsfashion'])
    for (const tag of builtInHashtags(facts())) expect(tag.length - 1).toBeLessThanOrEqual(20)
  })

  it('says which tone was replaced, and why, in plain words', () => {
    const checked = checkedAnswer({
      simple: 'Meet his new Little Loom shirt.',
      premium: 'Super soft and breathable.',
      hashtags: [],
    }, facts())
    expect(fallbackMessage(checked.fallback)).toBe(
      'The AI’s Premium text was replaced with the built-in one because every sentence made a claim your design details do not support.')
    // the function blanked it and said why
    const told = checkedAnswer({ simple: '', premium: 'A Little Loom shirt.', hashtags: [], problems: { simple: 'list' } }, facts())
    expect(fallbackMessage(told.fallback)).toBe(
      'The AI’s Simple text was replaced with the built-in one because it listed the features in one long sentence.')
    expect(fallbackMessage([])).toBeNull()
  })

  it('adds hashtags only when switched on', () => {
    expect(withHashtags('Text.', ['#a1', '#b'], true)).toBe('Text.\n\n#a1 #b')
    expect(withHashtags('Text.', ['#a1'], false)).toBe('Text.')
  })
})
