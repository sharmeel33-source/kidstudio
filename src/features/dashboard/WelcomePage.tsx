import { motion } from 'framer-motion'
import { Button } from '@/components/ui/button'

export default function WelcomePage() {
  return (
    <main
      style={{ backgroundColor: 'var(--color-background)' }}
      className="min-h-dvh flex flex-col items-center justify-center px-6 py-16"
    >
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className="flex flex-col items-center text-center max-w-lg w-full gap-6"
      >
        {/* Wordmark */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col items-center gap-1"
        >
          <span
            style={{
              color: 'var(--color-accent)',
              fontFamily: 'var(--font-sans)',
              letterSpacing: '0.25em',
            }}
            className="text-xs font-semibold uppercase tracking-widest"
          >
            From fabric to finished fashion
          </span>
          <h1
            style={{
              fontFamily: 'var(--font-heading)',
              color: 'var(--color-text)',
            }}
            className="text-5xl sm:text-6xl font-semibold leading-tight mt-2"
          >
            KIDSTUDIO
            <span style={{ color: 'var(--color-accent)' }}> AI</span>
          </h1>
        </motion.div>

        {/* Divider */}
        <motion.div
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.5, delay: 0.3 }}
          style={{ backgroundColor: 'var(--color-beige)' }}
          className="h-px w-16"
        />

        {/* Tagline */}
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.4 }}
          style={{
            fontFamily: 'var(--font-sans)',
            color: 'var(--color-text-muted)',
          }}
          className="text-base sm:text-lg leading-relaxed max-w-sm"
        >
          Design premium kidswear. Upload your fabric, place your logo, and
          download a factory-ready tech pack — all from your phone.
        </motion.p>

        {/* CTA */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.55 }}
          className="mt-2"
        >
          <Button size="lg" type="button">
            Get started
          </Button>
        </motion.div>
      </motion.div>

      {/* Footer note */}
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.9 }}
        style={{
          fontFamily: 'var(--font-sans)',
          color: 'var(--color-text-muted)',
        }}
        className="absolute bottom-8 text-xs text-center"
      >
        Boys' shirts · 9 sizes · PDF tech packs
      </motion.p>
    </main>
  )
}
