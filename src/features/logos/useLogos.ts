import { useEffect, useState, useCallback } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/app/AuthProvider'
import type { Logo, LogoWithUrl } from '@/types/database'

export function useLogos() {
  const { user } = useAuth()
  const [logos, setLogos] = useState<LogoWithUrl[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)

  const fetchLogos = useCallback(async () => {
    if (!user) return
    setLoading(true)
    setFailed(false)
    try {
      const { data, error } = await supabase
        .from('logos')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })

      if (error) throw error

      const rows = (data ?? []) as Logo[]
      const withUrls = await Promise.all(
        rows.map(async logo => {
          const [orig, proc] = await Promise.all([
            supabase.storage.from('logos').createSignedUrl(logo.original_path, 3600),
            logo.processed_path
              ? supabase.storage.from('logos').createSignedUrl(logo.processed_path, 3600)
              : Promise.resolve({ data: null }),
          ])
          return {
            ...logo,
            originalUrl: orig.data?.signedUrl ?? null,
            processedUrl: proc.data?.signedUrl ?? null,
          } satisfies LogoWithUrl
        }),
      )
      setLogos(withUrls)
    } catch {
      setFailed(true)
      toast.error('Could not load logos.')
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => { fetchLogos() }, [fetchLogos])

  async function deleteLogo(id: string, originalPath: string, processedPath: string | null) {
    try {
      const paths = [originalPath, ...(processedPath ? [processedPath] : [])]
      await supabase.storage.from('logos').remove(paths)
      await supabase.from('logos').delete().eq('id', id)
      setLogos(prev => prev.filter(l => l.id !== id))
      toast.success('Logo deleted.')
    } catch {
      toast.error('Could not delete logo.')
    }
  }

  async function updateProcessedPath(id: string, processedPath: string) {
    await supabase.from('logos').update({ processed_path: processedPath } as Record<string, string>).eq('id', id)
    fetchLogos()
  }

  return { logos, loading, failed, refetch: fetchLogos, deleteLogo, updateProcessedPath }
}
