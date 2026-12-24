import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { designRowSchema } from '@/features/designs/placement/schema'
import { isMissingColumn, MAX_EXTRA_COLOURWAYS, readColourways, toExtra } from './colourways'

describe('readColourways', () => {
  it('keeps valid entries and drops the rest, never guessing', () => {
    const list = readColourways([
      { id: 'a', fabric_id: 'f1', button_colour: '#AABBCC' },
      { id: 'b', fabric_id: null, button_colour: null },
      { id: 'c', fabric_id: 'f2', button_colour: 'red' },
      'nonsense', null, { id: '', fabric_id: null, button_colour: null },
    ])
    expect(list.map(c => c.id)).toEqual(['a', 'b'])
  })
  it('is empty for anything that is not a list', () => {
    expect(readColourways(null)).toEqual([])
    expect(readColourways({})).toEqual([])
    expect(readColourways(undefined)).toEqual([])
  })
  it('allows at most five', () => {
    const many = Array.from({ length: 9 }, (_, i) => ({ id: `c${i}`, fabric_id: null, button_colour: null }))
    expect(readColourways(many)).toHaveLength(MAX_EXTRA_COLOURWAYS)
  })
})

describe('toExtra', () => {
  it('finds the fabric, and leaves it empty if that fabric was deleted', () => {
    expect(toExtra({ id: 'a', fabric_id: 'f1', button_colour: null }, [{ id: 'f1' }]).fabric).toEqual({ id: 'f1' })
    expect(toExtra({ id: 'a', fabric_id: 'gone', button_colour: null }, [{ id: 'f1' }]).fabric).toBeNull()
  })
  it('chooses a thread only when the button colour was changed', () => {
    expect(toExtra({ id: 'a', fabric_id: null, button_colour: null }, []).buttonThread).toBeNull()
    expect(toExtra({ id: 'a', fabric_id: null, button_colour: '#f4f2ec' }, []).buttonThread).toMatch(/^#[0-9a-f]{6}$/)
  })
})

describe('database changes', () => {
  it('recognises a missing column', () => {
    expect(isMissingColumn({ code: '42703' })).toBe(true)
    expect(isMissingColumn({ code: 'PGRST204', message: "Could not find the 'colourways' column" })).toBe(true)
    expect(isMissingColumn({ code: '23505', message: 'duplicate' })).toBe(false)
    expect(isMissingColumn(null)).toBe(false)
  })
  it('a design read before the column exists has no colourways', () => {
    const row = designRowSchema.parse({
      id: 'd', name: 'x', fabric_id: null, sleeve: 'full', collar: 'regular', placements: [], thumbnail: null, updated_at: '',
    })
    expect(row.colourways).toEqual([])
  })
  it('the migration is re-runnable, limited, and has a rollback', () => {
    const sql = readFileSync('supabase/phase7-colourways.sql', 'utf8')
    expect(sql).toMatch(/add column if not exists colourways/)
    expect(sql).toMatch(/drop constraint if exists designs_colourways_shape/)
    expect(sql).toMatch(/<= 5/)
    expect(sql).toMatch(/ROLLBACK/)
    expect(sql).not.toMatch(/^\s*(drop table|truncate|delete from)/im)
  })
})
