import { describe, expect, it } from 'vitest'
import { designRowSchema } from '@/features/designs/placement/schema'
import { emptyChart, type VersionRow } from '@/features/sizing/schema'
import type { Standard } from '@/features/logos/standards/schema'
import type { Fabric } from '@/types/database'
import { buildTechPack, standardFor, type BuildInput } from './build'

const ids = (() => { let n = 0; return () => `s${++n}` })()
const content = emptyChart(ids)

const design = designRowSchema.parse({
  id: 'd1', name: 'Blue check', fabric_id: 'f1', sleeve: 'full', collar: 'regular', placements: [],
  thumbnail: null, size_chart_version_id: 'v1', updated_at: '2026-12-24T00:00:00Z',
})

const version = (patch: Partial<VersionRow> = {}): VersionRow & { chartName: string } => ({
  ...content, id: 'v1', chart_id: 'c1', version: 2, status: 'approved', note: null,
  proposed_at: null, approved_at: '2026-12-20T10:00:00Z', created_at: '', updated_at: '', chartName: 'Main chart', ...patch,
})

const fabric: Fabric = {
  id: 'f1', user_id: 'u', name: 'Blue check', storage_path: '', repeat_width_cm: null, repeat_height_cm: null,
  original_path: null, edit_settings: null, is_plain: false, repeats_x: null, repeats_y: null, crop_width_cm: null,
  crop_height_cm: null, label_path: null, sort_ref_no: null, fabric_width: null, gsm: '120', yarn_count: null,
  composition: null, supplier: null, pattern_description: null, created_at: '', updated_at: '',
}

const base = (over: Partial<BuildInput> = {}): BuildInput => ({
  design, fabric, brand: null, chart: version(), standards: [], logoNames: {}, unit: 'cm',
  now: new Date('2026-12-24T12:00:00Z'), ...over,
})

describe('buildTechPack: measurements', () => {
  it('prints nothing when no chart is linked', () => {
    const data = buildTechPack(base({ design: { ...design, size_chart_version_id: null }, chart: null }))
    expect(data.measurements.state).toBe('none')
    expect(data.open.join(' ')).toMatch(/No approved size chart/)
  })
  it('refuses a version that is not approved', () => {
    const data = buildTechPack(base({ chart: version({ status: 'proposed' }) }))
    expect(data.measurements.state).toBe('none')
  })
  it('never invents a value: an empty chart gives only missing cells', () => {
    const data = buildTechPack(base())
    if (data.measurements.state !== 'approved') throw new Error('expected a chart')
    expect(data.measurements.rows.every(r => r.cells.every(c => c === null))).toBe(true)
    expect(data.measurements.missing).toBeGreaterThan(0)
    expect(data.open.join(' ')).toMatch(/missing from the size chart/)
  })
  it('uses typed values, grading with its trace, and leaves the rest missing', () => {
    const [a, b, c] = content.sizes
    const chart = version({
      measurements: { chest: { [a.id]: { cm: 50, source: 'typed' } } },
      grading: { chest: { base: a.id, steps: [2, 2, null, null, null, null, null, null] } },
    })
    const data = buildTechPack(base({ chart }))
    if (data.measurements.state !== 'approved') throw new Error('expected a chart')
    const chest = data.measurements.rows.find(r => r.pointId === 'chest')!
    expect(chest.cells[0]).toMatchObject({ text: '50', source: 'typed' })
    expect(chest.cells[1]).toMatchObject({ text: '52', source: 'calculated' })
    expect(chest.cells[1]!.trace).toBeTruthy()
    expect(chest.cells[2]).toMatchObject({ text: '54' })
    expect(chest.cells[3]).toBeNull()
    void b; void c
  })
  it('includes only the sleeve length that matches the design, and pocket points only with pockets', () => {
    const data = buildTechPack(base())
    if (data.measurements.state !== 'approved') throw new Error('expected a chart')
    const ids = data.measurements.rows.map(r => r.pointId)
    expect(ids).toContain('sleeve_long')
    expect(ids).not.toContain('sleeve_half')
    expect(ids).not.toContain('pocket_width')
    const withPockets = buildTechPack(base({ design: { ...design, pocket_count: 1 } }))
    if (withPockets.measurements.state !== 'approved') throw new Error('expected a chart')
    expect(withPockets.measurements.rows.map(r => r.pointId)).toContain('pocket_width')
  })
  it('adds a point the design needs when the chart lacks it, as all missing', () => {
    const chart = version({ points: content.points.filter(p => p.id !== 'sleeve_long') })
    const data = buildTechPack(base({ chart }))
    if (data.measurements.state !== 'approved') throw new Error('expected a chart')
    const row = data.measurements.rows.find(r => r.pointId === 'sleeve_long')!
    expect(row.cells.every(c => c === null)).toBe(true)
  })
  it('shows inches when asked, converting from cm only for display', () => {
    const [a] = content.sizes
    const chart = version({ measurements: { chest: { [a.id]: { cm: 50.8, source: 'typed' } } } })
    const data = buildTechPack(base({ chart, unit: 'inch' }))
    if (data.measurements.state !== 'approved') throw new Error('expected a chart')
    expect(data.measurements.rows.find(r => r.pointId === 'chest')!.cells[0]!.text).toMatch(/^20/)
  })
})

describe('buildTechPack: logos', () => {
  const placement = {
    id: 'p1', logo_id: 'l1', position: 'left_chest', area: 'front', x_mm: 1, y_mm: 2, width_mm: 50, aspect: 1,
    rotation_deg: 0, method: 'embroidery', model_version: 1,
  }
  const withLogo = designRowSchema.parse({ ...design, placements: [placement] })
  const standard = (over: Partial<Standard> = {}): Standard => ({
    id: 'st', size_label: 'Size 1', position: 'left_chest', method: 'embroidery', logo_width_cm: 6, logo_height_cm: 5,
    down_cm: 9, across_cm: 7, down_from: 'high_point_shoulder', across_from: 'centre_line', status: 'approved', ...over,
  })

  it('takes sizes only from approved standards and never from the studio placement', () => {
    const data = buildTechPack(base({ design: withLogo, logoNames: { l1: 'Fox' }, standards: [standard()] }))
    const logo = data.logos[0]
    expect(logo.logoName).toBe('Fox')
    expect(logo.sizes[0]).toMatchObject({ size: 'Size 1', width: '6', down: '9', across: '7' })
    expect(logo.sizes[1].width).toBeNull()
    expect(logo.note).toMatch(/8 of 9 sizes/)
    expect(JSON.stringify(logo)).not.toContain('50') // width_mm of the preview
  })
  it('ignores draft and proposed standards', () => {
    for (const status of ['draft', 'proposed'] as const) {
      const data = buildTechPack(base({ design: withLogo, standards: [standard({ status })] }))
      expect(data.logos[0].sizes[0].width).toBeNull()
    }
  })
  it('needs an approved chart for per-size sizes', () => {
    const data = buildTechPack(base({ design: withLogo, chart: null, standards: [standard()] }))
    expect(data.logos[0].sizes).toEqual([])
    expect(data.logos[0].note).toMatch(/approved size chart/)
  })
  it('standardFor matches position, size name and method', () => {
    expect(standardFor({ position: 'left_chest', method: 'embroidery' }, ' Size 1 ', [standard()])).not.toBeNull()
    expect(standardFor({ position: 'right_chest', method: 'embroidery' }, 'Size 1', [standard()])).toBeNull()
    expect(standardFor({ position: 'left_chest', method: 'screen_print' }, 'Size 1', [standard()])).toBeNull()
    expect(standardFor({ position: 'left_chest', method: 'screen_print' }, 'Size 1', [standard({ method: null })])).not.toBeNull()
  })
  it('lists a missing production method as open', () => {
    const noMethod = designRowSchema.parse({ ...design, placements: [{ ...placement, method: null }] })
    expect(buildTechPack(base({ design: noMethod })).open.join(' ')).toMatch(/method not chosen/)
  })
})

describe('buildTechPack: fabric, BOM, colourways', () => {
  it('marks fabric details that are not filled in as to be confirmed (null)', () => {
    const data = buildTechPack(base())
    expect(data.fabric.rows.find(r => r.label === 'Weight (GSM)')!.value).toBe('120')
    expect(data.fabric.rows.find(r => r.label === 'Composition')!.value).toBeNull()
    expect(data.open.join(' ')).toMatch(/Fabric details missing/)
  })
  it('never counts buttons from the model', () => {
    const data = buildTechPack(base())
    expect(data.spec.find(r => r.label === 'Number of buttons')!.value).toBeNull()
    expect(data.bom.find(b => b.item === 'Buttons')!.quantity).toBeNull()
  })
  it('counts pockets in the BOM because that is a design choice', () => {
    const data = buildTechPack(base({ design: { ...design, pocket_count: 2 } }))
    expect(data.bom.find(b => b.item === 'Chest pocket')!.quantity).toBe('2')
  })
  it('works with no fabric', () => {
    const data = buildTechPack(base({ fabric: null }))
    expect(data.fabric.name).toBe('No fabric chosen')
    expect(data.open).toContain('No fabric is chosen for this design.')
  })
  it('gives one colourway with unset colours as null', () => {
    const data = buildTechPack(base())
    expect(data.colourways).toHaveLength(1)
    expect(data.colourways[0].swatches[0].hex).toBeNull()
  })
  it('adds extra colourways with their own fabric and buttons, and lists what is missing', () => {
    const other = { ...fabric, id: 'f2', name: 'Green stripe', gsm: null }
    const data = buildTechPack(base({
      extraColourways: [{ fabric: other, buttonColour: '#f4f2ec', buttonThread: '#aaaaaa' }, { fabric: null, buttonColour: null, buttonThread: null }],
    }))
    expect(data.colourways.map(c => c.name)).toEqual(['Colourway 1 (this design)', 'Colourway 2', 'Colourway 3'])
    expect(data.colourways[1].fabric).toBe('Green stripe')
    expect(data.colourways[1].swatches[0].hex).toBe('#f4f2ec')
    expect(data.colourways[2].swatches[0].hex).toBeNull()
    expect(data.open).toContain('Colourway 2: fabric composition or weight is missing.')
    expect(data.open).toContain('Colourway 3: no fabric chosen.')
  })
  it('gives measurements a drawing letter in drawing order', () => {
    const data = buildTechPack(base())
    if (data.measurements.state !== 'approved') throw new Error('expected a chart')
    const lettered = data.measurements.rows.filter(r => r.ref).map(r => `${r.ref}:${r.pointId}`)
    expect(lettered.slice(0, 3)).toEqual(['A:chest', 'B:body_length', 'C:shoulder'])
    expect(data.drawing.refs.chest).toBe('A')
    expect(data.measurements.rows.find(r => r.pointId === 'collar')!.ref).toBeTruthy()
  })
  it('carries the brand and a date but does not make one up', () => {
    const data = buildTechPack(base({ brand: 'Little Loom' }))
    expect(data.brand).toBe('Little Loom')
    expect(data.generatedOn).toBe('2026-12-24')
    expect(buildTechPack(base()).brand).toBeNull()
  })

  it('every text uses only characters the PDF fonts can print, in cm and in inches', () => {
    const [a, b] = content.sizes
    const measurements = { chest: { [a.id]: { cm: 2.54 * 19.125, source: 'typed' as const }, [b.id]: { cm: 2.54 * 7.875, source: 'typed' as const } } }
    const printable = /^[\x20-\x7E\u00A0-\u00FF“”‘’–—…•]*$/
    for (const unit of ['cm', 'inch'] as const) {
      const data = buildTechPack(base({ chart: version({ measurements }), unit }))
      const strings = [...JSON.stringify(data).matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(m => JSON.parse(`"${m[1]}"`) as string)
      for (const text of strings) expect(text, text).toMatch(printable)
    }
  })
})
