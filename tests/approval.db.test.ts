// @vitest-environment node
/**
 * Tries to get past account approval by talking straight to the database and
 * storage, the way someone with the public key and their own sign-in could.
 */
import type { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import { addUser, as, createDatabase, sql } from './db'

const TABLES = ['profiles', 'fabrics', 'logos', 'designs', 'placement_standards', 'placement_settings',
  'size_charts', 'size_chart_versions', 'ai_cache', 'ai_usage'] as const
const OWNER_COLUMN = (table: string) => (table === 'profiles' ? 'id' : 'user_id')

let db: PGlite
const ids = {} as Record<'client' | 'member' | 'admin' | 'pending' | 'declined' | 'removed', string>

/** One row in every table for a person, written directly (not through the app's rules). */
async function seed(user: string) {
  const q = (text: string) => db.query(text, [user])
  await q(`insert into public.fabrics (user_id, name, storage_path) values ($1, 'f', 'f.jpg')`)
  await q(`insert into public.logos (user_id, name, original_path) values ($1, 'l', 'l.png')`)
  await q(`insert into public.designs (user_id) values ($1)`)
  await q(`insert into public.placement_standards (user_id, size_label, position) values ($1, '4Y', 'left_chest')`)
  await q(`insert into public.placement_settings (user_id) values ($1)`)
  const chart = await db.query<{ id: string }>(`insert into public.size_charts (user_id, name) values ($1, 'c') returning id`, [user])
  await db.query(`insert into public.size_chart_versions (user_id, chart_id, version) values ($1, $2, 1)`, [user, chart.rows[0].id])
  await q(`insert into public.ai_cache (user_id, kind, key, result, model) values ($1, 'k', 'k', '{}', 'm')`)
  await q(`insert into public.ai_usage (user_id, day) values ($1, current_date)`)
  await q(`insert into storage.objects (bucket_id, name) values ('fabrics', $1::text || '/a.jpg'), ('logos', $1::text || '/a.png')`)
}

const count = async (role: 'anon' | 'authenticated', user: string | null, from: string) =>
  Number((await as<{ n: string }>(db, role, user, `select count(*) as n from ${from}`)).rows[0].n)

const statusOf = async (user: string) =>
  (await db.query<{ status: string }>('select status from public.account_status where user_id = $1', [user])).rows[0]?.status

const decide = (user: string, decision: string) =>
  as(db, 'service_role', null, 'select public.admin_decide($1, $2, $3, $4)', [user, decision, ids.admin, 'admin@example.com'])

beforeAll(async () => {
  db = await createDatabase()
  // accounts that already exist when the migration runs
  ids.client = await addUser(db, 'client@example.com')
  ids.admin = await addUser(db, 'admin@example.com')
  await db.exec(sql('approval.sql'))
  await db.query('update public.account_status set is_client = true where user_id = $1', [ids.client])
  // accounts made afterwards
  for (const who of ['member', 'pending', 'declined', 'removed'] as const) ids[who] = await addUser(db, `${who}@example.com`)
  for (const user of Object.values(ids)) await seed(user)
  await decide(ids.member, 'approve')
  await decide(ids.declined, 'decline')
  await decide(ids.removed, 'approve')
  await decide(ids.removed, 'remove')
}, 60_000)

describe('the migration', () => {
  it('keeps existing accounts approved and starts new ones as pending', async () => {
    expect(await statusOf(ids.client)).toBe('approved')
    expect(await statusOf(ids.admin)).toBe('approved')
    expect(await statusOf(ids.pending)).toBe('pending')
  })

  it('never approves anyone when run a second time', async () => {
    await db.exec(sql('approval.sql'))
    expect(await statusOf(ids.pending)).toBe('pending')
    expect(await statusOf(ids.declined)).toBe('declined')
  })

  it('passes its own read-only checks, and the hardening checks', async () => {
    for (const file of ['approval-check.sql', 'security-check.sql']) {
      const { rows } = await db.query<{ check_name: string; ok: boolean }>(sql(file).split('-- and the numbers')[0])
      expect(rows.filter(r => !r.ok), file).toEqual([])
    }
  })

  it('the hardening check spots a missing step', async () => {
    const other = await createDatabase(['schema.sql', 'phase6-size-charts.sql', 'launch-protection.sql'])
    const { rows } = await other.query<{ ok: boolean }>(sql('security-check.sql'))
    expect(rows.some(r => !r.ok)).toBe(true)
  }, 60_000)

  it('the rollback removes the rules without removing any row', async () => {
    const other = await createDatabase()
    await other.exec(sql('approval.sql'))
    const user = await addUser(other, 'x@example.com')
    await other.exec(sql('approval-rollback.sql'))
    await as(other, 'authenticated', user, `insert into public.fabrics (user_id, name, storage_path) values ($1, 'f', 'p')`, [user])
    expect((await other.query('select * from public.account_status')).rows).toHaveLength(1)
  }, 60_000)
})

describe.each(['pending', 'declined', 'removed'] as const)('a %s account calling the database directly', who => {
  it.each(TABLES)('cannot read, change or delete %s, not even its own rows', async table => {
    const me = ids[who]
    expect(await count('authenticated', me, `public.${table}`)).toBe(0)
    for (const statement of [
      `update public.${table} set ${OWNER_COLUMN(table)} = ${OWNER_COLUMN(table)}`,
      `delete from public.${table}`,
    ]) {
      // refused outright (no permission) or matches no row: either way nothing changes
      const result = await as(db, 'authenticated', me, statement).then(r => r.affectedRows ?? 0, () => 0)
      expect(result, statement).toBe(0)
    }
    const left = await db.query<{ n: string }>(`select count(*) as n from public.${table} where ${OWNER_COLUMN(table)} = $1`, [me])
    expect(Number(left.rows[0].n)).toBeGreaterThan(0)
  })

  it('cannot add rows', async () => {
    const me = ids[who]
    await expect(as(db, 'authenticated', me, `insert into public.fabrics (user_id, name, storage_path) values ($1, 'x', 'x')`, [me])).rejects.toThrow(/row-level security/)
    await expect(as(db, 'authenticated', me, `insert into public.designs (user_id) values ($1)`, [me])).rejects.toThrow(/row-level security/)
  })

  it('cannot list, upload, change or delete files', async () => {
    const me = ids[who]
    expect(await count('authenticated', me, 'storage.objects')).toBe(0)
    for (const bucket of ['fabrics', 'logos']) {
      await expect(as(db, 'authenticated', me, `insert into storage.objects (bucket_id, name) values ($1, $2)`, [bucket, `${me}/new.jpg`])).rejects.toThrow(/row-level security/)
    }
    expect((await as(db, 'authenticated', me, `update storage.objects set name = name`)).affectedRows).toBe(0)
    expect((await as(db, 'authenticated', me, `delete from storage.objects`)).affectedRows).toBe(0)
  })

  it('can read its own status and nobody else’s', async () => {
    const { rows } = await as<{ user_id: string }>(db, 'authenticated', ids[who], 'select user_id from public.account_status')
    expect(rows.map(r => r.user_id)).toEqual([ids[who]])
  })
})

describe.each(['pending', 'declined', 'member'] as const)('a %s account trying to approve itself or become admin', who => {
  const attempts: [string, string][] = [
    ['change its status', `update public.account_status set status = 'approved' where user_id = $1`],
    ['mark itself the client', `update public.account_status set is_client = true where user_id = $1`],
    ['add a second status row', `insert into public.account_status (user_id, status) values ($1, 'approved')`],
    ['delete its status row', `delete from public.account_status where user_id = $1`],
    ['write the log', `insert into public.account_log (user_id, action) values ($1, 'approved')`],
    ['read the log', `select * from public.account_log where user_id = $1`],
    ['mark itself client by function', `select public.admin_set_client($1, true, gen_random_uuid(), 'me@example.com')`],
    ['call the decision function', `select public.admin_decide($1, 'approve', gen_random_uuid(), 'me@example.com')`],
    ['list all accounts', `select * from public.admin_list_accounts() where user_id = $1`],
    ['use up the request emails', `select public.claim_request_email($1)`],
    ['set its own AI limit', `select public.ai_take_usage_limited($1, 999, 999, 999, 0, true)`],
    ['call the old AI counter', `select public.ai_take_usage($1, 999, 999)`],
    ['refund its AI use', `select public.ai_refund_usage($1)`],
    ['reset its AI use', `delete from public.ai_usage where user_id = $1`],
    ['set the owner flag', `update public.profiles set is_owner = true where id = $1`],
  ]
  it.each(attempts)('cannot %s', async (_, statement) => {
    await expect(as(db, 'authenticated', ids[who], statement, [ids[who]])).rejects.toThrow(/permission denied/)
  })

  it('cannot do it by sending a new sign-up or profile with those values', async () => {
    const sneaky = await db.query<{ id: string }>(
      `insert into auth.users (email, raw_user_meta_data) values ('s-${who}@example.com', '{"status":"approved","is_admin":true}') returning id`)
    expect(await statusOf(sneaky.rows[0].id)).toBe('pending')
  })
})

describe('a signed-out visitor', () => {
  it.each(TABLES)('sees nothing in %s', async table => {
    expect(await count('anon', null, `public.${table}`).catch(() => 0)).toBe(0)
  })
  it('sees no files and no accounts', async () => {
    expect(await count('anon', null, 'storage.objects')).toBe(0)
    await expect(count('anon', null, 'public.account_status')).rejects.toThrow(/permission denied/)
  })
})

describe('an approved account', () => {
  it('still uses its own data, and only its own', async () => {
    for (const table of TABLES) expect(await count('authenticated', ids.member, `public.${table}`), table).toBeGreaterThan(0)
    const { rows } = await as<{ user_id: string }>(db, 'authenticated', ids.member, 'select user_id from public.fabrics')
    expect(new Set(rows.map(r => r.user_id))).toEqual(new Set([ids.member]))
    expect(await count('authenticated', ids.member, 'storage.objects')).toBe(2)
    await expect(as(db, 'authenticated', ids.member, `insert into storage.objects (bucket_id, name) values ('fabrics', $1)`, [`${ids.client}/x.jpg`])).rejects.toThrow(/row-level security/)
    await as(db, 'authenticated', ids.member, `insert into storage.objects (bucket_id, name) values ('fabrics', $1)`, [`${ids.member}/b.jpg`])
  })

  it('loses access at once when it is removed, and keeps its data', async () => {
    expect(await count('authenticated', ids.removed, 'public.designs')).toBe(0)
    expect((await db.query('select * from public.designs where user_id = $1', [ids.removed])).rows).toHaveLength(1)
  })

  it('can upload 30 files a day, then no more; the client can upload more', async () => {
    const fill = (user: string, many: number) => db.query(
      `insert into storage.objects (bucket_id, name) select 'fabrics', $1::text || '/n' || g from generate_series(1, $2::int) g`, [user, many])
    const upload = (user: string) => as(db, 'authenticated', user, `insert into storage.objects (bucket_id, name) values ('fabrics', $1)`, [`${user}/last-${Math.random()}`])
    const user = await addUser(db, 'uploader@example.com')
    await decide(user, 'approve')
    await fill(user, 29)
    await upload(user)
    await expect(upload(user)).rejects.toThrow(/row-level security/)
    await fill(ids.client, 30)
    await upload(ids.client)
  })
})

describe('decisions', () => {
  it('are logged with who and when', async () => {
    const { rows } = await db.query<{ action: string; admin_email: string; at: Date }>(
      'select action, admin_email, at from public.account_log where user_id = $1 order by id', [ids.removed])
    expect(rows.map(r => r.action)).toEqual(['approved', 'removed'])
    expect(rows.every(r => r.admin_email === 'admin@example.com' && r.at)).toBe(true)
  })

  it('cannot be used by the admin on their own account', async () => {
    await expect(decide(ids.admin, 'remove')).rejects.toThrow(/own account/)
  })

  it('ignore accounts that never confirmed their email', async () => {
    const ghost = await addUser(db, 'ghost@example.com', false)
    await expect(decide(ghost, 'approve')).rejects.toThrow(/No such account/)
    const { rows } = await as<{ email: string }>(db, 'service_role', null, 'select email from public.admin_list_accounts()')
    expect(rows.map(r => r.email)).not.toContain('ghost@example.com')
  })

  it('claim the "new request" email once', async () => {
    const claim = async () => (await as<{ claim_request_email: boolean }>(db, 'service_role', null, 'select public.claim_request_email($1)', [ids.pending])).rows[0].claim_request_email
    expect(await claim()).toBe(true)
    expect(await claim()).toBe(false)
  })
})

describe('AI limits in the database', () => {
  const take = async (user: string, take = true) => (await as<{ r: number }>(db, 'service_role', null,
    'select public.ai_take_usage_limited($1, 20, 100, 100, 40, $2) as r', [user, take])).rows[0].r

  it('refuses unapproved accounts', async () => {
    expect(await take(ids.pending)).toBe(-2)
    expect(await take(ids.declined)).toBe(-2)
  })

  it('limits each account and keeps part of the total for the client', async () => {
    await db.exec('delete from public.ai_usage')
    const others = []
    for (let i = 0; i < 4; i++) {
      const user = await addUser(db, `ai${i}@example.com`)
      await decide(user, 'approve')
      others.push(user)
    }
    for (const user of others.slice(0, 3)) {
      for (let i = 0; i < 20; i++) expect(await take(user)).toBeGreaterThanOrEqual(0)
      expect(await take(user)).toBe(-1) // own limit
    }
    expect(await take(others[3])).toBe(-1) // the other 40 are the client's
    expect(await take(others[3], false)).toBe(0)
    expect(await take(ids.client, false)).toBe(40)
    expect(await take(ids.client)).toBeGreaterThanOrEqual(0)
  })

  it('holds nothing back until a client is marked', async () => {
    await db.exec('delete from public.ai_usage')
    await db.query('update public.account_status set is_client = false')
    expect((await as<{ r: number }>(db, 'service_role', null,
      'select public.ai_take_usage_limited($1, 100, 100, 100, 40, false) as r', [ids.member])).rows[0].r).toBe(100)
    await db.query('update public.account_status set is_client = true where user_id = $1', [ids.client])
    expect((await as<{ r: number }>(db, 'service_role', null,
      'select public.ai_take_usage_limited($1, 100, 100, 100, 40, false) as r', [ids.member])).rows[0].r).toBe(60)
  })

  it('stops someone repeating failed, refunded requests for ever', async () => {
    await db.exec('delete from public.ai_usage')
    let allowed = 0
    for (let i = 0; i < 100; i++) {
      if (await take(ids.member) >= 0) allowed++
      await db.query('select public.ai_refund_usage($1)', [ids.member])
    }
    expect(allowed).toBe(60) // three times the daily limit
  })
})
