import { useEffect, useRef } from 'react'

/**
 * Cloudflare Turnstile (free CAPTCHA). Loads Cloudflare's script on demand; no package.
 * The SITE key is public by design. The SECRET key lives only in Supabase.
 * Without a site key nothing is shown (local development).
 */
export const TURNSTILE_SITE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) || ''

interface TurnstileApi {
  render: (el: HTMLElement, options: Record<string, unknown>) => string
  reset: (id?: string) => void
  remove: (id?: string) => void
}
declare global { interface Window { turnstile?: TurnstileApi } }

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
let scriptReady: Promise<void> | null = null
function loadScript(): Promise<void> {
  scriptReady ??= new Promise((resolve, reject) => {
    const tag = document.createElement('script')
    tag.src = SCRIPT
    tag.async = true
    tag.onload = () => resolve()
    tag.onerror = () => { scriptReady = null; reject(new Error('Turnstile did not load')) }
    document.head.appendChild(tag)
  })
  return scriptReady
}

interface Props {
  onToken: (token: string | null) => void
  /** change this number to ask for a fresh check (a token works only once) */
  resetKey: number
}

export default function Turnstile({ onToken, resetKey }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const widget = useRef<string | null>(null)
  const report = useRef(onToken)
  report.current = onToken

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY || !box.current) return
    let gone = false
    loadScript().then(() => {
      if (gone || !box.current || !window.turnstile) return
      widget.current = window.turnstile.render(box.current, {
        sitekey: TURNSTILE_SITE_KEY,
        callback: (token: string) => report.current(token),
        'expired-callback': () => report.current(null),
        'error-callback': () => report.current(null),
      })
    }).catch(() => report.current(null))
    return () => {
      gone = true
      if (widget.current) window.turnstile?.remove(widget.current)
      widget.current = null
    }
  }, [])

  useEffect(() => {
    if (resetKey > 0 && widget.current) { report.current(null); window.turnstile?.reset(widget.current) }
  }, [resetKey])

  if (!TURNSTILE_SITE_KEY) return null
  return <div ref={box} className="flex justify-center" />
}
