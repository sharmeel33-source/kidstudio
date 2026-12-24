import { describe, expect, it } from 'vitest'
import { applyRows } from './edit'
import {
  chartAnswerSchema, columnSizes, flagCells, structureNotes, toPastedRows, toReading, type ChartAnswer,
} from './chartPhoto'
import { emptyChart } from './schema'

const ids = (() => { let n = 0; return () => `s${++n}` })()
const chart = emptyChart(ids)
const chest = chart.points[0]
const answer = (over: Partial<ChartAnswer> = {}): ChartAnswer => ({
  unit: 'cm',
  sizes: ['2Y', '3Y', '4Y'],
  rows: [{ label: chest.label, cells: ['50', '52', '54'] }],
  ...over,
})

describe('toReading', () => {
  it('matches a row to a chart point by name and keeps the printed text', () => {
    const reading = toReading(answer(), chart)
    expect(reading.unit).toBe('cm')
    expect(reading.sizeNames).toEqual(['2Y', '3Y', '4Y'])
    expect(reading.rows[0]).toMatchObject({ pointId: chest.id, cells: ['50', '52', '54'] })
  })
  it('never guesses the unit', () => {
    expect(toReading(answer({ unit: 'unknown' }), chart).unit).toBeNull()
  })
  it('leaves an unknown row on skip and never gives two rows one point', () => {
    const reading = toReading(answer({
      rows: [
        { label: chest.label, cells: ['1'] },
        { label: chest.label, cells: ['2'] },
        { label: 'Mystery measure', cells: ['3'] },
      ],
    }), chart)
    expect(reading.rows.map(r => r.pointId)).toEqual([chest.id, null, null])
  })
  it('drops rows that are completely empty', () => {
    expect(toReading(answer({ rows: [{ label: '  ', cells: ['', ' '] }] }), chart).rows).toEqual([])
  })
})

describe('chartAnswerSchema', () => {
  it('turns an odd unit into unknown rather than failing', () => {
    expect(chartAnswerSchema.parse({ unit: 'feet', sizes: [], rows: [] }).unit).toBe('unknown')
  })
  it('rejects more than 12 sizes', () => {
    expect(chartAnswerSchema.safeParse({ unit: 'cm', sizes: Array(13).fill('x'), rows: [] }).success).toBe(false)
  })
})

describe('flagCells', () => {
  const flag = (cells: string[], unit: 'cm' | 'inch' = 'cm', sizeNames = ['a', 'b', 'c']) =>
    flagCells({ unit, sizeNames, rows: [{ label: chest.label, pointId: chest.id, cells }] }, chart, unit)

  it('flags nothing for a clean, growing row', () => {
    expect(flag(['50', '52', '54'])).toEqual([])
  })
  it('flags a value that is not a length', () => {
    expect(flag(['50', 'S2', '54'])).toEqual([{ row: 0, column: 1, reason: 'unreadable' }])
  })
  it('flags a value that gets smaller on a growing point', () => {
    expect(flag(['50', '52', '48'])).toEqual([{ row: 0, column: 2, reason: 'shrinks' }])
  })
  it('flags implausible lengths', () => {
    expect(flag(['0.4', '52', '54'])).toContainEqual({ row: 0, column: 0, reason: 'implausible' })
    expect(flag(['50', '52', '900'])).toContainEqual({ row: 0, column: 2, reason: 'implausible' })
  })
  it('flags a short row, because a value may be missing', () => {
    expect(flag(['50', '52'])).toEqual([{ row: 0, column: 2, reason: 'ragged' }])
  })
  it('reads inch values with fractions', () => {
    expect(flag(['19 1/2', '20½', '21'], 'inch')).toEqual([])
  })
  it('flags columns that have no size in the chart', () => {
    const small = { ...chart, sizes: chart.sizes.slice(0, 2) }
    const reading = { unit: 'cm' as const, sizeNames: ['a', 'b', 'c'], rows: [{ label: '', pointId: chest.id, cells: ['50', '52', '54'] }] }
    expect(flagCells(reading, small, 'cm')).toContainEqual({ row: 0, column: 2, reason: 'no-size' })
  })
  it('does not flag skipped rows', () => {
    const reading = { unit: 'cm' as const, sizeNames: [], rows: [{ label: 'x', pointId: null, cells: ['zzz'] }] }
    expect(flagCells(reading, chart, 'cm')).toEqual([])
  })
})

describe('structureNotes', () => {
  it('reports sizes that do not fit the nine-size chart', () => {
    const twelve = toReading(answer({ sizes: Array.from({ length: 12 }, (_, i) => `S${i}`) }), chart)
    expect(structureNotes(twelve, chart).join(' ')).toMatch(/12 sizes but the chart has 9/)
    const nine = toReading(answer({ sizes: Array.from({ length: 9 }, (_, i) => `S${i}`) }), chart)
    expect(structureNotes(nine, chart).join(' ')).not.toMatch(/sizes but the chart has/)
  })
  it('reports fewer photo sizes and unmatched rows', () => {
    const notes = structureNotes(toReading(answer({ rows: [{ label: 'Zzz', cells: ['1'] }] }), chart), chart).join(' ')
    expect(notes).toMatch(/last 6 size/)
    expect(notes).toMatch(/1 row\(s\) match no measurement/)
  })
})

describe('toPastedRows + applyRows', () => {
  it('fills by position, marks values as read, and never invents a value', () => {
    const reading = toReading(answer({ rows: [{ label: chest.label, cells: ['50', '', 'x'] }] }), chart)
    const rows = toPastedRows(reading, chart, 'cm')
    expect(columnSizes(3, chart.sizes).map(s => s?.id)).toEqual(chart.sizes.slice(0, 3).map(s => s.id))
    const { chart: next, filled } = applyRows(chart, rows, { replace: false, source: 'read' })
    expect(filled).toBe(1)
    const stored = next.measurements[chest.id]
    expect(stored[chart.sizes[0].id]).toEqual({ cm: 50, source: 'read' })
    expect(stored[chart.sizes[1].id]).toBeUndefined()
    expect(stored[chart.sizes[2].id]).toBeUndefined()
  })
  it('converts inches to cm exactly', () => {
    const reading = toReading(answer({ unit: 'inch', rows: [{ label: chest.label, cells: ['20'] }] }), chart)
    const rows = toPastedRows(reading, chart, 'inch')
    expect(rows[0].values[chart.sizes[0].id]).toBeCloseTo(50.8, 5)
  })
  it('keeps typed values unless replace is chosen', () => {
    const base = applyRows(chart, [{ label: '', pointId: chest.id, values: { [chart.sizes[0].id]: 40 } }], { replace: false }).chart
    const reading = toReading(answer(), chart)
    const rows = toPastedRows(reading, chart, 'cm')
    expect(applyRows(base, rows, { replace: false, source: 'read' }).kept).toBe(1)
    expect(applyRows(base, rows, { replace: true, source: 'read' }).chart.measurements[chest.id][chart.sizes[0].id].cm).toBe(50)
  })
  it('skips rows without a chosen measurement', () => {
    const reading = toReading(answer({ rows: [{ label: 'Mystery', cells: ['5'] }] }), chart)
    expect(toPastedRows(reading, chart, 'cm')).toEqual([])
  })
})
