import { describe, expect, it } from 'vitest'
import { DEFAULT_TRIMS } from '@/features/garments/boys-shirt/trims'
import { fromHex, type ColourShare } from './colour'
import { colourChoices, ruleLooks, withLook, withMainColour } from './looks'

const share = (hex: string, amount = 1): ColourShare => ({ rgb: fromHex(hex), share: amount })
const fabric = [share('#1f2a4a', 0.7), share('#f2eee4', 0.3)]
const look = { button: '#112233', finish: 'wood', thread: '#445566', logo: '#cf9b2c' } as const

describe('colour looks', () => {
  it('offers the fabric colours first, without near-duplicates', () => {
    const choices = colourChoices(fabric)
    expect(choices.slice(0, 2).map(c => c.fromFabric)).toEqual([true, true])
    expect(new Set(choices.map(c => c.hex)).size).toBe(choices.length)
    // the standard navy is as good as the fabric's own, so it is not repeated
    expect(choices.map(c => c.hex)).not.toContain('#1f2a44')
  })

  it('has built-in looks without the AI', () => {
    expect(ruleLooks(fabric)).toHaveLength(3)
    expect(ruleLooks([])).toEqual([])
  })

  it('stitches the pockets in the thread colour only when there are pockets', () => {
    expect(withLook(DEFAULT_TRIMS, look)).toMatchObject({
      buttonColour: '#112233', buttonFinish: 'wood', buttonThread: '#445566', topstitch: null,
    })
    expect(withLook({ ...DEFAULT_TRIMS, pockets: 1 }, look).topstitch).toBe('#445566')
  })

  it('changes only the main colour of a logo', () => {
    const logo = [share('#b8322c', 0.8), share('#ffffff', 0.2)]
    const other = { from: '#ffffff', to: '#151515' }
    const swaps = withMainColour([other, { from: '#b8322c', to: '#2f5d43' }], logo, '#cf9b2c')
    expect(swaps).toEqual([other, { from: '#b8322c', to: '#cf9b2c' }])
    // already that colour: no change is recorded
    expect(withMainColour([], logo, '#b8322c')).toEqual([])
  })
})
