import { describe, expect, it } from 'vitest'
import { designRowSchema } from '@/features/designs/placement/schema'
import { buildCaption, builtInCaption, MAX_CAPTION } from './caption'

const design = (over: object = {}) => designRowSchema.parse({
  id: 'd', name: 'x', fabric_id: null, sleeve: 'threequarter', collar: 'mandarin', placements: [], thumbnail: null,
  updated_at: '', ...over,
})

describe('caption', () => {
  it('uses the saved description as written', () => {
    const c = buildCaption(design({ description: 'Hello #kidsfashion' }), 'Loom')
    expect(c).toEqual({ text: 'Hello #kidsfashion', fromDescription: true })
  })
  it('builds a plain line from the design choices when there is no description', () => {
    const c = buildCaption(design({ pocket_count: 1 }), 'Little Loom')
    expect(c.fromDescription).toBe(false)
    expect(c.text).toBe("New from Little Loom: a boys' shirt with a mandarin collar, three-quarter sleeves and one chest pocket, plain.")
  })
  it('never makes up a brand, size, price or fabric claim', () => {
    const text = builtInCaption(design(), null)
    expect(text).not.toMatch(/\d|soft|cotton|organic|price|size/i)
    expect(text.startsWith('New: ')).toBe(true)
  })
  it('stays within the Instagram limit', () => {
    expect(buildCaption(design({ description: 'a'.repeat(2200) }), null).text.length).toBeLessThanOrEqual(MAX_CAPTION)
  })
})
