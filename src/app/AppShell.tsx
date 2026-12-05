import { NavLink, Outlet } from 'react-router-dom'
import { motion } from 'framer-motion'
import { cn } from '@/lib/utils'
import { navItems } from './navItems'

/* ── Sidebar (desktop) ──────────────────────────────────────────────────── */
function Sidebar() {
  return (
    <aside
      className="hidden md:flex flex-col fixed left-0 top-0 h-full w-56 z-30 border-r"
      style={{
        backgroundColor: 'var(--color-surface)',
        borderColor: 'var(--color-border)',
      }}
    >
      {/* Logo */}
      <div className="px-5 py-6 border-b" style={{ borderColor: 'var(--color-border)' }}>
        <span
          style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}
          className="text-lg font-semibold tracking-tight"
        >
          KIDSTUDIO
          <span style={{ color: 'var(--color-accent)' }}> AI</span>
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
        {navItems.map(({ label, path, icon: Icon }) => (
          <NavLink
            key={path}
            to={path}
            end={path === '/'}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors duration-150',
                isActive
                  ? 'text-[var(--color-accent)]'
                  : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]'
              )
            }
            style={({ isActive }) =>
              isActive ? { backgroundColor: 'var(--color-accent-soft)' } : {}
            }
          >
            <Icon size={18} strokeWidth={1.75} />
            {label}
          </NavLink>
        ))}
      </nav>

      {/* Bottom brand tag */}
      <div className="px-5 py-4 border-t" style={{ borderColor: 'var(--color-border)' }}>
        <p
          style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}
          className="text-xs"
        >
          Boys' shirts · v1.0
        </p>
      </div>
    </aside>
  )
}

/* ── Bottom nav (mobile) ────────────────────────────────────────────────── */
function BottomNav() {
  return (
    <nav
      className="md:hidden fixed bottom-0 left-0 right-0 z-30 border-t flex items-center justify-around"
      style={{
        backgroundColor: 'var(--color-surface)',
        borderColor: 'var(--color-border)',
        paddingBottom: 'env(safe-area-inset-bottom)',
        height: '64px',
      }}
    >
      {navItems.map(({ label, path, icon: Icon }) => (
        <NavLink
          key={path}
          to={path}
          end={path === '/'}
          className={({ isActive }) =>
            cn(
              'flex flex-col items-center justify-center gap-1 min-w-[44px] min-h-[44px] px-2 py-1 rounded-xl transition-colors duration-150 flex-1',
              isActive
                ? 'text-[var(--color-accent)]'
                : 'text-[var(--color-text-muted)]'
            )
          }
        >
          {({ isActive }) => (
            <>
              <Icon size={20} strokeWidth={isActive ? 2 : 1.75} />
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
  return (
    <div
      className="min-h-dvh"
      style={{ backgroundColor: 'var(--color-background)' }}
    >
      <Sidebar />
      <BottomNav />

      {/* Page content */}
      <main className="md:pl-56 pb-20 md:pb-0">
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          className="px-4 sm:px-8 py-8 max-w-5xl mx-auto"
        >
          <Outlet />
        </motion.div>
      </main>
    </div>
  )
}
