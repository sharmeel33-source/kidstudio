import { describe, expect, it } from 'vitest'
import { DEFAULT_SELECTION } from './config'
import { DEFAULT_TRIMS, edgeLightFor, shownParts, topstitchFor, trimList, type Trims } from './trims'

const trims = (changes: Partial<Trims>): Trims => ({ ...DEFAULT_TRIMS, ...changes })

describe('buttons and pockets', () => {
  it('has no pockets on a new design', () => {
    expect(DEFAULT_TRIMS.pockets).toBe(0)
    expect(shownParts(DEFAULT_SELECTION, DEFAULT_TRIMS).some(p => p.includes('flap'))).toBe(false)
  })

  it('puts a single flap button on the left', () => {
    const parts = shownParts(DEFAULT_SELECTION, trims({ pockets: 1, pocketStyle: 'flap', flapButton: true }))
    expect(parts).toContain('buttons_flap_left')
    expect(parts).not.toContain('buttons_flap_right')
  })

  it('adds the flap button and its thread only when switched on', () => {
    const off = shownParts(DEFAULT_SELECTION, trims({ pockets: 2, pocketStyle: 'flap' }))
    expect(off).not.toContain('buttons_flap_left')
    const on = shownParts(DEFAULT_SELECTION, trims({ pockets: 2, pocketStyle: 'flap', flapButton: true }))
    expect(on).toEqual(expect.arrayContaining(['buttons_flap_right', 'thread_flap_right', 'thread_front']))
  })

  it('never counts buttons for the bill of materials', () => {
    const list = trimList(trims({ pockets: 2, pocketStyle: 'flap', flapButton: true }))
    expect(list.find(i => i.item === 'Buttons')!.quantity).toBeNull()
    expect(list.find(i => i.item === 'Chest pocket')!.quantity).toBe(2)
  })

  it('darkens the stitching and lights edges only on dark cloth', () => {
    expect(topstitchFor('#808080')).toBe('#606060')
    expect(edgeLightFor('#1f2a44')).toBeGreaterThan(0.3)
    expect(edgeLightFor('#eee0c0')).toBe(0)
  })
})

describe('button count', () => {
  it('is to be confirmed until the owner types it, then it is the Buttons quantity', () => {
    expect(trimList(DEFAULT_TRIMS).find(i => i.item === 'Buttons')!.quantity).toBeNull()
    expect(trimList({ ...DEFAULT_TRIMS, buttonCount: 11 }).find(i => i.item === 'Buttons')!.quantity).toBe(11)
  })
})
