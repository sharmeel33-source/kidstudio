// @vitest-environment node
/** Direct calls to the two Edge Functions, with every kind of account. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { addUser, as, AS_LIVE, createDatabase, sql } from './db'
import { fakeClient, loadFunction, signIn, state, type Session } from './edge'

vi.mock('npm:@supabase/supabase-js@2', () => ({ createClient: () => fakeClient() }))

type Who = 'admin' | 'client' | 'member' | 'pending' | 'declined' | 'removed'
const people = {} as Record<Who, Session>
const tokens = {} as Record<Who, string>

let ai: Awaited<ReturnType<typeof loadFunction>>
let accounts: Awaited<ReturnType<typeof loadFunction>>

/** Everything the functions sent out. */
let sent: { url: string; body: string }[] = []
let mailWorks = true
let person: string | Error = 'no'
const picture = 'A'.repeat(3000)

const fakeFetch = async (url: string | URL, init?: RequestInit) => {
  const address = String(url)
  const body = typeof init?.body === 'string' ? init.body : ''
  sent.push({ url: address, body })
  if (address.includes('brevo')) return new Response('{}', { status: mailWorks ? 201 : 500 })
  if (body.includes('Does this picture show a person?')) {
    if (person instanceof Error) return new Response('no', { status: 500 })
    return Response.json({ result: { response: JSON.stringify({ person }), choices: [{ message: { content: JSON.stringify({ person }) } }] }, success: true })
  }
  return Response.json({ result: { image: picture }, success: true })
}

const drawings = () => sent.filter(s => s.url.includes('flux-2-klein'))
const emails = () => sent.filter(s => s.url.includes('brevo')).map(s => JSON.parse(s.body))
const images = [{ mime_type: 'image/jpeg', data: picture }]
const model = { action: 'model', who: 'boy5', images }
const statusOf = async (id: string) =>
  (await state.db.query<{ status: string }>('select status from public.account_status where user_id = $1', [id])).rows[0].status

beforeAll(async () => {
  // as live: the secret key's role gets only what a SQL file grants it by name
  state.db = await createDatabase(AS_LIVE, { automaticGrants: false })
  const make = async (who: Who) => {
    people[who] = { id: await addUser(state.db, `${who}@example.com`), email: `${who}@example.com` }
    tokens[who] = signIn(people[who])
  }
  await make('admin')
  await make('client')
  await state.db.exec(sql('approval.sql'))
  await state.db.query('update public.account_status set is_client = true where user_id = $1', [people.client.id])
  for (const who of ['member', 'pending', 'declined', 'removed'] as const) await make(who)
  const decide = (who: Who, decision: string) => as(state.db, 'service_role', null,
    'select public.admin_decide($1, $2, $3, $4)', [people[who].id, decision, people.admin.id, people.admin.email])
  await decide('member', 'approve')
  await decide('declined', 'decline')
  await decide('removed', 'approve')
  await decide('removed', 'remove')

  state.env = {
    SUPABASE_URL: 'https://project.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'test',
    ADMIN_EMAIL: 'Admin@Example.com', BREVO_API_KEY: 'test', MAIL_FROM: 'studio@example.com',
    CLOUDFLARE_ACCOUNT_ID: 'test', CLOUDFLARE_API_TOKEN: 'test', GEMINI_API_KEY: 'test',
  }
  vi.stubGlobal('fetch', fakeFetch)
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
  ai = await loadFunction(() => import('../supabase/functions/ai-advisor/index.ts'))
  accounts = await loadFunction(() => import('../supabase/functions/accounts/index.ts'))
}, 60_000)

afterAll(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

beforeEach(async () => {
  sent = []
  mailWorks = true
  person = 'no'
  await state.db.exec('delete from public.ai_usage')
})

describe('the AI function', () => {
  const calls = [
    { action: 'usage' },
    { action: 'background', scene: 'studio' },
    model,
    { kind: 'colour', facts: {}, images },
  ]

  it.each(['pending', 'declined', 'removed'] as const)('refuses every action to a %s account and sends nothing out', async who => {
    for (const body of calls) {
      const reply = await ai(tokens[who], body)
      expect([reply.status, reply.data.code]).toEqual([403, 'not_approved'])
    }
    expect(sent).toEqual([])
  })

  it('refuses a caller with no sign-in or a made-up one', async () => {
    for (const token of [null, 'x.y.z']) expect((await ai(token, { action: 'usage' })).status).toBe(401)
  })

  it('ignores an approval claimed inside the request', async () => {
    const reply = await ai(tokens.pending, { action: 'usage', status: 'approved', user_id: people.member.id, is_client: true })
    expect(reply.status).toBe(403)
  })

  it('makes a model picture for an approved account after the person check', async () => {
    const reply = await ai(tokens.member, model)
    expect(reply.data.ok).toBe(true)
    expect(drawings()).toHaveLength(1)
  })

  it.each(['yes', 'unsure', 'maybe', ''])('refuses the picture when the check answers "%s"', async answer => {
    person = answer
    const reply = await ai(tokens.member, model)
    expect(reply.data).toMatchObject({ ok: false, code: 'person' })
    expect(drawings()).toEqual([])
  })

  it('refuses the picture when the check itself fails', async () => {
    person = new Error('down')
    expect((await ai(tokens.member, model)).data).toMatchObject({ ok: false, code: 'check_failed' })
    expect(drawings()).toEqual([])
  })

  it('sends no picture to Google', async () => {
    await ai(tokens.member, model)
    expect(sent.filter(s => s.url.includes('googleapis'))).toEqual([])
  })

  it('stops at the daily limit of each account', async () => {
    for (let i = 0; i < 20; i++) expect((await ai(tokens.member, model)).data.ok).toBe(true)
    expect((await ai(tokens.member, model)).data).toMatchObject({ ok: false, code: 'limit' })
    expect((await ai(tokens.client, model)).data.ok).toBe(true)
  })

  it('refuses a request that is too large, even when its length is not announced', async () => {
    const huge = JSON.stringify({ kind: 'x', facts: { pad: 'x'.repeat(4_000_000) } })
    expect((await ai(tokens.member, huge)).status).toBe(413)
  })

  it('only names our own website to browsers', async () => {
    const reply = await ai(tokens.member, { action: 'usage' }, { Origin: 'https://evil.example' })
    expect(reply.headers.get('Access-Control-Allow-Origin')).toBe('https://kidstudio.sharmeel33.workers.dev')
  })
})

describe('the grants the server code relies on, without any automatic ones', () => {
  it('has them for the new tables and the AI cache', async () => {
    const can = async (table: string, what: string) => (await state.db.query<{ ok: boolean }>(
      'select has_table_privilege($1, $2, $3) as ok', ['service_role', `public.${table}`, what])).rows[0].ok
    for (const [table, list] of [['account_status', ['SELECT', 'UPDATE']], ['account_log', ['SELECT']],
      ['ai_cache', ['SELECT', 'INSERT', 'UPDATE']]] as const) {
      for (const what of list) expect(await can(table, what), `${table} ${what}`).toBe(true)
    }
    expect(await can('fabrics', 'SELECT')).toBe(false) // the server code never needs it
  })

  it('uses the secret key chosen by name, and logs only the name', async () => {
    Object.assign(state.env, { SUPABASE_SECRET_KEYS: '{"default":"sb_secret_old","second":"sb_secret_new"}', SECRET_KEY_NAME: 'second' })
    for (const call of [ai, accounts]) {
      vi.mocked(console.log).mockClear()
      await call(tokens.member, { action: call === ai ? 'usage' : 'me' })
      const lines = vi.mocked(console.log).mock.calls.join()
      expect(lines).toContain('database key in use: second')
      expect(lines).not.toContain('sb_secret_')
    }
    delete state.env.SUPABASE_SECRET_KEYS
    delete state.env.SECRET_KEY_NAME
  })
})

describe('the accounts function', () => {
  const approvePending = () => ({ action: 'decide', userId: people.pending.id, decision: 'approve' })

  it.each(['pending', 'declined', 'removed', 'member', 'client'] as const)('refuses admin actions from a %s account', async who => {
    for (const body of [{ action: 'list' }, approvePending(), { action: 'decide', userId: people[who].id, decision: 'approve' }]) {
      const reply = await accounts(tokens[who], body)
      expect([reply.status, reply.data.code]).toEqual([403, 'not_admin'])
    }
    expect(await statusOf(people.pending.id)).toBe('pending')
    expect(sent).toEqual([])
  })

  it('refuses the admin address when it did not sign in with an emailed code', async () => {
    const reply = await accounts(signIn(people.admin, 'password'), approvePending())
    expect(reply.status).toBe(403)
  })

  it('refuses the admin address when the email is not confirmed', async () => {
    expect((await accounts(signIn({ ...people.admin, confirmed: false }), approvePending())).status).toBe(403)
  })

  it('has no admin at all when ADMIN_EMAIL is not set', async () => {
    const saved = state.env.ADMIN_EMAIL
    state.env.ADMIN_EMAIL = ''
    expect((await accounts(tokens.admin, { action: 'list' })).status).toBe(403)
    state.env.ADMIN_EMAIL = saved
  })

  it('changes nothing without a signed-in admin, as when a link is only opened', async () => {
    expect((await accounts(null, approvePending())).status).toBe(401)
    expect(await statusOf(people.pending.id)).toBe('pending')
  })

  it('tells a person their own status and nothing about others', async () => {
    const reply = await accounts(tokens.declined, { action: 'me', userId: people.pending.id })
    expect(reply.data).toEqual({ ok: true, status: 'declined', isAdmin: false })
  })

  it('emails the admin about a new request once, with a link to /admin', async () => {
    await accounts(tokens.pending, { action: 'me' })
    await accounts(tokens.pending, { action: 'me' })
    expect(emails()).toHaveLength(1)
    expect(emails()[0].to).toEqual([{ email: 'Admin@Example.com' }])
    expect(emails()[0].textContent).toContain('https://kidstudio.sharmeel33.workers.dev/admin')
  })

  it('keeps the request on the page when the email fails, and tries again later', async () => {
    await state.db.query('update public.account_status set notified_at = null where user_id = $1', [people.pending.id])
    mailWorks = false
    expect((await accounts(tokens.pending, { action: 'me' })).data.status).toBe('pending')
    const list = await accounts(tokens.admin, { action: 'list' })
    expect(list.data.accounts.find((a: { user_id: string }) => a.user_id === people.pending.id).status).toBe('pending')
    expect((await accounts(tokens.admin, { action: 'me' })).data.pending).toBe(1)
    mailWorks = true
    await accounts(tokens.pending, { action: 'me' })
    expect(emails()).toHaveLength(2)
  })

  it('lets the admin approve, decline and remove, emails the person and logs it', async () => {
    const decide = (decision: string) => accounts(tokens.admin, { action: 'decide', userId: people.pending.id, decision })
    expect((await decide('decline')).data).toEqual({ ok: true, changed: true, emailed: true })
    expect((await decide('approve')).data.changed).toBe(true)
    expect((await decide('approve')).data.changed).toBe(false)
    expect((await ai(tokens.pending, { action: 'usage' })).status).toBe(200)
    mailWorks = false
    expect((await decide('remove')).data).toEqual({ ok: true, changed: true, emailed: false })
    expect((await ai(tokens.pending, { action: 'usage' })).status).toBe(403)
    expect(emails().map(e => e.to[0].email)).toEqual(Array(3).fill('pending@example.com'))
    const log = (await accounts(tokens.admin, { action: 'list' })).data.log
      .filter((e: { user_email: string }) => e.user_email === 'pending@example.com')
    expect(log.map((e: { action: string }) => e.action)).toEqual(['removed', 'approved', 'declined'])
    expect(log[0].admin_email).toBe('admin@example.com')
    expect(log[0].at).toBeTruthy()
  })

  it('lets only the admin switch the client on, for approved accounts, and logs it', async () => {
    const set = (token: string, id: string, isClient: boolean) => accounts(token, { action: 'client', userId: id, isClient })
    for (const who of ['member', 'pending', 'declined'] as const) expect((await set(tokens[who], people[who].id, true)).status).toBe(403)
    expect((await set(tokens.admin, people.declined.id, true)).status).toBe(409)
    expect((await set(tokens.admin, people.member.id, true)).data).toEqual({ ok: true, changed: true })
    expect((await set(tokens.admin, people.member.id, true)).data).toEqual({ ok: true, changed: false })
    expect((await ai(tokens.member, { action: 'usage' })).data.limit).toBe(100)
    expect((await set(tokens.admin, people.member.id, false)).data.changed).toBe(true)
    expect((await ai(tokens.member, { action: 'usage' })).data.limit).toBe(20)
    const log = (await accounts(tokens.admin, { action: 'list' })).data.log.map((e: { action: string }) => e.action)
    expect(log.slice(0, 2)).toEqual(['client_off', 'client_on'])
  })

  it('refuses nonsense and the admin’s own account', async () => {
    for (const body of [
      { action: 'decide', userId: "' or 1=1", decision: 'approve' },
      { action: 'decide', userId: people.member.id, decision: 'constructor' },
      { action: 'become_admin' },
    ]) expect((await accounts(tokens.admin, body)).status).toBe(400)
    expect((await accounts(tokens.admin, { action: 'decide', userId: people.admin.id, decision: 'remove' })).status).toBe(409)
  })
})
