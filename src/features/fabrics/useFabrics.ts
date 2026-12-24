import { useEffect, useState, useCallback } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/app/AuthProvider'
import type { Fabric, FabricWithUrl } from '@/types/database'
import { fabricRowSchema } from './schema'
import { removeFabric } from './fabricStore'

export function useFabrics() {
  const { user } = useAuth()
  const [fabrics, setFabrics] = useState<FabricWithUrl[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)

  const fetchFabrics = useCallback(async () => {
    if (!user) return
    setLoading(true)
    setFailed(false)
    try {
      const { data, error } = await supabase
        .from('fabrics')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })

      if (error) throw error

      const rows: Fabric[] = []
      for (const record of data ?? []) {
        const parsed = fabricRowSchema.safeParse(record)
        if (parsed.success) rows.push(parsed.data)
        else toast.error('One fabric record could not be read.')
      }
      const withUrls = await Promise.all(
        rows.map(async fabric => {
          const { data: urlData } = await supabase.storage
            .from('fabrics')
            .createSignedUrl(fabric.storage_path, 3600)
          return { ...fabric, imageUrl: urlData?.signedUrl ?? null } satisfies FabricWithUrl
        }),
      )
      setFabrics(withUrls)
    } catch {
      setFailed(true)
      toast.error('Could not load fabrics.')
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => { fetchFabrics() }, [fetchFabrics])

  async function deleteFabric(fabric: Fabric) {
    try {
      await removeFabric(fabric)
      setFabrics(prev => prev.filter(f => f.id !== fabric.id))
      toast.success('Fabric deleted.')
    } catch {
      toast.error('Could not delete fabric.')
    }
  }

  /** shows a saved change without loading the whole library again */
  const patchFabric = (id: string, changes: Partial<Fabric>) =>
    setFabrics(prev => prev.map(f => (f.id === id ? { ...f, ...changes } : f)))

  return { fabrics, loading, failed, refetch: fetchFabrics, deleteFabric, patchFabric }
}
