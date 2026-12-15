/**
 * Sign-in with a 6-digit emailed code. Pure helpers (no React) so they can be tested.
 *
 * Why a code and not a link: on iPhone the home-screen app keeps its storage apart from Safari, and
 * email links always open in Safari, so a link would sign in the wrong place. A code is typed into the
 * app itself.
 */

/** The project sends 6-digit codes (Supabase "Email OTP Length"); 7 or 8 are accepted too, in case it is changed. */
export const CODE_MIN_LENGTH = 6
export const CODE_MAX_LENGTH = 8
/** after a typed 6th or 7th digit, wait this long for another digit before checking the code by itself */
export const AUTO_CHECK_MS = 700
/** seconds before "Resend code" works again. Supabase allows one email per address per minute. */
export const RESEND_SECONDS = 60
/** Supabase codes last one hour by default; after that the saved step is forgotten. */
const PENDING_MAX_AGE_MS = 60 * 60 * 1000
const PENDING_KEY = 'kidstudio-pending-code'

/** Keeps digits only (autofill and pasting can bring spaces or dashes) and cuts to the longest code. */
export function cleanCode(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, CODE_MAX_LENGTH)
}

/** Long enough to be a code (6 to 8 digits). */
export function isCompleteCode(code: string): boolean {
  return new RegExp(`^\\d{${CODE_MIN_LENGTH},${CODE_MAX_LENGTH}}$`).test(code)
}

/**
 * Should the code be checked at once, wait a moment for another digit, or not yet?
 * - autofill or pasting brings the whole code in one go: check at once
 * - the longest length: check at once
 * - a typed 6th or 7th digit could be the end (the usual 6) or not (a longer code): wait a moment
 */
export function autoCheckMode(previous: string, next: string): 'now' | 'soon' | 'no' {
  if (!isCompleteCode(next)) return 'no'
  if (next.length - previous.length >= 2 || next.length === CODE_MAX_LENGTH) return 'now'
  return 'soon'
}

/** Whole seconds left before a new code may be asked for (0 = now). */
export function secondsLeft(sentAt: number, now: number, cooldown = RESEND_SECONDS): number {
  return Math.max(0, Math.ceil((sentAt + cooldown * 1000 - now) / 1000))
}

/** The "code was sent" step, remembered so it survives the phone reloading the app while the
 *  person is in their mail app copying the code. */
export interface PendingCode { email: string; sentAt: number }

interface Store { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

export function savePending(store: Store, p: PendingCode): void {
  try { store.setItem(PENDING_KEY, JSON.stringify(p)) } catch { /* private mode: the step is just not remembered */ }
}

export function clearPending(store: Store): void {
  try { store.removeItem(PENDING_KEY) } catch { /* ignore */ }
}

export function loadPending(store: Store, now: number): PendingCode | null {
  try {
    const raw = store.getItem(PENDING_KEY)
    if (!raw) return null
    const p = JSON.parse(raw) as Partial<PendingCode>
    if (typeof p.email !== 'string' || !p.email || typeof p.sentAt !== 'number') return null
    if (now - p.sentAt > PENDING_MAX_AGE_MS || p.sentAt > now + 60_000) return null
    return { email: p.email, sentAt: p.sentAt }
  } catch {
    return null
  }
}

/** What went wrong, in words a shop owner understands. */
export function friendlyAuthError(error: unknown, action: 'send' | 'verify'): string {
  const e = (error ?? {}) as { status?: number; code?: string; message?: string }
  const msg = (e.message ?? '').toLowerCase()
  const code = (e.code ?? '').toLowerCase()

  if (code.includes('captcha') || msg.includes('captcha')) {
    return 'The security check did not pass. Wait a moment for it to finish, then try again.'
  }
  if (e.status === 429 || code.includes('rate_limit') || msg.includes('rate limit') || msg.includes('too many')) {
    return action === 'send'
      ? 'Too many codes were asked for. Please wait a few minutes, then try again.'
      : 'Too many tries. Please wait a minute, then try again.'
  }
  if (action === 'verify') {
    if (code === 'otp_expired' || msg.includes('expired') || msg.includes('invalid')) {
      return 'That code did not work. Check the numbers, or tap "Resend code" for a new one.'
    }
    return 'Could not check the code. Check your internet and try again.'
  }
  if (code.includes('email_address_invalid') || msg.includes('invalid') && msg.includes('email')) {
    return 'That email address does not look right. Please check it.'
  }
  return 'Could not send the code. Check your email address and internet, then try again.'
}
