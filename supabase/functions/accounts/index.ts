/**
 * KIDSTUDIO accounts — Supabase Edge Function.
 *
 *   me      any signed-in person: their status, whether they are the admin, and
 *           (first time for a pending account) an email to the admin
 *   list    admin: every account and the log
 *   decide  admin: approve, decline or remove access, and email the person
 *   client  admin: mark an approved account as the client, or unmark it
 *
 * Who the admin is comes from the secret ADMIN_EMAIL only. The app cannot set it,
 * and a link in an email changes nothing: every decision needs a signed-in admin.
 *
 * Secrets: ADMIN_EMAIL, BREVO_API_KEY, MAIL_FROM (a sender verified in Brevo),
 * APP_URL (optional), ALLOWED_ORIGINS (optional, comma separated).
 * Kept in ONE file so it can be pasted into the Supabase dashboard editor.
 */
import { createClient } from 'npm:@supabase/supabase-js@2'

const DEFAULT_APP_URL = 'https://kidstudio.sharmeel33.workers.dev'
const MAX_BODY_BYTES = 2_000
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const appUrl = () => (Deno.env.get('APP_URL') || DEFAULT_APP_URL).replace(/\/$/, '')

function corsFor(request: Request): Record<string, string> {
  const allowed = (Deno.env.get('ALLOWED_ORIGINS') || `${DEFAULT_APP_URL},http://localhost:5173,http://localhost:4173`)
    .split(',').map(o => o.trim()).filter(Boolean)
  const origin = request.headers.get('Origin') ?? ''
  return {
    'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  }
}

function secretKey(): string {
  const all = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}')
  // SECRET_KEY_NAME chooses another of the project's secret keys, so one can be replaced without a gap
  const wanted = Deno.env.get('SECRET_KEY_NAME') || 'default'
  const name = all[wanted] ? wanted : 'default'
  console.log(`database key in use: ${all[name] ? name : 'legacy service_role'}`) // the name only, never the key
  return all[name] ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
}

/** The body as text, stopping as soon as it is larger than allowed. */
async function readLimited(request: Request, max: number): Promise<string | null> {
  if (Number(request.headers.get('Content-Length') ?? 0) > max) return null
  const reader = request.body?.getReader()
  if (!reader) return ''
  const decoder = new TextDecoder()
  let size = 0
  let text = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return text + decoder.decode()
    size += value.byteLength
    if (size > max) {
      await reader.cancel()
      return null
    }
    text += decoder.decode(value, { stream: true })
  }
}

/** How this session was signed in. The token was already checked by getUser. */
function signInMethods(token: string): string[] {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const claims = JSON.parse(atob(part.padEnd(Math.ceil(part.length / 4) * 4, '=')))
    return (claims.amr ?? []).map((m: { method?: string }) => m.method ?? '')
  } catch {
    return []
  }
}

/**
 * The admin is the confirmed ADMIN_EMAIL account, signed in with an emailed code.
 * The code rule means a password account made with that address can never pass.
 */
function isAdmin(user: { email?: string; email_confirmed_at?: string | null }, token: string): boolean {
  const admin = (Deno.env.get('ADMIN_EMAIL') ?? '').trim().toLowerCase()
  return !!admin
    && user.email?.toLowerCase() === admin
    && !!user.email_confirmed_at
    && signInMethods(token).some(m => m === 'otp' || m === 'magiclink')
}

/** A plain-text email through Brevo. false = not sent; nothing else depends on it. */
async function sendMail(to: string, subject: string, text: string): Promise<boolean> {
  const key = Deno.env.get('BREVO_API_KEY')
  const from = Deno.env.get('MAIL_FROM')
  if (!key || !from) {
    console.error('email not sent: BREVO_API_KEY or MAIL_FROM is not set')
    return false
  }
  try {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': key, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({ sender: { email: from, name: 'KIDSTUDIO AI' }, to: [{ email: to }], subject, textContent: text }),
    })
    if (!response.ok) console.error(`email not sent: Brevo answered ${response.status}`)
    return response.ok
  } catch (error) {
    console.error(`email not sent: ${(error as Error).name}`)
    return false
  }
}

const MAIL = {
  approve: () => ['Your KIDSTUDIO account is approved', `Your account is approved. Sign in here: ${appUrl()}/login`],
  decline: () => ['Your KIDSTUDIO account request', 'Your request for a KIDSTUDIO account was not approved.'],
  remove: () => ['Your KIDSTUDIO access has ended', 'Your access to KIDSTUDIO has been removed.'],
} as const

async function handle(request: Request, reply: (body: object, status?: number) => Response): Promise<Response> {
  const db = createClient(Deno.env.get('SUPABASE_URL')!, secretKey(), { auth: { persistSession: false } })

  const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? ''
  const { data: auth } = await db.auth.getUser(token)
  const user = auth?.user
  if (!user) return reply({ ok: false, code: 'signed_out' }, 401)

  const text = await readLimited(request, MAX_BODY_BYTES)
  if (text === null) return reply({ ok: false, code: 'too_large' }, 413)
  let body: { action?: unknown; userId?: unknown; decision?: unknown; isClient?: unknown }
  try { body = JSON.parse(text || '{}') ?? {} } catch { return reply({ ok: false, code: 'failed' }, 400) }

  const admin = isAdmin(user, token)

  const accounts = async () => {
    const { data, error } = await db.rpc('admin_list_accounts')
    if (error) throw new Error(`admin_list_accounts: ${error.message}`)
    return data as { user_id: string; email: string; status: string }[]
  }

  if (body.action === 'me') {
    const own = await db.from('account_status').select('status').eq('user_id', user.id).maybeSingle()
    if (own.error) throw new Error(`account_status: ${own.error.message}`)
    const status = own.data?.status ?? 'pending'
    const adminEmail = (Deno.env.get('ADMIN_EMAIL') ?? '').trim()

    if (!admin && status === 'pending' && user.email_confirmed_at && adminEmail) {
      const claim = await db.rpc('claim_request_email', { p_user: user.id })
      if (claim.data === true) {
        const sent = await sendMail(adminEmail, 'KIDSTUDIO: new account request',
          `${user.email} has asked for an account.\n\nReview it (you must be signed in):\n${appUrl()}/admin`)
        // not sent: give the claim back, so it is tried again next time; the request is on the page either way
        if (!sent) await db.from('account_status').update({ notified_at: null }).eq('user_id', user.id)
      }
    }
    const pending = admin ? (await accounts()).filter(a => a.status === 'pending' && a.user_id !== user.id).length : undefined
    return reply({ ok: true, status, isAdmin: admin, ...(admin && { pending }) })
  }

  if (body.action !== 'list' && body.action !== 'decide' && body.action !== 'client') return reply({ ok: false, code: 'failed' }, 400)
  if (!admin) return reply({ ok: false, code: 'not_admin' }, 403)

  if (body.action === 'list') {
    const log = await db.from('account_log').select('user_email, action, admin_email, at').order('at', { ascending: false }).limit(100)
    if (log.error) throw new Error(`account_log: ${log.error.message}`)
    return reply({ ok: true, accounts: (await accounts()).filter(a => a.user_id !== user.id), log: log.data })
  }

  if (body.action === 'client') {
    const { userId, isClient } = body
    if (typeof userId !== 'string' || !UUID.test(userId) || typeof isClient !== 'boolean') return reply({ ok: false, code: 'failed' }, 400)
    const set = await db.rpc('admin_set_client', { p_user: userId, p_client: isClient, p_admin: user.id, p_admin_email: user.email })
    if (set.error) return reply({ ok: false, code: 'refused', message: set.error.message }, 409)
    return reply({ ok: true, changed: set.data })
  }

  const { userId, decision } = body
  if (typeof userId !== 'string' || !UUID.test(userId) || typeof decision !== 'string' || !Object.hasOwn(MAIL, decision)) {
    return reply({ ok: false, code: 'failed' }, 400)
  }
  const done = await db.rpc('admin_decide', { p_user: userId, p_decision: decision, p_admin: user.id, p_admin_email: user.email })
  if (done.error) return reply({ ok: false, code: 'refused', message: done.error.message }, 409)
  if (!done.data) return reply({ ok: true, changed: false, emailed: false })
  const [subject, message] = MAIL[decision as keyof typeof MAIL]()
  return reply({ ok: true, changed: true, emailed: await sendMail(done.data as string, subject, message) })
}

Deno.serve(async request => {
  const cors = corsFor(request)
  const reply = (body: object, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (request.method !== 'POST') return reply({ ok: false, code: 'failed' }, 405)
  try {
    return await handle(request, reply)
  } catch (error) {
    console.error((error as Error).message)
    return reply({ ok: false, code: 'failed' }, 500)
  }
})
