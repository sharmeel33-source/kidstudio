import { Layers, Image, Shirt, ArrowRight, Palette } from 'lucide-react'
import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import PageHeader from '@/components/PageHeader'
import EmptyState from '@/components/EmptyState'
import { Card, CardContent, CardDescription, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import DesignCard from '@/features/designs/DesignCard'
import { useDesigns } from '@/features/designs/designStore'
import { useAuth } from '@/app/AuthProvider'
import { toast } from 'sonner'

const quickActions = [
  {
    icon: Layers,
    title: 'Upload a fabric',
    description: 'Photograph your new fabric and add it to your library.',
    cta: 'Go to Fabrics',
  },
  {
    icon: Image,
    title: 'Add your logo',
    description: 'Upload your brand logo and remove the background automatically.',
    cta: 'Go to Logos',
  },
  {
    icon: Shirt,
    title: 'Start a design',
    description: 'Combine a fabric and logo, see the shirt in 3D.',
    cta: 'Go to Designs',
  },
]

const container = {
  hidden: {},
  show: { transition: { staggerChildren: 0.07 } },
}
const item = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.3, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] } },
}

export default function DashboardPage() {
  const { signOut } = useAuth()
  async function handleSignOut() {
    try { await signOut() } catch { toast.error('Sign out failed. Please try again.') }
  }
  const { designs, loading, error } = useDesigns()

  return (
    <>
      <PageHeader
        title="Welcome to KIDSTUDIO AI"
        subtitle="Build your boys' shirt designs — from fabric to finished fashion."
      />

      {/* Quick-action cards */}
      <section className="mb-10">
        <p
          style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}
          className="text-xs font-semibold uppercase tracking-widest mb-4"
        >
          Quick start
        </p>
        <motion.div
          variants={container}
          initial="hidden"
          animate="show"
          className="grid grid-cols-1 sm:grid-cols-3 gap-4"
        >
          {quickActions.map(({ icon: Icon, title, description, cta }) => (
            <motion.div key={title} variants={item}>
              <Card className="flex flex-col gap-4 h-full">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: 'var(--color-accent-soft)' }}
                >
                  <Icon size={20} style={{ color: 'var(--color-accent)' }} strokeWidth={1.75} />
                </div>
                <CardContent className="flex flex-col gap-3 flex-1">
                  <div className="flex flex-col gap-1">
                    <CardTitle>{title}</CardTitle>
                    <CardDescription>{description}</CardDescription>
                  </div>
                  <div className="mt-auto">
                    <Button variant="outline" size="sm" className="gap-1.5" type="button">
                      {cta}
                      <ArrowRight size={14} />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </motion.div>
      </section>

      {/* Recent designs */}
      <section>
        <p
          style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}
          className="text-xs font-semibold uppercase tracking-widest mb-4"
        >
          Recent designs
        </p>
        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[1, 2].map(i => <div key={i} className="aspect-[4/5] animate-pulse rounded-[14px] bg-surface-muted" />)}
          </div>
        ) : designs.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {designs.slice(0, 4).map(design => <DesignCard key={design.id} design={design} />)}
          </div>
        ) : (
          <EmptyState
            icon={Palette}
            title={error ? 'Could not load designs' : 'No designs yet'}
            description={error ?? 'Once you create your first design it will appear here.'}
            action={
              <Button size="default" asChild>
                <Link to="/designs/new">Start your first design</Link>
              </Button>
            }
          />
        )}
      </section>

      {/* Phones have no sidebar, so everything that is not in the bottom bar lives here */}
      <section className="md:hidden mt-10" aria-labelledby="more-heading">
        <h2 id="more-heading" className="text-xs font-semibold uppercase tracking-widest mb-2" style={{ color: 'var(--color-text-muted)' }}>
          More
        </h2>
        <ul className="rounded-[14px] border divide-y overflow-hidden" style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}>
          {[
            { to: '/standards', label: 'Placement standards' },
            { to: '/marketing', label: 'Marketing pictures' },
            { to: '/settings', label: 'Settings' },
            { to: '/about', label: 'About & credits' },
          ].map(link => (
            <li key={link.to} style={{ borderColor: 'var(--color-border)' }}>
              <Link to={link.to} className="min-h-[48px] flex items-center justify-between px-4 text-sm" style={{ color: 'var(--color-text)' }}>
                {link.label}
                <ArrowRight size={16} aria-hidden />
              </Link>
            </li>
          ))}
          <li style={{ borderColor: 'var(--color-border)' }}>
            <button type="button" onClick={handleSignOut} className="min-h-[48px] w-full flex items-center px-4 text-sm text-left cursor-pointer" style={{ color: 'var(--color-text-muted)' }}>
              Sign out
            </button>
          </li>
        </ul>
      </section>
    </>
  )
}
