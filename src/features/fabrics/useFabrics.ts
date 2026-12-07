import { useEffect, useState, useCallback } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/app/AuthProvider'
import type { Fabric, FabricWithUrl } from '@/types/database'

export function useFabrics() {
  const { user } = useAuth()
  const [fabrics, setFabrics] = useState<FabricWithUrl[]>([])
  const [loading, setLoading] = useState(true)

  const fetchFabrics = useCallback(async () => {
    if (!user) return
    setLoading(true)
    try {
      const { data, error } = await supabase
        .from('fabrics')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })

      if (error) throw error

      const rows = (data ?? []) as Fabric[]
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
      toast.error('Could not load fabrics.')
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => { fetchFabrics() }, [fetchFabrics])

  async function deleteFabric(id: string, storagePath: string) {
    try {
      await supabase.storage.from('fabrics').remove([storagePath])
      await supabase.from('fabrics').delete().eq('id', id)
      setFabrics(prev => prev.filter(f => f.id !== id))
      toast.success('Fabric deleted.')
    } catch {
      toast.error('Could not delete fabric.')
    }
  }

  return { fabrics, loading, refetch: fetchFabrics, deleteFabric }
}
