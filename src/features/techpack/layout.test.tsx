// @vitest-environment node
import { writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { renderToBuffer } from '@react-pdf/renderer'
import { describe, expect, it } from 'vitest'
import { designRowSchema } from '@/features/designs/placement/schema'
import type { Standard } from '@/features/logos/standards/schema'
import { emptyChart } from '@/features/sizing/schema'
import type { Fabric } from '@/types/database'
import { formatLength, pdfSafe } from '@/lib/units'
import { buildTechPack } from './build'
import TechPackDocument from './TechPackDocument'

/** A small solid-colour PNG as a data URL (stand-in pictures for the example). */
function png(r: number, g: number, b: number, w = 48, h = 48, check = false): string {
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
  const crc = (buf: Buffer) => { let c = 0xffffffff; for (const x of buf) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
    const body = Buffer.concat([Buffer.from(type), data])
    const sum = Buffer.alloc(4); sum.writeUInt32BE(crc(body))
    return Buffer.concat([len, body, sum])
  }
  const raw = Buffer.alloc((w * 3 + 1) * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dark = check && ((x >> 3) + (y >> 3)) % 2 === 0
    const o = y * (w * 3 + 1) + 1 + x * 3
    raw[o] = dark ? r * 0.6 : r; raw[o + 1] = dark ? g * 0.6 : g; raw[o + 2] = dark ? b * 0.6 : b
  }
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2
  const file = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
  return `data:image/png;base64,${file.toString('base64')}`
}

const fabricOf = (id: string, name: string, extra: Partial<Fabric> = {}): Fabric => ({
  id, user_id: 'u', name, storage_path: '', repeat_width_cm: null, repeat_height_cm: null, original_path: null, edit_settings: null,
  is_plain: false, repeats_x: null, repeats_y: null, crop_width_cm: null, crop_height_cm: null, label_path: null, sort_ref_no: null,
  fabric_width: null, gsm: '120', yarn_count: null, composition: null, supplier: null, pattern_description: 'small blue check',
  created_at: '', updated_at: '', ...extra,
})

interface Scenario {
  unit?: 'cm' | 'inch'; logos?: 0 | 1 | 2; extras?: number; plain?: boolean; longName?: boolean
  chart?: 'normal' | 'none' | 'full'
}
const ORIENTATION = ['landscape', 'landscape', 'landscape']

async function render(o: Scenario = {}, keepAs?: string): Promise<string[]> {
  const { unit = 'cm', logos = 2, extras = 2, plain = false, longName = false, chart: chartKind = 'normal' } = o
  let n = 0
  const c = emptyChart(() => `s${++n}`)
  c.sizes.forEach((size, i) => { size.label = `${2 + i}Y` }) // EXAMPLE size names
  // EXAMPLE numbers only, to look at the layout. Never real measurements.
  const row = (start: number, step: number) => Object.fromEntries(c.sizes.map((s, i) => [s.id, { cm: start + i * step, source: 'typed' as const }]))
  c.measurements.chest = { [c.sizes[0].id]: { cm: 50, source: 'typed' } }
  c.grading.chest = { base: c.sizes[0].id, steps: Array(8).fill(2) }
  c.measurements.body_length = row(46, 2.5)
  c.measurements.shoulder = row(30, 1.2)
  c.measurements.sleeve_long = row(36, 3)
  c.measurements.collar = Object.fromEntries(c.sizes.slice(0, 6).map((s, i) => [s.id, { cm: 28 + i, source: 'read' as const }]))
  c.measurements.cuff = row(16, 0.5)
  c.measurements.hem_width = row(48, 2)
  c.measurements.pocket_width = row(9, 0.3)
  c.points.forEach(p => { if (p.id === 'chest') p.how = '2.5 cm below the armhole, edge to edge' })
  const design = designRowSchema.parse({
    id: 'd', name: longName ? 'EXAMPLE '.concat('very long design name for a boys check shirt with contrast pockets and a patch '.repeat(3)) : 'EXAMPLE blue check shirt', fabric_id: 'f', sleeve: 'full', collar: 'regular', thumbnail: null,
    pocket_count: 2, pocket_style: 'flap', flap_button: true, button_colour: '#1f2a44', button_thread_colour: '#8899aa',
    placements: [
      { id: 'p', logo_id: 'l', position: 'left_chest', area: 'front', x_mm: 0, y_mm: 0, width_mm: 40, aspect: 1, rotation_deg: 0, method: 'embroidery', model_version: 1 },
      { id: 'q', logo_id: 'l2', position: 'back_yoke', area: 'back', x_mm: 0, y_mm: 0, width_mm: 60, aspect: 2, rotation_deg: 0, method: 'woven_patch', model_version: 1 },
    ].slice(0, logos),
    size_chart_version_id: 'v', updated_at: '2026-12-24T00:00:00Z',
  })
  const std = (size: string, position: Standard['position'], i: number, method: Standard['method']): Standard => ({
    id: `${size}${position}`, size_label: size, position, method, logo_width_cm: 6 + i * 0.2, logo_height_cm: 5 + i * 0.2, down_cm: 9 + i * 0.3,
    across_cm: 7, down_from: 'high_point_shoulder', across_from: 'centre_line', status: 'approved',
  })
  const standards = c.sizes.flatMap((s, i) => [std(s.label, 'left_chest', i, 'embroidery'), ...(i < 6 ? [std(s.label, 'back_yoke', i, 'woven_patch')] : [])])
  const f1 = fabricOf('f', 'Example blue check', plain ? { is_plain: true, pattern_description: null } : {})
  if (chartKind === 'full') {
    for (const p of c.points) { c.measurements[p.id] ??= row(20, 1.5); p.how = 'Measured flat on a table with the garment buttoned, from the highest point to the lowest edge, straight not along the curve' }
  }
  const f2 = fabricOf('f2', 'Example green stripe', { gsm: null, composition: 'EXAMPLE composition' })
  const data = buildTechPack({
    design, brand: 'EXAMPLE brand', unit, now: new Date('2026-12-24'), logoNames: { l: 'Example fox logo', l2: 'Example brand patch' },
    fabric: f1,
    chart: chartKind === 'none' ? null : { ...c, id: 'v', chart_id: 'c', version: 3, status: 'approved', note: null, proposed_at: null, approved_at: '2026-12-20T00:00:00Z', created_at: '', updated_at: '', chartName: 'EXAMPLE boys chart' },
    standards,
    extraColourways: [
      { fabric: f2, buttonColour: '#f4f2ec', buttonThread: '#aaaaaa' },
      { fabric: fabricOf('f3', 'Example plain navy', { is_plain: true }), buttonColour: null, buttonThread: null },
      { fabric: fabricOf('f4', 'Example red stripe with a rather long fabric name'), buttonColour: '#aa2222', buttonThread: '#cc8888' },
      { fabric: null, buttonColour: '#222222', buttonThread: '#555555' },
      { fabric: fabricOf('f5', 'Example yellow dot'), buttonColour: null, buttonThread: null },
    ].slice(0, extras),
  })
  const images = {
    thumbnail: png(180, 200, 230, 240, 130, true), fabric: png(120, 150, 200, 48, 48, true),
    fabrics: { f: png(120, 150, 200, 48, 48, true), f2: png(120, 180, 130, 48, 48, true), f3: png(30, 40, 80), f4: png(200, 60, 60, 48, 48, true), f5: png(230, 200, 60) },
    logos: { l: png(200, 100, 40), l2: png(40, 100, 200) },
  }
  const buffer = await renderToBuffer(<TechPackDocument data={data} images={images} />)
  // set KS_PDF_OUT=<file.pdf> to keep the file for looking at (the numbers in it are EXAMPLES)
  if (keepAs) writeFileSync(keepAs, buffer)

  const boxes = [...buffer.toString('latin1').matchAll(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/g)]
    .map(m => ({ w: Number(m[1]), h: Number(m[2]) }))
  return boxes.map(b => (b.w > b.h ? 'landscape' : 'portrait'))
}

it('inch text uses only characters the PDF fonts can print (no ⅛ ⅜ ⅝ ⅞ or minus sign)', () => {
  expect(pdfSafe('19⅛')).toBe('19 1/8')
  expect(pdfSafe('⅞')).toBe('7/8')
  expect(pdfSafe('12½ − ⅜')).toBe('12½ - 3/8')
  for (const cm of [2.54 * 19.125, 2.54 * 0.375, 2.54 * 7.875, 50, 2.54 * 12.5]) {
    expect(pdfSafe(formatLength(cm, 'inch'))).toMatch(/^[\d ½¼¾/]+$/)
  }
})

const cases: [string, Scenario][] = [
  ['realistic example: 9 sizes, 3 colourways, 2 logos', {}],
  ['5 extra colourways (6 in all)', { extras: 5 }],
  ['inches', { unit: 'inch' }],
  ['no logos', { logos: 0 }],
  ['one logo, no extra colourways', { logos: 1, extras: 0 }],
  ['plain fabric', { plain: true }],
  ['very long design name', { longName: true }],
  ['no approved size chart (all measurements to be confirmed)', { chart: 'none' }],
  ['every measuring point filled, long "how to measure" notes', { chart: 'full' }],
  ['everything at once: long name, 5 colourways, full chart, inches, 2 logos', { longName: true, extras: 5, chart: 'full', unit: 'inch' }],
]

describe('tech pack PDF is exactly 3 pages: landscape, landscape, landscape', () => {
  cases.forEach(([name, scenario], i) => {
    it(name, async () => {
      // set KS_PDF_DIR=<folder> to keep every file for looking at (the numbers in them are EXAMPLES)
      const keep = process.env.KS_PDF_DIR ? `${process.env.KS_PDF_DIR}/case-${i}.pdf` : undefined
      expect(await render(scenario, keep)).toEqual(ORIENTATION)
    }, 30_000)
  })
})
