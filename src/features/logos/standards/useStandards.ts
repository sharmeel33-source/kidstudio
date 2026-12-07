import { useCallback, useEffect, useState } from 'react'
import { z } from 'zod'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { dbErrorMessage } from '@/lib/dbErrors'
import { useAuth } from '@/app/AuthProvider'
import {
  ACROSS_REFERENCES, DEFAULT_REFERENCES, DOWN_REFERENCES, type References,
} from '@/features/designs/placement/measure'
import { standardRowSchema, type Standard } from './schema'

const GARMENT = 'boys-shirt'

const referenceRowSchema = z.object({
  down_from: z.enum(DOWN_REFERENCES),
  across_from: z.enum(ACROSS_REFERENCES),
})

/** The points this business measures logo positions from. */
export function useReferences() {
  const { user } = useAuth()
  const [references, setReferences] = useState<References>(DEFAULT_REFERENCES)

  useEffect(() => {
    if (!user) return
    supabase.from('placement_settings').select('*').eq('garment_type', GARMENT).maybeSingle()
      .then(({ data, error }) => {
        if (error) { toast.error(dbErrorMessage(error, 'Could not load the reference points.')); return }
        const row = referenceRowSchema.safeParse(data)
        if (row.success) setReferences({ down: row.data.down_from, across: row.data.across_from })
      })
  }, [user])

  async function saveReferences(next: References) {
    if (!user) return
    const previous = references
    setReferences(next)
    const { error } = await supabase.from('placement_settings').upsert(
      { user_id: user.id, garment_type: GARMENT, down_from: next.down, across_from: next.across },
      { onConflict: 'user_id,garment_type' },
    )
    if (error) {
      setReferences(previous)
      toast.error(dbErrorMessage(error, 'Could not save the reference points.'))
    } else {
      toast.success('Reference points saved.')
    }
  }

  return { references, saveReferences }
}

export function useStandards() {
  const { user } = useAuth()
  const [standards, setStandards] = useState<Standard[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refetch = useCallback(async () => {
    setError(null)
    const { data, error } = await supabase
      .from('placement_standards')
      .select('*')
      .eq('garment_type', GARMENT)
      .order('size_label')
    if (error) {
      setError(dbErrorMessage(error, 'Could not load your standards.'))
    } else {
      const parsed = (data ?? []).map(row => standardRowSchema.safeParse(row))
      if (parsed.some(p => !p.success)) toast.error('One standard could not be read.')
      setStandards(parsed.flatMap(p => (p.success ? [p.data] : [])))
    }
    setLoading(false)
  }, [])

  useEffect(() => { refetch() }, [refetch])

  async function saveStandard(id: string | null, values: Omit<Standard, 'id'>) {
    const { error } = id
      ? await supabase.from('placement_standards').update(values).eq('id', id)
      : await supabase.from('placement_standards')
        .insert({ ...values, user_id: user!.id, garment_type: GARMENT })
    if (error) {
      if (error.code === '23505') throw new Error('You already have a standard for this size and position.')
      throw new Error(dbErrorMessage(error, 'Could not save the standard.'))
    }
    await refetch()
  }

  async function deleteStandard(id: string) {
    const { error } = await supabase.from('placement_standards').delete().eq('id', id)
    if (error) { toast.error(dbErrorMessage(error, 'Could not delete.')); return }
    toast.success('Standard deleted.')
    await refetch()
  }

  return { standards, loading, error, refetch, saveStandard, deleteStandard }
}
