import { useState } from 'react'
import { motion } from 'framer-motion'
import { Mail, ArrowRight, CheckCircle } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/app/AuthProvider'
import { Button } from '@/components/ui/button'
import Turnstile, { TURNSTILE_SITE_KEY } from './Turnstile'

type Step = 'idle' | 'sent'

export default function LoginPage() {
  const { signInWithEmail } = useAuth()
  const [email, setEmail] = useState('')
  const [step, setStep] = useState<Step>('idle')
  const [loading, setLoading] = useState(false)
  const [captcha, setCaptcha] = useState<string | null>(null)
  const [captchaRound, setCaptchaRound] = useState(0)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!email.trim()) return
    if (TURNSTILE_SITE_KEY && !captcha) {
      toast.error('Please wait for the security check to finish, then try again.')
      return
    }
    setLoading(true)
    try {
      await signInWithEmail(email.trim(), captcha ?? undefined)
      setStep('sent')
    } catch {
      toast.error('Could not send the link. Check your email address and try again.')
      setCaptchaRound(n => n + 1) // a security check works only once
    } finally {
      setLoading(false)
    }
  }

  return (
    <main
      className="min-h-dvh flex flex-col items-center justify-center px-6 py-16"
      style={{ backgroundColor: 'var(--color-background)' }}
    >
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-sm"
      >
        {/* Wordmark */}
        <div className="mb-8 text-center">
          <h1
            style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}
            className="text-3xl font-semibold"
          >
            KIDSTUDIO<span style={{ color: 'var(--color-accent)' }}> AI</span>
          </h1>
          <p
            style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}
            className="text-sm mt-1"
          >
            From fabric to finished fashion
          </p>
        </div>

        {/* Card */}
        <div
          className="rounded-[14px] border p-8"
          style={{
            backgroundColor: 'var(--color-surface)',
            borderColor: 'var(--color-border)',
            boxShadow: '0 4px 24px rgba(43,42,40,0.06)',
          }}
        >
          {step === 'idle' ? (
            <>
              <h2
                style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}
                className="text-xl font-semibold mb-1"
              >
                Sign in
              </h2>
              <p
                style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}
                className="text-sm mb-6"
              >
                Enter your email and we'll send you a one-tap sign-in link. No password needed.
              </p>

              <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="email"
                    style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text)', fontSize: '0.875rem', fontWeight: 500 }}
                  >
                    Email address
                  </label>
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full h-11 px-3 rounded-xl border outline-none transition-all"
                    style={{
                      fontFamily: 'var(--font-sans)',
                      color: 'var(--color-text)',
                      backgroundColor: 'var(--color-surface)',
                      borderColor: 'var(--color-border)',
                      fontSize: '1rem',
                    }}
                    onFocus={e => (e.currentTarget.style.borderColor = 'var(--color-accent)')}
                    onBlur={e => (e.currentTarget.style.borderColor = 'var(--color-border)')}
                  />
                </div>

                <Turnstile onToken={setCaptcha} resetKey={captchaRound} />

                <Button type="submit" size="lg" className="w-full gap-2" disabled={loading || (!!TURNSTILE_SITE_KEY && !captcha)}>
                  {loading ? 'Sending…' : (
                    <>Send sign-in link <ArrowRight size={16} /></>
                  )}
                </Button>
              </form>
            </>
          ) : (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.3 }}
              className="flex flex-col items-center text-center gap-4 py-4"
            >
              <div
                className="w-14 h-14 rounded-full flex items-center justify-center"
                style={{ backgroundColor: 'var(--color-accent-soft)' }}
              >
                <CheckCircle size={28} style={{ color: 'var(--color-accent)' }} strokeWidth={1.5} />
              </div>
              <div>
                <h2
                  style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}
                  className="text-xl font-semibold mb-1"
                >
                  Check your inbox
                </h2>
                <p
                  style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}
                  className="text-sm"
                >
                  We sent a sign-in link to <strong>{email}</strong>. Tap the link in the email to continue.
                </p>
              </div>
              <button
                type="button"
                onClick={() => { setStep('idle'); setEmail('') }}
                style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)', fontSize: '0.875rem' }}
                className="underline underline-offset-2 cursor-pointer"
              >
                Use a different email
              </button>
            </motion.div>
          )}
        </div>

        {/* Email icon hint */}
        {step === 'idle' && (
          <p
            style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}
            className="text-xs text-center mt-5 flex items-center justify-center gap-1.5"
          >
            <Mail size={12} />
            A new account is created automatically on first sign-in.
          </p>
        )}
        {step === 'idle' && (
          <p
            style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}
            className="text-xs text-center mt-3 leading-relaxed"
          >
            <strong>About the AI helpers:</strong> they are optional and only run when you tap an AI button
            and agree. They send the picture or design details you choose to Google (Gemini) and, as a
            backup, Cloudflare. On Google’s free tier that content may be used to improve their products,
            so do not use the AI on anything private. The AI helpers are not meant for use in the EU/EEA,
            UK or Switzerland. By signing in you accept this.
          </p>
        )}
      </motion.div>
    </main>
  )
}
