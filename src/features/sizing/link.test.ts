import { describe, expect, it } from 'vitest'
import { POCKET_POINT_IDS } from '@/features/garments/boys-shirt/measurements'
import type { Standard } from '@/features/logos/standards/schema'
import { linkStatus, pickable, pocketPointsMissing, standardsBySize, type ApprovedVersion } from './link'
import { emptyChart } from './schema'

// TEST DATA ONLY — made-up values to exercise the logic, not a real size chart.
const version = (id: string, chart_id: string, v: number): ApprovedVersion => ({
  ...emptyChart(() => `s-${id}`), id, chart_id, version: v, status: 'approved', note: null,
  proposed_at: null, approved_at: null, created_at: '', updated_at: '', chartName: chart_id.toUpperCase(),
})

describe('linkStatus', () => {
  const all = [version('a1', 'a', 1), version('a2', 'a', 2), version('b1', 'b', 1)]
  it('none when nothing is linked', () => expect(linkStatus(null, all).state).toBe('none'))
  it('unknown when the linked version is not found', () => expect(linkStatus('zzz', all).state).toBe('unknown'))
  it('current on the newest approved version', () => expect(linkStatus('a2', all).state).toBe('current'))
  it('newer when the same chart has a later approved version', () => {
    const status = linkStatus('a1', all)
    expect(status).toMatchObject({ state: 'newer', newestId: 'a2' })
  })
  it('ignores newer versions of other charts', () => expect(linkStatus('b1', all).state).toBe('current'))
})

describe('pickable', () => {
  const all = [version('a1', 'a', 1), version('a2', 'a', 2), version('b1', 'b', 1)]
  it('offers the newest per chart', () => expect(pickable(all, null).map(v => v.id)).toEqual(['a2', 'b1']))
  it('keeps an older linked version in the list', () =>
    expect(pickable(all, 'a1').map(v => v.id)).toEqual(['a2', 'a1', 'b1']))
})

describe('pocketPointsMissing', () => {
  const fill = (skip?: { point: string; size: number }) => {
    const chart = emptyChart(() => crypto.randomUUID())
    chart.sizes = chart.sizes.slice(0, 3)
    POCKET_POINT_IDS.forEach(id => {
      chart.measurements[id] = {}
      chart.sizes.forEach((s, i) => {
        if (skip?.point === id && skip.size === i) return
        chart.measurements[id][s.id] = { cm: 10 + i, source: 'typed' }
      })
    })
    return chart
  }
  it('empty chart is missing all four', () =>
    expect(pocketPointsMissing(emptyChart(() => crypto.randomUUID()))).toHaveLength(POCKET_POINT_IDS.length))
  it('complete chart is missing none', () => expect(pocketPointsMissing(fill())).toEqual([]))
  it('one empty cell counts as missing, never 0', () =>
    expect(pocketPointsMissing(fill({ point: POCKET_POINT_IDS[0], size: 1 }))).toHaveLength(1))
  it('a removed pocket point counts as missing', () => {
    const chart = fill()
    chart.points = chart.points.filter(p => p.id !== POCKET_POINT_IDS[2])
    expect(pocketPointsMissing(chart)).toHaveLength(1)
  })
})

describe('standardsBySize', () => {
  const chart = emptyChart(() => crypto.randomUUID())
  chart.sizes = [{ id: '1', label: '2-3Y' }, { id: '2', label: 'Size 2' }]
  const standard = (size_label: string): Standard => ({
    id: size_label, size_label, position: 'left_chest', method: null, logo_width_cm: null, logo_height_cm: null,
    down_cm: null, across_cm: null, down_from: 'high_point_shoulder', across_from: 'centre_line', status: 'draft',
  })
  it('matches identical names only and lists the rest', () => {
    const { rows, unmatched } = standardsBySize(chart, [standard('2-3Y'), standard('4-5Y'), standard('2-3y')])
    expect(rows[0].standards).toHaveLength(1)
    expect(rows[1].standards).toHaveLength(0)
    expect(unmatched).toEqual(['2-3y', '4-5Y'])
  })
})
