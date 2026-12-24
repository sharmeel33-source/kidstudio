// @vitest-environment node
import { writeFileSync } from 'node:fs'
import { renderToBuffer } from '@react-pdf/renderer'
import { it } from 'vitest'
import { designRowSchema } from '@/features/designs/placement/schema'
import { emptyChart } from '@/features/sizing/schema'
import { buildTechPack } from './build'
import TechPackDocument from './TechPackDocument'

it.skipIf(!process.env.KS_PDF_OUT)('writes an EXAMPLE pdf for looking at', async () => {
  let n = 0
  const c = emptyChart(() => `s${++n}`)
  // EXAMPLE numbers only, to look at the layout. Never real measurements.
  c.measurements.chest = { [c.sizes[0].id]: { cm: 50, source: 'typed' } }
  c.grading.chest = { base: c.sizes[0].id, steps: Array(8).fill(2) }
  c.measurements.body_length = Object.fromEntries(c.sizes.slice(0, 5).map((s, i) => [s.id, { cm: 48 + i * 2, source: 'typed' as const }]))
  const design = designRowSchema.parse({
    id: 'd', name: 'EXAMPLE blue check shirt', fabric_id: 'f', sleeve: 'full', collar: 'regular', thumbnail: null,
    pocket_count: 1, button_colour: '#1f2a44', placements: [{
      id: 'p', logo_id: 'l', position: 'left_chest', area: 'front', x_mm: 0, y_mm: 0, width_mm: 40, aspect: 1,
      rotation_deg: 0, method: 'embroidery', model_version: 1,
    }], size_chart_version_id: 'v', updated_at: '2026-12-24T00:00:00Z',
  })
  const data = buildTechPack({
    design, brand: 'EXAMPLE brand', unit: 'cm', now: new Date('2026-12-24'), logoNames: { l: 'Example logo' },
    fabric: { id: 'f', user_id: 'u', name: 'Example check', storage_path: '', repeat_width_cm: null, repeat_height_cm: null, original_path: null, edit_settings: null, is_plain: false, repeats_x: null, repeats_y: null, crop_width_cm: null, crop_height_cm: null, label_path: null, sort_ref_no: null, fabric_width: null, gsm: '120', yarn_count: null, composition: null, supplier: null, pattern_description: 'small blue check', created_at: '', updated_at: '' },
    chart: { ...c, id: 'v', chart_id: 'c', version: 1, status: 'approved', note: null, proposed_at: null, approved_at: '2026-12-20T00:00:00Z', created_at: '', updated_at: '', chartName: 'EXAMPLE chart' },
    standards: [],
  })
  writeFileSync(process.env.KS_PDF_OUT!, await renderToBuffer(<TechPackDocument data={data} images={{ thumbnail: null, fabric: null, logos: {} }} />))
}, 30_000)
