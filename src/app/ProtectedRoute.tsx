import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from './AuthProvider'
import { rememberPage } from './afterLogin'

export default function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth()
  const { pathname } = useLocation()

  if (loading) {
    return (
      <div
        className="min-h-dvh flex items-center justify-center"
        style={{ backgroundColor: 'var(--color-background)' }}
      >
        <div className="flex flex-col items-center gap-3">
          <div
            className="w-10 h-10 rounded-full border-2 border-t-transparent animate-spin"
            style={{ borderColor: 'var(--color-accent)' }}
          />
          <p style={{ color: 'var(--color-text-muted)', fontFamily: 'var(--font-sans)' }} className="text-sm">
            Loading…
          </p>
        </div>
      </div>
    )
  }

  if (!user) {
    rememberPage(pathname) // the link in the admin's email leads back to /admin after signing in
    return <Navigate to="/login" replace />
  }

  return <>{children}</>
}
