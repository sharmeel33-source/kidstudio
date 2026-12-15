/** How many AI requests are left today (the Edge Function is the only judge of this). */
import { useEffect, useSyncExternalStore } from 'react'
import { supabase } from '@/lib/supabase'

/** limit is null when there is no per-user limit (the counter is then hidden) */
export interface AiUsage { remaining: number; limit: number | null }

let current: AiUsage | null = null
let loading = false
const listeners = new Set<() => void>()

export function setAiUsage(next: { remaining: number; limit?: number | null }) {
  current = { remaining: next.remaining, limit: next.limit === undefined ? current?.limit ?? null : next.limit }
  listeners.forEach(l => l())
}

export async function refreshAiUsage() {
  if (loading) return
  loading = true
  try {
    const { data } = await supabase.functions.invoke('ai-advisor', { body: { action: 'usage' } })
    if (data?.ok && typeof data.remaining === 'number' && (typeof data.limit === 'number' || data.limit === null)) {
      setAiUsage({ remaining: data.remaining, limit: data.limit })
    }
  } catch { /* the number is a courtesy; the AI itself still enforces the limit */ } finally { loading = false }
}

export function useAiUsage(): AiUsage | null {
  const value = useSyncExternalStore(
    cb => { listeners.add(cb); return () => { listeners.delete(cb) } },
    () => current,
  )
  useEffect(() => { if (!current) refreshAiUsage() }, [])
  return value
}
