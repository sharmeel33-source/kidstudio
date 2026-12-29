import { Clock, ShieldX, WifiOff } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/app/AuthProvider'
import { Button } from '@/components/ui/button'
import { useAccount } from './useAccount'

const TEXT = {
  pending: {
    icon: Clock,
    title: 'Waiting for approval',
    body: 'Your account has been created and is waiting to be approved. You will get an email when it is decided.',
  },
  declined: {
    icon: ShieldX,
    title: 'No access',
    body: 'This account does not have access to KIDSTUDIO. If you think this is a mistake, contact the person who invited you.',
  },
  error: {
    icon: WifiOff,
    title: 'Could not check your account',
    body: 'Please check your connection and try again.',
  },
} as const

export default function StatusPage({ checking = false }: { checking?: boolean }) {
  const { user, signOut } = useAuth()
  const { status, failed, refresh } = useAccount()

  if (checking || (status === null && !failed)) {
    return <main className="min-h-dvh flex items-center justify-center text-sm text-text-muted" role="status">Loading…</main>
  }
  const { icon: Icon, title, body } = TEXT[status === 'declined' ? 'declined' : status === 'pending' ? 'pending' : 'error']

  return (
    <main className="min-h-dvh flex flex-col items-center justify-center px-6 py-12 bg-background">
      <div className="w-full max-w-sm rounded-[14px] border p-8 text-center flex flex-col items-center gap-4"
        style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
        <div className="w-14 h-14 rounded-full flex items-center justify-center" style={{ backgroundColor: 'var(--color-accent-soft)' }}>
          <Icon size={26} style={{ color: 'var(--color-accent)' }} aria-hidden />
        </div>
        <h1 className="text-xl font-semibold text-text" style={{ fontFamily: 'var(--font-heading)' }}>{title}</h1>
        <p className="text-sm text-text-muted leading-relaxed">{body}</p>
        {user?.email && <p className="text-xs text-text-muted break-all">Signed in as {user.email}</p>}
        <Button type="button" size="lg" className="w-full" onClick={() => void refresh()}>Check again</Button>
        <Button type="button" variant="outline" size="lg" className="w-full"
          onClick={() => signOut().catch(() => toast.error('Sign out failed. Please try again.'))}>
          Sign out
        </Button>
      </div>
    </main>
  )
}
