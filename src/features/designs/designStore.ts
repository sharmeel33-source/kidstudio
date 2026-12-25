/** Loading, saving and deleting designs in Supabase. */
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { dbErrorMessage } from '@/lib/dbErrors'
import { isMissingColumn, type SavedColourway } from '@/features/techpack/colourways'
import { designRowSchema, type DesignRow } from './placement/schema'

// colourways are saved from the Tech Pack page only, so a missing database column never blocks saving a design
export type DesignInput = Omit<DesignRow, 'id' | 'updated_at' | 'colourways' | 'button_count'> & { button_count?: number | null }

export async function loadDesign(id: string): Promise<DesignRow | null> {
  const { data, error } = await supabase.from('designs').select('*').eq('id', id).maybeSingle()
  if (error) throw error
  return data ? designRowSchema.parse(data) : null
}

export async function saveDesign(userId: string, id: string | null, input: DesignInput): Promise<DesignRow> {
  const query = id
    ? supabase.from('designs').update(input).eq('id', id)
    : supabase.from('designs').insert({ ...input, user_id: userId, garment_type: 'boys-shirt' })
  const { data, error } = await query.select('*').single()
  if (error) throw error
  return designRowSchema.parse(data)
}

/** Saves the extra colourways. Returns false if the database column has not been added yet. */
export async function saveColourways(id: string, colourways: SavedColourway[]): Promise<boolean> {
  const { error } = await supabase.from('designs').update({ colourways } as never).eq('id', id)
  if (isMissingColumn(error)) return false
  if (error) throw error
  return true
}

export async function deleteDesign(id: string): Promise<void> {
  const { error } = await supabase.from('designs').delete().eq('id', id)
  if (error) throw error
}

export function useDesigns() {
  const [designs, setDesigns] = useState<DesignRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [unreadable, setUnreadable] = useState(0)

  const refetch = useCallback(async () => {
    setLoading(true)
    setError(null)
    const { data, error } = await supabase
      .from('designs')
      .select('*')
      .order('updated_at', { ascending: false })
    if (error) {
      setError(dbErrorMessage(error, 'Could not load your designs.'))
    } else {
      const parsed = (data ?? []).map(row => designRowSchema.safeParse(row))
      setDesigns(parsed.flatMap(p => (p.success ? [p.data] : [])))
      setUnreadable(parsed.filter(p => !p.success).length)
    }
    setLoading(false)
  }, [])

  useEffect(() => { refetch() }, [refetch])

  return { designs, loading, error, unreadable, refetch }
}
