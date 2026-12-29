/**
 * Runs a real Edge Function file in the tests. Deno is replaced by a small stand-in,
 * and the Supabase client by one that talks to the test database as the service role,
 * as the real function does. Calls to AI services and Brevo are recorded, not sent.
 */
import type { PGlite } from '@electric-sql/pglite'
import { vi } from 'vitest'
import { as } from './db'

export interface Session { id: string; email: string; confirmed?: boolean }

export const state = {
  db: null as unknown as PGlite,
  env: {} as Record<string, string>,
  sessions: new Map<string, Session>(),
}

/** A token shaped like Supabase's: getUser checks it, `amr` says how the person signed in. */
export function signIn(session: Session, method = 'otp'): string {
  const token = `x.${Buffer.from(JSON.stringify({ sub: session.id, amr: [{ method }], n: state.sessions.size })).toString('base64url')}.x`
  state.sessions.set(token, session)
  return token
}

function table(name: string) {
  const filters: [string, unknown][] = []
  let columns = '*'
  let change: Record<string, unknown> | null = null
  let order = ''
  let limit = ''
  const where = (start: number) => filters.length ? ` where ${filters.map(([c], i) => `${c} = $${start + i + 1}`).join(' and ')}` : ''
  const run = async () => {
    try {
      const values = filters.map(f => f[1])
      if (change) {
        const set = Object.keys(change)
        await as(state.db, 'service_role', null,
          `update public.${name} set ${set.map((c, i) => `${c} = $${i + 1}`).join(', ')}${where(set.length)}`, [...Object.values(change), ...values])
        return { data: null, error: null }
      }
      const { rows } = await as(state.db, 'service_role', null, `select ${columns} from public.${name}${where(0)}${order}${limit}`, values)
      return { data: rows, error: null }
    } catch (error) {
      return { data: null, error: { message: (error as Error).message } }
    }
  }
  const query = {
    select(list: string) { columns = list; return query },
    update(values: Record<string, unknown>) { change = values; return query },
    upsert: async () => ({ error: null }),
    eq(column: string, value: unknown) { filters.push([column, value]); return query },
    order(column: string, o: { ascending: boolean }) { order = ` order by ${column} ${o.ascending ? 'asc' : 'desc'}`; return query },
    limit(n: number) { limit = ` limit ${n}`; return query },
    maybeSingle: async () => { const r = await run(); return { data: r.data?.[0] ?? null, error: r.error } },
    then: (resolve: (value: Awaited<ReturnType<typeof run>>) => unknown, reject?: (e: unknown) => unknown) => run().then(resolve, reject),
  }
  return query
}

export const fakeClient = () => ({
  auth: {
    getUser: async (token: string) => {
      const s = state.sessions.get(token)
      return { data: { user: s ? { id: s.id, email: s.email, email_confirmed_at: s.confirmed === false ? null : '2026-01-01' } : null } }
    },
  },
  from: table,
  rpc: async (fn: string, args: Record<string, unknown> = {}) => {
    const names = Object.keys(args)
    const call = `public.${fn}(${names.map((n, i) => `${n} => $${i + 1}`).join(', ')})`
    try {
      const set = fn === 'admin_list_accounts'
      const { rows } = await as<Record<string, unknown>>(state.db, 'service_role', null,
        set ? `select * from ${call}` : `select ${call} as value`, Object.values(args))
      return { data: set ? rows : rows[0].value, error: null }
    } catch (error) {
      return { data: null, error: { message: (error as Error).message } }
    }
  },
})

export async function loadFunction(load: () => Promise<unknown>) {
  let handler!: (request: Request) => Promise<Response>
  vi.stubGlobal('Deno', { env: { get: (key: string) => state.env[key] }, serve: (h: typeof handler) => { handler = h } })
  vi.resetModules()
  await load()
  return async (token: string | null, body: unknown, headers: Record<string, string> = {}) => {
    const response = await handler(new Request('https://project.supabase.co/functions/v1/f', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }), ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }))
    return { status: response.status, headers: response.headers, data: await response.json() }
  }
}
