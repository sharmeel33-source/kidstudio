// @vitest-environment node
import { renderToBuffer } from '@react-pdf/renderer'
import { describe, expect, it } from 'vitest'
import { designRowSchema } from '@/features/designs/placement/schema'
import { buildTechPack } from './build'
import TechPackDocument from './TechPackDocument'

describe('TechPackDocument', () => {
  it('renders a real PDF for a design with nothing approved (all TO BE CONFIRMED)', async () => {
    const design = designRowSchema.parse({
      id: 'd', name: 'Test shirt', fabric_id: null, sleeve: 'full', collar: 'regular', thumbnail: null,
      placements: [{
        id: 'p', logo_id: 'l', position: 'left_chest', area: 'front', x_mm: 0, y_mm: 0, width_mm: 40, aspect: 1,
        rotation_deg: 0, method: null, model_version: 1,
      }],
      updated_at: '2026-12-24T00:00:00Z',
    })
    const data = buildTechPack({
      design, fabric: null, brand: 'Example brand', chart: null, standards: [], logoNames: {}, unit: 'cm', now: new Date('2026-12-24'),
    })
    const buffer = await renderToBuffer(<TechPackDocument data={data} images={{ thumbnail: null, fabric: null, logos: {} }} />)
    expect(buffer.subarray(0, 5).toString()).toBe('%PDF-')
    expect(buffer.length).toBeGreaterThan(3000)
  }, 30_000)
})
