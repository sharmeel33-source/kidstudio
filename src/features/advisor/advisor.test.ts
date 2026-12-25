import { describe, expect, it } from 'vitest'
import { offsets, placeFromStandard, type Box, type Offsets } from '@/features/designs/placement/measure'
import type { AreaFrame } from '@/features/garments/boys-shirt/placement'
import type { Placement } from '@/features/designs/placement/schema'
import { DEFAULT_PATCH } from '@/features/logos/effects/patch'
import { swapPixels } from '@/features/logos/recolour'
import { withoutMeasurements } from './ai'
import { buildOptions, colourSwaps, type OptionInput } from './options'
import type { Standard } from '@/features/logos/standards/schema'
import type { Fabric } from '@/types/database'
import { colourName, colourNames, fromHex, toHex, type ColourShare } from './colour'
import { mainColours, matchingColours } from './palette'
import {
  contrastCheck, fabricChecks, fitChecks, isBusy, methodChecks, sizeChartCheck, standardCheck, trimChecks, verdict,
} from './rules'
import { DEFAULT_TRIMS, type Trims } from '@/features/garments/boys-shirt/trims'

const share = (hex: string, amount = 1): ColourShare => ({ rgb: fromHex(hex), share: amount })

describe('colours', () => {
  it('converts and names colours', () => {
    expect(toHex(fromHex('#1f2a4a'))).toBe('#1f2a4a')
    expect(colourName([30, 40, 70])).toBe('Navy')
  })

  it('gives colours shown together distinct names', () => {
    expect(colourNames([[196, 196, 196], [208, 208, 208]])).toEqual(['Light grey', 'Pale grey'])
    expect(colourNames([[61, 61, 63], [52, 52, 54]])).toEqual(['Charcoal', 'Dark charcoal'])
    expect(colourNames([[30, 40, 70], [240, 240, 235]])).toEqual(['Navy', 'Off-white'])
    const many = colourNames([[196, 196, 196], [215, 215, 215], [225, 225, 225]])
    expect(new Set(many).size).toBe(3)
  })

  it('finds the main colours with their share', () => {
    const data = new Uint8ClampedArray(100 * 4)
    for (let i = 0; i < 100; i++) data.set(i < 70 ? [20, 30, 90, 255] : [240, 240, 235, 255], i * 4)
    const colours = mainColours(data)
    expect(colours).toHaveLength(2)
    expect(colours[0].share).toBeCloseTo(0.7)
  })

  it('suggests logo colours that differ from the fabric', () => {
    const { logo, buttons } = matchingColours([share('#1f2a44')])
    expect(logo.map(s => s.name)).not.toContain('Navy')
    expect(buttons[0].name).toBe('Navy')
  })
})

describe('contrast', () => {
  it('fails a logo the same colour as the fabric', () => {
    expect(contrastCheck([share('#1f2a44')], [share('#212c47')], 'fabric').level).toBe('fail')
  })

  it('warns when a stripe hides the logo part of the time', () => {
    const stripes = [share('#1f2a44', 0.4), share('#ffffff', 0.6)]
    expect(contrastCheck([share('#1f2a44')], stripes, 'fabric').level).toBe('warn')
  })

  it('passes a white logo on navy', () => {
    expect(contrastCheck([share('#ffffff')], [share('#1f2a44')], 'fabric').level).toBe('ok')
  })

  it('knows a busy check from a quiet one', () => {
    expect(isBusy([share('#b8322c', 0.4), share('#ffffff', 0.3), share('#1f2a44', 0.3)])).toBe(true)
    expect(isBusy([share('#ffffff', 0.9), share('#1f2a44', 0.1)])).toBe(false)
  })
})

describe('placement and method', () => {
  const clear = { offPanel: false, crossesPlacket: false, crossesYokeSeam: false }

  it('reports each seam problem', () => {
    expect(fitChecks(clear, 'front', 'logo')[0].level).toBe('ok')
    expect(fitChecks({ ...clear, offPanel: true, crossesPlacket: true }, 'front', 'logo').map(c => c.id))
      .toEqual(['off-panel', 'placket'])
  })

  it('requires a method and flags what it cannot do', () => {
    const base = { shaded: false, fineDetail: false, busyFabric: false }
    expect(methodChecks({ ...base, method: null })[0].level).toBe('fail')
    expect(methodChecks({ ...base, method: 'screen_print', shaded: true })[0].id).toBe('shading')
    expect(methodChecks({ ...base, method: 'heat_transfer', shaded: true })[0].level).toBe('ok')
  })
})

describe('placement standards', () => {
  const standard: Standard = {
    id: '1', size_label: 'example', position: 'left_chest', method: 'embroidery',
    logo_width_cm: 6, logo_height_cm: null, down_cm: 15, across_cm: 8,
    down_from: 'high_point_shoulder', across_from: 'centre_line', status: 'approved',
  }
  const offsets: Offsets = {
    downCm: 15.2, downFrom: '', acrossCm: 8, acrossFrom: '', acrossSide: '',
  }
  const input = {
    position: 'left_chest' as const, size: 'example', standards: [standard],
    method: 'embroidery' as const, width_mm: 61, offsetsFrom: () => offsets,
  }

  it('says when no standard is set, without suggesting a number', () => {
    const check = standardCheck({ ...input, standards: [], size: null })
    expect(check.title).toBe('No standard set for left chest')
    expect(check.fix).toBeUndefined()
  })

  it('accepts a preview within tolerance', () => {
    expect(standardCheck(input).level).toBe('ok')
  })

  it('offers the standard width when the preview differs', () => {
    const check = standardCheck({ ...input, width_mm: 90 })
    expect(check.level).toBe('warn')
    expect(check.fix?.width_mm).toBe(60)
  })

  it('never treats an unapproved or incomplete standard as final', () => {
    expect(standardCheck({ ...input, standards: [{ ...standard, status: 'draft' }] }).level).toBe('fail')
    expect(standardCheck({ ...input, standards: [{ ...standard, down_cm: null }] }).level).toBe('fail')
  })
})

describe('fabric and verdict', () => {
  const fabric = { is_plain: false, crop_width_cm: null, crop_height_cm: null } as Fabric

  it('fails a patterned fabric with no real size', () => {
    expect(fabricChecks(fabric)[0].level).toBe('fail')
    expect(fabricChecks({ ...fabric, is_plain: true })[0].level).toBe('ok')
  })

  it('is only ready when nothing is left to fix or check', () => {
    expect(verdict([{ id: 'a', level: 'ok', title: '' }]).title).toBe('Ready for factory')
    expect(verdict(fabricChecks(fabric)).level).toBe('fail')
  })
})

describe('AI text', () => {
  it('drops any sentence that gives a measurement', () => {
    expect(withoutMeasurements('White shows well. Make it 7 cm wide. Classic spot.'))
      .toBe('White shows well. Classic spot.')
    expect(withoutMeasurements('Place it two inches down.')).toBe('')
    expect(withoutMeasurements('A neat left chest logo.')).toBe('A neat left chest logo.')
  })
})

describe('logo colour changes', () => {
  const logo = [share('#1f2a44', 0.5), share('#ffffff', 0.5)]

  it('changes only the colour that disappears into the fabric', () => {
    const swaps = colourSwaps(logo, [share('#1f2a44')])
    expect(swaps.map(s => s.from)).toEqual(['#1f2a44'])
  })

  it('repaints just those pixels and keeps transparency', () => {
    const data = new Uint8ClampedArray([31, 42, 68, 200, 255, 255, 255, 255, 31, 42, 68, 0])
    swapPixels(data, logo, [{ from: '#1f2a44', to: '#a8342f' }])
    expect([...data]).toEqual([168, 52, 47, 200, 255, 255, 255, 255, 31, 42, 68, 0])
  })
})

describe('placing from a standard', () => {
  const frame: AreaFrame = {
    area: 'front', pieces: [], highPointY: () => 100, neckCentreY: 150, frontSign: 1,
  }
  const standard = {
    down_cm: 15, across_cm: 8, down_from: 'high_point_shoulder', across_from: 'centre_line',
  } as const
  const box: Box = { x_mm: 0, y_mm: 0, width_mm: 60, height_mm: 40, rotation_deg: 0 }

  it('is the exact reverse of the distances shown', () => {
    const place = placeFromStandard(frame, 'right_chest', standard, box)!
    expect(place).toEqual({ x: -80, y: 270 })
    const back = offsets(frame, { ...box, x_mm: place.x, y_mm: place.y }, { down: 'high_point_shoulder', across: 'centre_line' })
    expect([back.downCm, back.acrossCm]).toEqual([15, 8])
  })

  it('does not fill in a missing distance', () => {
    expect(placeFromStandard(frame, 'left_chest', { ...standard, down_cm: null }, box)).toBeNull()
  })
})

describe('logo options', () => {
  const current: Placement = {
    id: 'p', logo_id: 'l', position: 'custom', area: 'front', x_mm: 0, y_mm: 0, width_mm: 80,
    aspect: 2, rotation_deg: 0, method: null, colour_swaps: [], colour_count: 6,
    patch: DEFAULT_PATCH, model_version: 1,
  }
  const input: OptionInput = {
    current, aspect: 2, reach: 0.55, logo: [share('#ffffff')], shaded: false,
    fineDetail: () => false, fabric: [share('#1f2a44')], standards: [], size: null,
    geometry: {
      start: position => ({ area: position === 'back_yoke' ? 'back' : 'front', x: 0, y: 0, sizeMm: 80 }),
      fit: () => ({ offPanel: false, crossesPlacket: false, crossesYokeSeam: false }),
      fromStandard: () => null,
    },
  }
  const standard: Standard = {
    id: '1', size_label: 'example', position: 'left_chest', method: 'woven_patch',
    logo_width_cm: 6, logo_height_cm: null, down_cm: null, across_cm: null,
    down_from: 'high_point_shoulder', across_from: 'centre_line', status: 'draft',
  }

  it('keeps the current size when no standard is set', () => {
    const options = buildOptions(input)
    expect(options.length).toBeGreaterThanOrEqual(3)
    expect(options.every(o => o.changes.width_mm === 80)).toBe(true)
    expect(options[0].sizeNote).toContain('No standard set')
  })

  it('takes size and method from the standard, and says it is not approved', () => {
    const left = buildOptions({ ...input, standards: [standard], size: 'example' })
      .filter(o => o.position === 'left_chest')
    expect(left.map(o => o.method)).toEqual(['woven_patch'])
    expect(left[0].changes.width_mm).toBe(60)
    expect(left[0].sizeNote).toContain('not approved')
  })

  it('offers nothing that runs off the cloth', () => {
    const off = { ...input.geometry, fit: () => ({ offPanel: true, crossesPlacket: false, crossesYokeSeam: false }) }
    expect(buildOptions({ ...input, geometry: off })).toEqual([])
  })
})

describe('button and pocket checks', () => {
  const plain = { is_plain: true } as Fabric
  const striped = { is_plain: false } as Fabric
  const white = [share('#f4f2ec')]
  const trims = (changes: Partial<Trims>): Trims => ({ ...DEFAULT_TRIMS, buttonColour: '#1f2a44', ...changes })
  const ids = (checks: ReturnType<typeof trimChecks>) => Object.fromEntries(checks.map(c => [c.id, c.level]))

  it('asks to confirm the button count until the owner types one, never counting it', () => {
    expect(ids(trimChecks(trims({}), plain, white))['button-count']).toBe('warn')
    expect(ids(trimChecks(trims({ buttonCount: 11 }), plain, white))['button-count']).toBeUndefined()
  })

  it('asks for a button colour, mentioning flap buttons', () => {
    const checks = trimChecks(trims({ buttonColour: null, pockets: 2, pocketStyle: 'flap', flapButton: true }), plain, white)
    const check = checks.find(c => c.id === 'button-colour')!
    expect(check.level).toBe('warn')
    expect(check.detail).toContain('flap buttons')
    expect(trimChecks(trims({}), plain, white).some(c => c.id === 'button-colour')).toBe(false)
  })

  it('warns when buttons blend into the fabric', () => {
    expect(ids(trimChecks(trims({ buttonColour: '#f2f0ea' }), plain, white))['button-contrast']).toBe('warn')
    expect(ids(trimChecks(trims({}), plain, white))['button-contrast']).toBe('ok')
    expect(ids(trimChecks(trims({}), plain, null))['button-contrast']).toBe('warn')
    const preview = trimChecks(trims({ buttonColour: null }), plain, white).find(c => c.id === 'button-contrast')!
    expect(preview.detail).toContain('preview colour')
  })

  it('warns only about a chosen thread close to the button', () => {
    expect(ids(trimChecks(trims({ buttonThread: '#202b45' }), plain, white))['button-thread']).toBe('warn')
    expect(ids(trimChecks(trims({ buttonThread: '#ffffff' }), plain, white))['button-thread']).toBeUndefined()
    expect(ids(trimChecks(trims({}), plain, white))['button-thread']).toBeUndefined()
  })

  it('keeps pocket size open and flags patterned pockets', () => {
    const none = ids(trimChecks(trims({}), striped, white))
    expect(none['pocket-size']).toBeUndefined()
    expect(none['pocket-pattern']).toBeUndefined()
    const one = ids(trimChecks(trims({ pockets: 1 }), striped, white))
    expect(one['pocket-size']).toBe('fail')
    expect(one['pocket-pattern']).toBe('warn')
    expect(ids(trimChecks(trims({ pockets: 1 }), plain, white))['pocket-pattern']).toBeUndefined()
  })
})

describe('size chart and pocket measurement checks', () => {
  const plain = { is_plain: true } as Fabric
  const white = [share('#f4f2ec')]
  const pockets = { ...DEFAULT_TRIMS, buttonColour: '#1f2a44', pockets: 1 as const }
  const pocketLevel = (chart?: Parameters<typeof trimChecks>[3]) =>
    trimChecks(pockets, plain, white, chart).find(c => c.id === 'pocket-size')!

  it('pocket check fails with no linked chart, and offers to choose one', () => {
    expect(pocketLevel().level).toBe('fail')
    expect(pocketLevel({ linked: false }).action).toBe('choose-chart')
  })
  it('pocket check fails and names what a linked chart lacks', () => {
    const check = pocketLevel({ linked: true, label: 'Regular · v1', missing: ['Pocket width'] })
    expect(check.level).toBe('fail')
    expect(check.detail).toContain('Pocket width')
  })
  it('pocket check clears only when the linked chart has every pocket value', () => {
    expect(pocketLevel({ linked: true, label: 'Regular · v1', missing: [] }).level).toBe('ok')
  })
  it('no pockets, no pocket check', () => {
    expect(trimChecks({ ...pockets, pockets: 0 }, plain, white).some(c => c.id === 'pocket-size')).toBe(false)
  })

  it('size chart line: fail when none, ok when current, warn + Switch when a newer one exists', () => {
    expect(sizeChartCheck({ state: 'none' })).toMatchObject({ level: 'fail', action: 'choose-chart' })
    expect(sizeChartCheck({ state: 'unknown' }).level).toBe('fail')
    expect(sizeChartCheck({ state: 'current', label: 'A · v1' }).level).toBe('ok')
    expect(sizeChartCheck({ state: 'newer', label: 'A · v1', newestId: 'x', newestLabel: 'A · v2' }))
      .toMatchObject({ level: 'warn', action: 'switch-chart' })
    expect(sizeChartCheck(null).level).toBe('warn')
  })
})
