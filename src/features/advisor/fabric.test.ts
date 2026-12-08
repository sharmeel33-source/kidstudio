import { describe, expect, it } from 'vitest'
import { DEFAULT_TRIMS } from '@/features/garments/boys-shirt/trims'
import type { Fabric } from '@/types/database'
import { fromHex, type ColourShare } from './colour'
import { SHORTLIST, patternSize, ruleStyle, shortlist, withStyle } from './fabric'

const share = (hex: string, amount = 1): ColourShare => ({ rgb: fromHex(hex), share: amount })
const busy = [share('#1f2a4a', 0.4), share('#f2eee4', 0.35), share('#b8322c', 0.25)]
const navy = { plain: true, colours: [share('#1f2a4a')] }

const fabric = (changes: Partial<Fabric>) => ({
  is_plain: false, repeat_width_cm: null, repeat_height_cm: null,
  crop_width_cm: null, crop_height_cm: null, repeats_x: null, repeats_y: null,
  ...changes,
}) as Fabric

describe('fabric advisor rules', () => {
  it('keeps a busy pattern simple', () => {
    expect(ruleStyle(busy, false).pocket).toBe('none')
    expect(ruleStyle(navy.colours, true).pocket).toBe('one_flap')
  })

  it('changes the style but keeps the colours of the trims', () => {
    const trims = { ...DEFAULT_TRIMS, buttonColour: '#112233' }
    const next = withStyle(trims, { sleeve: 'half', collar: 'mandarin', pocket: 'two_flap' })
    expect(next.shirt).toEqual({ sleeve: 'half', collar: 'mandarin' })
    expect(next.trims).toMatchObject({ pockets: 2, pocketStyle: 'flap', buttonColour: '#112233' })
  })

  it('shows the AI the most promising fabrics first, and no more than five', () => {
    const others = [
      { id: 'other-check', plain: false, colours: busy },
      ...['a', 'b', 'c', 'd'].map(id => ({ id, plain: true, colours: [share('#dd7a2f')] })),
      { id: 'navy', ...navy },
    ]
    const found = shortlist({ plain: false, colours: busy }, others)
    expect(found).toHaveLength(SHORTLIST)
    expect(found[0]).toBe('navy')
    expect(found).not.toContain('other-check')
  })

  it('describes the pattern size only when it was measured', () => {
    // size step skipped: the repeats are counted but have no real size
    expect(patternSize(fabric({ repeats_x: 4, repeats_y: 4 }))).toBeNull()
    expect(patternSize(fabric({
      repeat_width_cm: 1, repeat_height_cm: 1, crop_width_cm: 4, crop_height_cm: 4, repeats_x: 4, repeats_y: 4,
    }))).toBe('small')
  })
})
