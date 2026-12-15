import { createContext, useContext, useEffect, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'

interface AuthContextType {
  user: User | null
  loading: boolean
  /** emails a 6-digit code (no link) */
  sendEmailCode: (email: string, captchaToken?: string) => Promise<void>
  /** signs in with the code from the email (the security check is needed only when sending) */
  verifyEmailCode: (email: string, code: string) => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null)
      setLoading(false)
      // best effort: ask the browser not to clear this app's saved sign-in when storage is tight
      if (session) void navigator.storage?.persist?.().catch(() => undefined)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setUser(session?.user ?? null)
      }
    )

    return () => subscription.unsubscribe()
  }, [])

  async function sendEmailCode(email: string, captchaToken?: string) {
    const { error } = await supabase.auth.signInWithOtp({
      email,
      // no emailRedirectTo: the email carries a code, not a link
      options: { ...(captchaToken && { captchaToken }) },
    })
    if (error) throw error
  }

  async function verifyEmailCode(email: string, code: string) {
    const { error } = await supabase.auth.verifyOtp({ email, token: code, type: 'email' })
    if (error) throw error
  }

  async function signOut() {
    const { error } = await supabase.auth.signOut()
    if (error) throw error
  }

  return (
    <AuthContext.Provider value={{ user, loading, sendEmailCode, verifyEmailCode, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
