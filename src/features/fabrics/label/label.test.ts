import { describe, expect, it } from 'vitest'
import { DEFAULT_AREA, compare, fillEmpty, findLabelArea, labelAnswerSchema, toSuggestions } from './label'

/** The values printed on the green gingham's label. */
const gingham = labelAnswerSchema.parse({
  sort_ref_no: 'PLY0601',
  fabric_width: '58',
  gsm: '100',
  yarn_count: '60s Cotton × 60s Tencel',
  composition: '55% Cotton 45% Tencel',
})

const empty = { sort_ref_no: '', fabric_width: '', gsm: '', yarn_count: '', composition: '', supplier: '' }

describe('label values', () => {
  it('asks for the unit when none is printed, even if the AI added one', () => {
    for (const width of ['58', '58 inch', '58"']) {
      const found = toSuggestions({ ...gingham, fabric_width: width })
      expect(found.values.fabric_width).toBe('58')
      expect(found.widthNeedsUnit).toBe(true)
    }
  })

  it('keeps a printed unit', () => {
    expect(toSuggestions({ ...gingham, width_unit: 'inch' }).values.fabric_width).toBe('58 inch')
    const quoted = toSuggestions({ ...gingham, fabric_width: '57/58"', width_unit: '"' })
    expect(quoted).toMatchObject({ values: { fabric_width: '57/58"' }, widthNeedsUnit: false })
  })

  it('suggests nothing for what is not on the label', () => {
    expect(toSuggestions(gingham).values).not.toHaveProperty('supplier')
  })

  it('fills only empty fields, and no width without a unit', () => {
    const changes = fillEmpty({ ...empty, gsm: '110' }, toSuggestions(gingham))
    expect(changes).toEqual({
      sort_ref_no: 'PLY0601',
      yarn_count: '60s Cotton × 60s Tencel',
      composition: '55% Cotton 45% Tencel',
    })
  })

  it('compares with what was typed', () => {
    expect(compare('', '100')).toBe('empty')
    expect(compare('ply0601 ', 'PLY0601')).toBe('same')
    expect(compare('110', '100')).toBe('differs')
    expect(compare('58 inch', '58', true)).toBe('same')
  })
})

describe('finding the label', () => {
  /** a dark green photo, with or without a white rectangle on it */
  const photo = (label: boolean) => {
    const data = new Uint8ClampedArray(100 * 100 * 4)
    for (let i = 0; i < 100 * 100; i++) {
      const on = label && i % 100 >= 20 && i % 100 < 70 && i >= 3000 && i < 6000
      data.set(on ? [235, 232, 228, 255] : [40, 120, 60, 255], i * 4)
    }
    return { data, width: 100, height: 100 }
  }

  it('crops around a pale rectangle', () => {
    const area = findLabelArea(photo(true))
    expect(area.left).toBeCloseTo(0.18)
    expect(area.top).toBeCloseTo(0.28)
    expect(area.right).toBeCloseTo(0.72)
    expect(area.bottom).toBeCloseTo(0.62)
  })

  it('offers most of the photo when there is none', () => {
    expect(findLabelArea(photo(false))).toEqual(DEFAULT_AREA)
  })
})
