import { describe, expect, it } from 'vitest'
import {
  addPoint, addSize, applyRows, movePoint, removePoint, removeSize, renameSize, setGrading, setValue, valuesInSize,
} from './edit'
import { cellValue } from './grading'
import type { PastedRow } from './paste'
import { emptyChart, type ChartContent } from './schema'

// TEST DATA ONLY — made-up numbers to exercise the editing, not a real size chart.
function chart(sizeCount = 4): ChartContent {
  let n = 0
  const c = emptyChart(() => `s${++n}`)
  c.sizes = c.sizes.slice(0, sizeCount)
  return c
}

describe('editing a chart', () => {
  it('types and clears values without touching the original', () => {
    const before = chart()
    const typed = setValue(before, 'chest', 's1', 30.00001)
    expect(typed.measurements.chest.s1).toEqual({ cm: 30, source: 'typed' })
    expect(before.measurements).toEqual({})
    expect(setValue(typed, 'chest', 's1', null).measurements).toEqual({})
  })

  it('keeps values when a size is renamed', () => {
    const c = renameSize(setValue(chart(), 'chest', 's2', 31), 's2', '4Y')
    expect(c.sizes[1]).toEqual({ id: 's2', label: '4Y' })
    expect(c.measurements.chest.s2.cm).toBe(31)
  })

  it('adds an empty size, with an unset grading step to reach it', () => {
    let c = setGrading(chart(3), 'chest', { base: 's1', steps: [1, 1] })
    c = addSize(c, () => 'new')
    expect(c.sizes.map(s => s.label)).toEqual(['Size 1', 'Size 2', 'Size 3', 'Size 4'])
    expect(c.grading.chest.steps).toEqual([1, 1, null])
  })

  it('removes a size, joining the grading steps either side', () => {
    let c = setValue(chart(4), 'chest', 's1', 28)
    c = setValue(c, 'chest', 's3', 30)
    c = setGrading(c, 'chest', { base: 's1', steps: [1, 1.5, 2] })
    expect(valuesInSize(c, 's3')).toBe(1)
    const without = removeSize(c, 's2')
    expect(without.sizes.map(s => s.id)).toEqual(['s1', 's3', 's4'])
    expect(without.grading.chest.steps).toEqual([2.5, 2])
    expect(cellValue(without, 'chest', 's4')).toMatchObject({ kind: 'calculated', cm: 32.5 })
    // removing the base size removes its grading
    expect(removeSize(c, 's1').grading.chest).toBeUndefined()
    // a step is unknown if either side was unknown
    const partly = setGrading(c, 'chest', { base: 's1', steps: [1, null, 2] })
    expect(removeSize(partly, 's3').grading.chest.steps).toEqual([1, null])
  })

  it('adds, moves and removes measurement points', () => {
    let c = addPoint(chart(), 'Armhole', () => 'x')
    expect(c.points.at(-1)).toEqual({ id: 'custom_x', label: 'Armhole', how: '', grows: true })
    c = movePoint(c, 'chest', 1)
    expect(c.points.slice(0, 2).map(p => p.id)).toEqual(['body_length', 'chest'])
    expect(movePoint(c, 'body_length', -1)).toBe(c)
    c = setValue(c, 'custom_x', 's1', 20)
    c = removePoint(c, 'custom_x')
    expect(c.points.some(p => p.id === 'custom_x')).toBe(false)
    expect(c.measurements.custom_x).toBeUndefined()
  })

  it('fills pasted rows, keeping values already there unless told to replace', () => {
    const c = setValue(chart(), 'chest', 's1', 28)
    const rows: PastedRow[] = [
      { label: 'Chest', pointId: 'chest', values: { s1: 99, s2: 29, s3: null, s4: 'invalid' } },
      { label: 'Armhole', pointId: null, values: { s1: 15 } },
    ]
    const kept = applyRows(c, rows, { replace: false })
    expect(kept.filled).toBe(1)
    expect(kept.kept).toBe(1)
    expect(kept.chart.measurements.chest).toEqual({ s1: { cm: 28, source: 'typed' }, s2: { cm: 29, source: 'typed' } })
    const replaced = applyRows(c, rows, { replace: true, source: 'read' })
    expect(replaced.chart.measurements.chest.s1).toEqual({ cm: 99, source: 'read' })
  })
})
