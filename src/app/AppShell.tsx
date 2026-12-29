import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import { LogOut, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { useAuth } from './AuthProvider'
import { navItems, type NavItem } from './navItems'
import { useAccount } from '@/features/account/useAccount'

/** The menu, with Admin (and how many requests wait) for the admin only. */
function useMenu(): (NavItem & { badge?: number })[] {
  const { isAdmin, pending } = useAccount()
  return isAdmin ? [...navItems, { label: 'Admin', path: '/admin', icon: ShieldCheck, badge: pending }] : navItems
}

function Badge({ count, className }: { count?: number; className: string }) {
  if (!count) return null
  return (
    <span className={cn('rounded-full px-1.5 min-w-4 text-[10px] leading-4 text-center text-white', className)}
      style={{ backgroundColor: 'var(--color-danger)' }}>
      {count}<span className="sr-only"> new requests</span>
    </span>
  )
}

/* ── Sidebar (desktop) ──────────────────────────────────────────────────── */
function Sidebar() {
  const { user, signOut } = useAuth()
  const menu = useMenu()

  async function handleSignOut() {
    try {
      await signOut()
    } catch {
      toast.error('Sign out failed. Please try again.')
    }
  }

  return (
    <aside
      data-app-nav
      className="hidden md:flex flex-col fixed left-0 top-0 h-full w-56 z-30 border-r"
      style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
    >
      {/* Logo */}
      <div className="px-5 py-6 border-b" style={{ borderColor: 'var(--color-border)' }}>
        <span
          style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}
          className="text-lg font-semibold tracking-tight"
        >
          KIDSTUDIO<span style={{ color: 'var(--color-accent)' }}> AI</span>
        </span>
        <p
          style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}
          className="text-[11px] mt-0.5 leading-none"
        >
          From fabric to finished fashion
        </p>
      </div>

      {/* Nav links */}
      <nav className="flex-1 px-3 py-4 flex flex-col gap-1">
        {menu.map(({ label, path, icon: Icon, badge }) => (
          <NavLink
            key={path}
            to={path}
            end={path === '/'}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors duration-150',
                isActive
                  ? 'text-[var(--color-accent)]'
                  : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]',
              )
            }
            style={({ isActive }) => (isActive ? { backgroundColor: 'var(--color-accent-soft)' } : {})}
          >
            <Icon size={18} strokeWidth={1.75} />
            {label}
            <Badge count={badge} className="ml-auto" />
          </NavLink>
        ))}
      </nav>

      {/* User + sign out */}
      <div className="px-4 py-4 border-t flex flex-col gap-2" style={{ borderColor: 'var(--color-border)' }}>
        {user && (
          <p
            className="text-xs truncate px-1"
            style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}
          >
            {user.email}
          </p>
        )}
        <Link
          to="/settings"
          className="px-3 py-1 text-xs hover:underline"
          style={{ color: 'var(--color-text-muted)', fontFamily: 'var(--font-sans)' }}
        >
          Settings
        </Link>
        <Link
          to="/about"
          className="px-3 py-1 text-xs hover:underline"
          style={{ color: 'var(--color-text-muted)', fontFamily: 'var(--font-sans)' }}
        >
          About &amp; credits
        </Link>
        <button
          type="button"
          onClick={handleSignOut}
          className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm transition-colors cursor-pointer w-full"
          style={{ color: 'var(--color-text-muted)', fontFamily: 'var(--font-sans)' }}
          onMouseEnter={e => { e.currentTarget.style.backgroundColor = 'var(--color-surface-muted)'; e.currentTarget.style.color = 'var(--color-text)' }}
          onMouseLeave={e => { e.currentTarget.style.backgroundColor = ''; e.currentTarget.style.color = 'var(--color-text-muted)' }}
        >
          <LogOut size={16} strokeWidth={1.75} />
          Sign out
        </button>
      </div>
    </aside>
  )
}

/* ── Bottom nav (mobile) ────────────────────────────────────────────────── */
function BottomNav() {
  const menu = useMenu()
  return (
    <nav
      data-app-nav
      className="md:hidden fixed bottom-0 left-0 right-0 z-30 border-t flex items-center"
      style={{
        backgroundColor: 'var(--color-surface)',
        borderColor: 'var(--color-border)',
        paddingBottom: 'env(safe-area-inset-bottom)',
        height: '64px',
      }}
    >
      {menu.map(({ label, path, icon: Icon, badge }) => (
        <NavLink
          key={path}
          to={path}
          end={path === '/'}
          className={({ isActive }) =>
            cn(
              'relative flex flex-col items-center justify-center gap-1 min-h-[44px] px-0.5 py-1 rounded-xl transition-colors duration-150 flex-1',
              isActive ? 'text-[var(--color-accent)]' : 'text-[var(--color-text-muted)]',
            )
          }
        >
          {({ isActive }) => (
            <>
              <Icon size={20} strokeWidth={isActive ? 2 : 1.75} />
              <Badge count={badge} className="absolute top-0 right-0" />
              <span className="text-[10px] font-medium leading-none">{label}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
}

/* ── App shell wrapper ──────────────────────────────────────────────────── */
export default function AppShell() {
  const location = useLocation()

  return (
    <div className="min-h-dvh" style={{ backgroundColor: 'var(--color-background)' }}>
      <Sidebar />
      <BottomNav />

      <main className="md:pl-56 pb-20 md:pb-0">
        <motion.div
          // one key for the whole studio, so a first save does not reload it
          key={location.pathname.startsWith('/designs/') ? 'studio' : location.pathname}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] }}
          className="px-4 sm:px-8 py-8 max-w-5xl mx-auto"
        >
          <Outlet />
        </motion.div>
      </main>
    </div>
  )
}
