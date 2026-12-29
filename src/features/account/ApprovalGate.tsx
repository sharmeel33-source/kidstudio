import { useLocation } from 'react-router-dom'
import { useAccount } from './useAccount'
import StatusPage from './StatusPage'

/** Pending and declined accounts see only the status page; the app itself is not even started. */
export default function ApprovalGate({ children }: { children: React.ReactNode }) {
  const { status, isAdmin, adminChecked } = useAccount()
  const { pathname } = useLocation()

  if (status === 'approved') return <>{children}</>
  if (pathname === '/admin') {
    if (isAdmin) return <>{children}</>
    if (!adminChecked) return <StatusPage checking />
  }
  return <StatusPage />
}
