import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Mail, ArrowRight, MailCheck } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/app/AuthProvider'
import { pageAfterLogin } from '@/app/afterLogin'
import { Button } from '@/components/ui/button'
import Turnstile, { TURNSTILE_SITE_KEY } from './Turnstile'
import {
  AUTO_CHECK_MS, autoCheckMode, cleanCode, isCompleteCode, secondsLeft, loadPending, savePending, clearPending,
  friendlyAuthError,
} from './codeSignIn'

type Step = 'email' | 'code'

const inputStyle = {
  fontFamily: 'var(--font-sans)',
  color: 'var(--color-text)',
  backgroundColor: 'var(--color-surface)',
  borderColor: 'var(--color-border)',
} as const

/** The security check (Turnstile) with a retry button when it cannot load, for example when offline. */
function SecurityCheck({ onToken, round, onRetry }: { onToken: (t: string | null) => void; round: number; onRetry: () => void }) {
  const [failed, setFailed] = useState(false)
  if (!TURNSTILE_SITE_KEY) return null
  return (
    <div className="flex flex-col items-center gap-2">
      <Turnstile
        onToken={t => { if (t) setFailed(false); onToken(t) }}
        onError={() => setFailed(true)}
        resetKey={round}
      />
      {failed && (
        <p role="alert" className="text-sm text-center" style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-danger)' }}>
          The security check could not load.{' '}
          <button
            type="button"
            onClick={() => { setFailed(false); onRetry() }}
            className="underline underline-offset-2 cursor-pointer min-h-11 px-1"
          >
            Try again
          </button>
        </p>
      )}
    </div>
  )
}

export default function LoginPage() {
  const { user, sendEmailCode, verifyEmailCode } = useAuth()
  const navigate = useNavigate()

  // If the phone reloaded the app while the person was in their mail app, pick up where they were.
  const [pending] = useState(() => loadPending(window.localStorage, Date.now()))
  const [email, setEmail] = useState(pending?.email ?? '')
  const [step, setStep] = useState<Step>(pending ? 'code' : 'email')
  const [sentAt, setSentAt] = useState(pending?.sentAt ?? 0)
  const [now, setNow] = useState(() => Date.now())
  const [code, setCode] = useState('')
  const [codeError, setCodeError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [captcha, setCaptcha] = useState<string | null>(null)
  const [captchaRound, setCaptchaRound] = useState(0)
  const codeInput = useRef<HTMLInputElement>(null)
  const busy = useRef(false) // stops a double tap or an autofill plus a tap from checking twice
  const autoTimer = useRef<number | undefined>(undefined)

  // already signed in (or just signed in): go to the app
  useEffect(() => {
    if (user) navigate(pageAfterLogin(), { replace: true })
  }, [user, navigate])

  // tick once a second on the code step, for the "Resend code in N s" countdown
  useEffect(() => {
    if (step !== 'code') return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [step])

  useEffect(() => {
    if (step === 'code') codeInput.current?.focus()
  }, [step])

  useEffect(() => () => window.clearTimeout(autoTimer.current), [])

  const waitLeft = secondsLeft(sentAt, now)
  const checkReady = !TURNSTILE_SITE_KEY || !!captcha

  /** Emails a code. Used for the first send and for "Resend code". */
  async function sendCode(address: string): Promise<boolean> {
    if (!checkReady) {
      toast.error('Please wait for the security check to finish, then try again.')
      return false
    }
    setSending(true)
    try {
      await sendEmailCode(address, captcha ?? undefined)
      const t = Date.now()
      setSentAt(t)
      setNow(t)
      savePending(window.localStorage, { email: address, sentAt: t })
      return true
    } catch (err) {
      toast.error(friendlyAuthError(err, 'send'))
      return false
    } finally {
      setSending(false)
      setCaptcha(null)
      setCaptchaRound(n => n + 1) // a security check works only once
    }
  }

  async function handleSendFirst(e: React.FormEvent) {
    e.preventDefault()
    const address = email.trim().toLowerCase()
    if (!address || busy.current) return
    busy.current = true
    try {
      if (await sendCode(address)) {
        setEmail(address)
        setCode('')
        setCodeError(null)
        setStep('code')
      }
    } finally {
      busy.current = false
    }
  }

  async function handleResend() {
    if (busy.current || waitLeft > 0) return
    busy.current = true
    try {
      if (await sendCode(email)) {
        setCode('')
        setCodeError(null)
        toast.success('A new code is on its way. Use the newest one.')
        codeInput.current?.focus()
      }
    } finally {
      busy.current = false
    }
  }

  async function checkCode(value: string) {
    window.clearTimeout(autoTimer.current)
    if (busy.current || !isCompleteCode(value)) return
    busy.current = true
    setVerifying(true)
    setCodeError(null)
    try {
      await verifyEmailCode(email, value)
      clearPending(window.localStorage)
      // the app notices the new session and the effect above moves on to the dashboard
    } catch (err) {
      setCodeError(friendlyAuthError(err, 'verify'))
      setCode('')
      codeInput.current?.focus()
    } finally {
      busy.current = false
      setVerifying(false)
    }
  }

  function handleCodeChange(raw: string) {
    const clean = cleanCode(raw)
    window.clearTimeout(autoTimer.current)
    setCode(clean)
    if (codeError) setCodeError(null)
    const mode = autoCheckMode(code, clean)
    if (mode === 'now') void checkCode(clean) // autofill or paste brings the whole code at once
    else if (mode === 'soon') autoTimer.current = window.setTimeout(() => void checkCode(clean), AUTO_CHECK_MS)
  }

  function useDifferentEmail() {
    clearPending(window.localStorage)
    setStep('email')
    setCode('')
    setCodeError(null)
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
          {step === 'email' ? (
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
                Enter your email and we'll send you a 6-digit code. No password needed.
              </p>

              <form onSubmit={handleSendFirst} className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="email"
                    style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text)', fontSize: '0.875rem', fontWeight: 500 }}
                  >
                    Email address
                  </label>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    required
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full h-11 px-3 rounded-xl border outline-none transition-all"
                    style={{ ...inputStyle, fontSize: '1rem' }}
                    onFocus={e => (e.currentTarget.style.borderColor = 'var(--color-accent)')}
                    onBlur={e => (e.currentTarget.style.borderColor = 'var(--color-border)')}
                  />
                </div>

                <SecurityCheck onToken={setCaptcha} round={captchaRound} onRetry={() => setCaptchaRound(n => n + 1)} />

                <Button type="submit" size="lg" className="w-full gap-2" disabled={sending || !checkReady}>
                  {sending ? 'Sending…' : (
                    <>Send code <ArrowRight size={16} /></>
                  )}
                </Button>
              </form>
            </>
          ) : (
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.25 }}
              className="flex flex-col gap-4"
            >
              <div className="flex flex-col items-center text-center gap-3">
                <div
                  className="w-14 h-14 rounded-full flex items-center justify-center"
                  style={{ backgroundColor: 'var(--color-accent-soft)' }}
                >
                  <MailCheck size={28} style={{ color: 'var(--color-accent)' }} strokeWidth={1.5} />
                </div>
                <div>
                  <h2
                    style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}
                    className="text-xl font-semibold mb-1"
                  >
                    Enter the 6-digit code
                  </h2>
                  <p
                    style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}
                    className="text-sm"
                  >
                    We emailed a code to <strong style={{ color: 'var(--color-text)' }}>{email}</strong>.
                    It can take a minute. Check your spam folder too.
                  </p>
                </div>
              </div>

              <form
                onSubmit={e => { e.preventDefault(); void checkCode(code) }}
                className="flex flex-col gap-3"
              >
                <label htmlFor="code" className="sr-only">Code from the email</label>
                <input
                  ref={codeInput}
                  id="code"
                  name="code"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="one-time-code"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="go"
                  value={code}
                  onChange={e => handleCodeChange(e.target.value)}
                  placeholder="······"
                  disabled={verifying}
                  aria-invalid={!!codeError}
                  aria-describedby={codeError ? 'code-error' : undefined}
                  className="w-full h-14 px-3 rounded-xl border outline-none transition-all text-center"
                  style={{
                    ...inputStyle,
                    fontSize: '1.75rem',
                    letterSpacing: '0.4em',
                    paddingLeft: '0.4em', // balances the spacing after the last digit
                    borderColor: codeError ? 'var(--color-danger)' : 'var(--color-border)',
                  }}
                  onFocus={e => (e.currentTarget.style.borderColor = codeError ? 'var(--color-danger)' : 'var(--color-accent)')}
                  onBlur={e => (e.currentTarget.style.borderColor = codeError ? 'var(--color-danger)' : 'var(--color-border)')}
                />
                {codeError && (
                  <p
                    id="code-error"
                    role="alert"
                    className="text-sm text-center"
                    style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-danger)' }}
                  >
                    {codeError}
                  </p>
                )}

                <Button type="submit" size="lg" className="w-full gap-2" disabled={verifying || !isCompleteCode(code)}>
                  {verifying ? 'Checking…' : (
                    <>Sign in <ArrowRight size={16} /></>
                  )}
                </Button>
              </form>

              <SecurityCheck onToken={setCaptcha} round={captchaRound} onRetry={() => setCaptchaRound(n => n + 1)} />

              <div className="flex flex-col items-center gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  className="w-full"
                  onClick={handleResend}
                  disabled={sending || verifying || waitLeft > 0 || !checkReady}
                >
                  {sending ? 'Sending…' : waitLeft > 0 ? `Resend code in ${waitLeft} s` : 'Resend code'}
                </Button>
                <button
                  type="button"
                  onClick={useDifferentEmail}
                  style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)', fontSize: '0.875rem' }}
                  className="underline underline-offset-2 cursor-pointer min-h-11 px-3"
                >
                  Use a different email
                </button>
              </div>
            </motion.div>
          )}
        </div>

        {/* Email icon hint */}
        {step === 'email' && (
          <p
            style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}
            className="text-xs text-center mt-5 flex items-center justify-center gap-1.5"
          >
            <Mail size={12} />
            New accounts need approval. You get an email when yours is decided.
          </p>
        )}
        {step === 'email' && (
          // a full page load on purpose: the demo starts without the sign-in or database code
          <a href="/demo" className="mt-3 flex min-h-11 items-center justify-center text-sm font-medium underline underline-offset-2"
            style={{ color: 'var(--color-accent)', fontFamily: 'var(--font-sans)' }}>
            View demo (no account needed)
          </a>
        )}
        {step === 'email' && (
          <p
            style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}
            className="text-xs text-center mt-3 leading-relaxed"
          >
            <strong>About the AI helpers:</strong> they are optional and only run when you tap an AI button
            and agree. Pictures you choose go to Cloudflare’s AI, which says it does not train on them.
            Design details in words may go to Google (Gemini), and on Google’s free tier may be used to
            improve their products. Do not use the AI on anything private. The AI helpers are not meant for use in the EU/EEA,
            UK or Switzerland. By signing in you accept this.
          </p>
        )}
      </motion.div>
    </main>
  )
}
