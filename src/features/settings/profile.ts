/** The business's profile: details reused across the app (one row per user). */
import { useCallback, useEffect, useState } from 'react'
import { z } from 'zod'
import { useAuth } from '@/app/AuthProvider'
import { supabase } from '@/lib/supabase'

export const profileFormSchema = z.object({
  brand_name: z.string().trim().max(60, 'Please keep the brand name under 60 characters.'),
})
export type ProfileForm = z.infer<typeof profileFormSchema>

const profileRowSchema = z.object({ brand_name: z.string().nullable().default(null) })

export function useProfile() {
  const { user } = useAuth()
  const [brandName, setBrandName] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  const refetch = useCallback(async () => {
    if (!user) return
    setLoading(true)
    setError(false)
    const { data, error } = await supabase.from('profiles').select('brand_name').eq('id', user.id).maybeSingle()
    const parsed = profileRowSchema.safeParse(data ?? {})
    if (error || !parsed.success) setError(true)
    else setBrandName(parsed.data.brand_name)
    setLoading(false)
  }, [user])

  useEffect(() => { refetch() }, [refetch])

  async function saveBrandName(value: string) {
    if (!user) return
    const brand_name = value.trim() || null
    // upsert: older accounts may have no profile row yet
    const { error } = await supabase.from('profiles').upsert({ id: user.id, brand_name } as never)
    if (error) throw error
    setBrandName(brand_name)
  }

  return { brandName, loading, error, saveBrandName }
}
