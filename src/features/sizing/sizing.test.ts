import { describe, expect, it } from 'vitest'
import { formatLength, formatStep, parseLength, parseStep } from '@/lib/units'
import { DEFAULT_POINTS, POCKET_POINT_IDS } from '@/features/garments/boys-shirt/measurements'
import { cellValue, describeTrace, gradedCm } from './grading'
import { matchPoint, pastedGrid, readPaste } from './paste'
import { chartContentSchema, emptyChart, type ChartContent } from './schema'
import { compareCharts, draftFrom, nextStatuses } from './versions'
import { ackKey, approvalBlockers, canApprove, chartIssues, hasAllValues } from './validate'

// TEST DATA ONLY — made-up numbers to exercise the maths, not a real size chart.
let counter = 0
const ids = () => `s${++counter}`

function chartWith(rows: Record<string, (number | null)[]>, sizeCount = 5): ChartContent {
  counter = 0
  const chart = emptyChart(ids)
  chart.sizes = chart.sizes.slice(0, sizeCount)
  chart.points = chart.points.filter(p => p.id in rows).map(p => ({ ...p, how: 'test note' }))
  for (const [pointId, values] of Object.entries(rows)) {
    chart.measurements[pointId] = {}
    values.forEach((cm, i) => {
      if (cm !== null) chart.measurements[pointId][chart.sizes[i].id] = { cm, source: 'typed' }
    })
  }
  return chart
}

describe('units', () => {
  it('reads cm and inches, never turning empty into 0', () => {
    expect(parseLength('', 'cm')).toBeNull()
    expect(parseLength('  ', 'inch')).toBeNull()
    expect(parseLength('34', 'cm')).toBe(34)
    expect(parseLength('34,5 cm', 'cm')).toBe(34.5)
    expect(parseLength('12 1/2', 'inch')).toBeCloseTo(31.75)
    expect(parseLength('12½"', 'inch')).toBeCloseTo(31.75)
    expect(parseLength('⅜', 'inch')).toBeCloseTo(0.9525)
    expect(parseLength('1/0', 'inch')).toBe('invalid')
    expect(parseLength('abc', 'cm')).toBe('invalid')
    expect(parseLength('0', 'cm')).toBe('invalid')
    expect(parseLength('-3', 'cm')).toBe('invalid')
  })

  it('shows 0.1 cm or the nearest eighth of an inch', () => {
    expect(formatLength(34.04, 'cm')).toBe('34')
    expect(formatLength(31.75, 'inch')).toBe('12½')
    expect(formatLength(2.54 * 10.375, 'inch')).toBe('10⅜')
    expect(formatLength(0.3175, 'inch')).toBe('⅛')
    expect(formatStep(-1.27, 'inch')).toBe('−½')
  })

  it('reads steps, which may be zero or negative', () => {
    expect(parseStep('0', 'cm')).toBe(0)
    expect(parseStep('+1.5', 'cm')).toBe(1.5)
    expect(parseStep('−½', 'inch')).toBeCloseTo(-1.27)
    expect(parseStep('', 'cm')).toBeNull()
    expect(parseStep('x', 'cm')).toBe('invalid')
  })
})

describe('new chart', () => {
  it('starts empty with 9 placeholder sizes and the shirt points', () => {
    const chart = emptyChart()
    expect(chart.sizes.map(s => s.label)).toEqual(Array.from({ length: 9 }, (_, i) => `Size ${i + 1}`))
    expect(chart.points.map(p => p.id)).toEqual(DEFAULT_POINTS.map(p => p.id))
    expect(chart.points.every(p => p.how === '')).toBe(true)
    expect(chart.measurements).toEqual({})
    expect(chartContentSchema.safeParse(chart).success).toBe(true)
    expect(POCKET_POINT_IDS).toHaveLength(4)
  })
})

describe('grading', () => {
  it('works values out from the base size, with a trace', () => {
    const chart = chartWith({ chest: [null, null, 30, null, null] })
    chart.grading.chest = { base: chart.sizes[2].id, steps: [1, 1.5, 2, 2] }
    expect(cellValue(chart, 'chest', chart.sizes[4].id)).toEqual({
      kind: 'calculated', cm: 34, trace: { baseSizeId: chart.sizes[2].id, baseCm: 30, steps: [2, 2], direction: 'up' },
    })
    const down = cellValue(chart, 'chest', chart.sizes[0].id)
    expect(down).toMatchObject({ kind: 'calculated', cm: 27.5 })
    if (down?.kind !== 'calculated') throw new Error('expected calculated')
    expect(describeTrace(down.trace, chart.sizes, chart.sizes[0].id, String)).toBe('Size 1 = Size 3 (30) − 1.5 − 1')
  })

  it('calculates nothing when a step or the base value is missing', () => {
    const chart = chartWith({ chest: [null, null, 30, null, null] })
    chart.grading.chest = { base: chart.sizes[2].id, steps: [1, null, 2, 2] }
    expect(cellValue(chart, 'chest', chart.sizes[0].id)).toBeNull()
    expect(cellValue(chart, 'chest', chart.sizes[3].id)).toMatchObject({ cm: 32 })
    delete chart.measurements.chest
    expect(gradedCm(chart.grading.chest, chart.sizes, undefined, chart.sizes[3].id)).toBeNull()
  })

  it('keeps a typed value, and shows what grading would give', () => {
    const chart = chartWith({ chest: [null, null, 30, 31.5, null] })
    chart.grading.chest = { base: chart.sizes[2].id, steps: [1, 1, 1, 1] }
    expect(cellValue(chart, 'chest', chart.sizes[3].id)).toEqual({ kind: 'typed', cm: 31.5, calculated: 31 })
    expect(chartIssues(chart).some(i => i.kind === 'grading-differs')).toBe(true)
  })
})

describe('warnings', () => {
  const kinds = (chart: ChartContent) => chartIssues(chart).map(i => i.kind)

  it('flags missing values, which block approval', () => {
    const chart = chartWith({ chest: [28, 29, null, 31, 32] })
    const missing = chartIssues(chart).find(i => i.kind === 'missing')!
    expect(missing.message).toBe('Chest: missing for Size 3.')
    expect(missing.blocks).toBe(true)
    expect(canApprove(chart)).toBe(false)
  })

  it('flags sizes that do not grow, and odd jumps', () => {
    expect(kinds(chartWith({ chest: [28, 29, 29, 31, 32] }))).toContain('not-growing')
    expect(kinds(chartWith({ chest: [28, 29, 30, 34, 35] }))).toContain('odd-jump')
    expect(kinds(chartWith({ chest: [28, 29, 30, 31, 32] }))).toEqual([])
  })

  it('does not ask a point that need not grow to grow', () => {
    const chart = chartWith({ pocket_down: [20, 20, 20, 20, 20] })
    chart.points[0].grows = false
    expect(kinds(chart)).toEqual([])
  })

  it('spots a value probably typed in the other unit', () => {
    expect(kinds(chartWith({ chest: [28, 29, 30 / 2.54, 31, 32] }))).toContain('unit-mixup')
  })

  it('checks sleeves get shorter: long, then ¾, then half', () => {
    const chart = chartWith({ sleeve_long: [40, 42, 44], sleeve_threequarter: [30, 42, 33], sleeve_half: [18, 19, 20] }, 3)
    const sleeve = chartIssues(chart).filter(i => i.kind === 'sleeve-order')
    expect(sleeve).toHaveLength(1)
    expect(sleeve[0].message).toMatch(/^Size 2: Sleeve length, ¾ .* is not shorter than Sleeve length, long/)
  })

  it('needs size names that are filled in and different', () => {
    const chart = chartWith({ chest: [28, 29, 30] }, 3)
    chart.sizes[1].label = ' '
    chart.sizes[2].label = 'size 1'
    expect(chartIssues(chart).filter(i => i.kind === 'size-name')).toHaveLength(2)
  })

  it('allows approval once every warning is ticked as seen', () => {
    const chart = chartWith({ chest: [28, 29, 29, 31, 32] })
    const { blocking, unticked } = approvalBlockers(chart)
    expect(blocking).toEqual([])
    expect(unticked.map(i => i.kind)).toEqual(['not-growing', 'odd-jump'])
    expect(canApprove(chart)).toBe(false)
    chart.acknowledged = [ackKey(unticked[0])]
    expect(canApprove(chart)).toBe(false)
    chart.acknowledged = unticked.map(ackKey)
    expect(canApprove(chart)).toBe(true)
    // a changed warning must be ticked again
    chart.measurements.chest[chart.sizes[3].id].cm = 33
    expect(canApprove(chart)).toBe(false)
  })

  it('asks for a note on how each point is measured', () => {
    const chart = chartWith({ chest: [28, 29, 30] }, 3)
    chart.points[0].how = ' '
    const issue = chartIssues(chart).find(i => i.kind === 'no-how')!
    expect(issue.blocks).toBe(false)
    expect(issue.message).toMatch(/^Chest: no note on how it is measured/)
  })

  it('knows when all pocket points have every value', () => {
    const full = [10, 10.5, 11]
    const chart = chartWith({ pocket_width: full, pocket_height: full, pocket_down: full, pocket_across: full }, 3)
    expect(hasAllValues(chart, POCKET_POINT_IDS)).toBe(true)
    delete chart.measurements.pocket_across[chart.sizes[1].id]
    expect(hasAllValues(chart, POCKET_POINT_IDS)).toBe(false)
    expect(hasAllValues(chartWith({ chest: [1, 2, 3] }, 3), POCKET_POINT_IDS)).toBe(false)
  })
})

describe('paste from a spreadsheet', () => {
  it('splits tab, semicolon and comma separated cells', () => {
    expect(pastedGrid('a\tb\r\nc\td\n')).toEqual([['a', 'b'], ['c', 'd']])
    expect(pastedGrid('a;1,5')).toEqual([['a', '1,5']])
  })

  it('matches rows to points by name and sizes by header', () => {
    const chart = chartWith({ chest: [], body_length: [] }, 3)
    const result = readPaste('\tSize 2\tSize 1\nChest\t30\t28\nbody length\t45\t\nArmhole\tx\t20', chart.points, chart.sizes, 'cm')
    expect(result.hadHeader).toBe(true)
    expect(result.columns).toEqual([chart.sizes[1].id, chart.sizes[0].id])
    expect(result.rows[0]).toEqual({ label: 'Chest', pointId: 'chest', values: { [chart.sizes[1].id]: 30, [chart.sizes[0].id]: 28 } })
    expect(result.rows[1].values).toEqual({ [chart.sizes[1].id]: 45, [chart.sizes[0].id]: null })
    expect(result.rows[2]).toMatchObject({ pointId: null, values: { [chart.sizes[1].id]: 'invalid', [chart.sizes[0].id]: 20 } })
  })

  it('takes sizes in order without a header, in inches', () => {
    const chart = chartWith({ chest: [] }, 3)
    const result = readPaste('Chest\t12\t12½\t13\t14', chart.points, chart.sizes, 'inch')
    expect(result.hadHeader).toBe(false)
    expect(result.extraColumns).toBe(1)
    expect(result.rows[0].values[chart.sizes[1].id]).toBeCloseTo(31.75)
  })

  it('leaves unclear point names for the user to choose', () => {
    const points = emptyChart().points
    expect(matchPoint('Sleeve length', points)).toBeNull() // long, ¾ or half?
    expect(matchPoint('Collar', points)).toBe('collar')
  })
})

describe('versions', () => {
  it('moves draft → proposed → approved only when ready', () => {
    const ready = chartWith({ chest: [28, 29, 30] }, 3)
    const notReady = chartWith({ chest: [28, null, 30] }, 3)
    expect(nextStatuses('draft', ready)).toEqual(['proposed'])
    expect(nextStatuses('proposed', ready)).toEqual(['draft', 'approved'])
    expect(nextStatuses('proposed', notReady)).toEqual(['draft'])
    expect(nextStatuses('approved', ready)).toEqual([])
  })

  it('copies a version into a new draft, with warnings to tick again', () => {
    const chart = chartWith({ chest: [28, 29, 30] }, 3)
    chart.acknowledged = ['x']
    const draft = draftFrom(chart)
    expect(draft.acknowledged).toEqual([])
    draft.measurements.chest[draft.sizes[0].id].cm = 27
    expect(chart.measurements.chest[chart.sizes[0].id].cm).toBe(28)
  })

  it('copies only the chart content, never the old version’s id or status', () => {
    const chart = chartWith({ chest: [28, 29, 30] }, 3)
    const row = { ...chart, id: 'v1', status: 'approved', version: 1 } as ChartContent
    expect(Object.keys(draftFrom(row)).sort()).toEqual(['acknowledged', 'grading', 'measurements', 'points', 'sizes'])
  })

  it('lists what changed between versions', () => {
    const before = chartWith({ chest: [28, 29, 30] }, 3)
    const after = draftFrom(before)
    after.sizes[0].label = '2Y'
    after.measurements.chest[after.sizes[2].id].cm = 30.5
    delete after.measurements.chest[after.sizes[1].id]
    expect(compareCharts(before, after).map(d => d.message)).toEqual([
      'Size renamed: Size 1 → 2Y',
      'Chest, Size 2: 29 cm → empty',
      'Chest, Size 3: 30 cm → 30.5 cm',
    ])
  })
})
