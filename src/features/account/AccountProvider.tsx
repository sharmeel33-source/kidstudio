/**
 * Knows whether the signed-in account is approved. This only chooses what is on
 * screen: the database, storage and AI functions refuse unapproved accounts by
 * themselves (supabase/approval.sql).
 */
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/app/AuthProvider'
import { fetchMe, statusSchema, type AccountStatus } from './api'
import { AccountContext } from './useAccount'

const CHECK_EVERY_MS = 60_000
const remembered = (id: string) => `kidstudio.approved.${id}`

export default function AccountProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  const id = user!.id
  const [status, setStatus] = useState<AccountStatus | null>(null)
  const [failed, setFailed] = useState(false)
  const [admin, setAdmin] = useState({ isAdmin: false, pending: 0, checked: false })

  const refresh = useCallback(async () => {
    const readStatus = async () => {
      const { data, error } = await supabase.from('account_status').select('status').eq('user_id', id).maybeSingle()
      if (error) throw error
      return statusSchema.parse(data?.status ?? 'pending')
    }
    await Promise.all([
      readStatus().then(
        next => {
          setStatus(next)
          setFailed(false)
          if (next === 'approved') localStorage.setItem(remembered(id), 'yes')
          else localStorage.removeItem(remembered(id))
        },
        () => {
          // offline: an account that was approved on this device keeps its screens (the data still needs the server)
          if (localStorage.getItem(remembered(id)) === 'yes') setStatus('approved')
          else setFailed(true)
        },
      ),
      fetchMe().then(
        me => setAdmin({ isAdmin: me.isAdmin, pending: me.pending ?? 0, checked: true }),
        () => setAdmin(a => ({ ...a, checked: true })),
      ),
    ])
  }, [id])

  useEffect(() => {
    void refresh()
    const again = () => { if (document.visibilityState === 'visible') void refresh() }
    const timer = window.setInterval(again, CHECK_EVERY_MS)
    document.addEventListener('visibilitychange', again)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', again)
    }
  }, [refresh])

  return (
    <AccountContext.Provider value={{ status, failed, isAdmin: admin.isAdmin, adminChecked: admin.checked, pending: admin.pending, refresh }}>
      {children}
    </AccountContext.Provider>
  )
}
