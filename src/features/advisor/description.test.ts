import { describe, expect, it } from 'vitest'
import { DEFAULT_TRIMS } from '@/features/garments/boys-shirt/trims'
import { allowedWords, cleanHashtags, cleanPattern, supported, withoutClaims } from './claims'
import { builtInDescription, builtInHashtags, checkedAnswer, descriptionFacts, withHashtags } from './description'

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
    expect(f.fabric).toEqual({ plain: false, pattern: 'small navy-and-white gingham check', colours: ['Navy', 'Off-white'] })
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

  it('writes both tones from the facts', () => {
    const { simple, premium } = builtInDescription(facts())
    expect(simple).toBe('Little Loom boys’ shirt in small navy-and-white gingham check. Half sleeves and a mandarin collar, with one chest pocket with a flap and button. Pearl navy buttons. With an embroidered Little Loom logo on the left chest.')
    expect(premium).toMatch(/^A smart boys’ shirt from Little Loom, cut in small navy-and-white gingham check\./)
  })

  it('describes plain fabric by its colour', () => {
    const f = facts({ fabric: { is_plain: true, composition: null, gsm: null }, colours: ['Sky blue'] })
    expect(f.fabric?.pattern).toBeNull()
    expect(builtInDescription(f).simple).toMatch(/in plain sky blue\./)
  })

  it('makes hashtags from the facts', () => {
    expect(builtInHashtags(facts())).toEqual([
      '#littleloom', '#boysshirt', '#boyswear', '#kidswear', '#kidsfashion', '#ginghamshirt', '#navyshirt', '#embroidered',
    ])
  })

  it('checks the AI answer again, falling back per tone', () => {
    const checked = checkedAnswer({
      simple: 'Super soft cotton. Sizes 2-10.',
      premium: 'A refined gingham shirt from Little Loom. Breathable all day.',
      hashtags: ['#organic', '#ginghamshirt'],
    }, facts())
    expect(checked.fallback).toEqual(['simple'])
    expect(checked.simple).toBe(builtInDescription(facts()).simple)
    expect(checked.premium).toBe('A refined gingham shirt from Little Loom.')
    expect(checked.hashtags).toEqual(['#ginghamshirt'])
  })

  it('adds hashtags only when switched on', () => {
    expect(withHashtags('Text.', ['#a1', '#b'], true)).toBe('Text.\n\n#a1 #b')
    expect(withHashtags('Text.', ['#a1'], false)).toBe('Text.')
  })
})
