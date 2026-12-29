// @vitest-environment node
/** The backup script against a stand-in for Supabase's web API. */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { addUser, AS_LIVE, createDatabase, sql } from './db'
// @ts-expect-error plain JavaScript script
import { check, parseCsv } from '../scripts/check-backup.mjs'
// @ts-expect-error plain JavaScript script
import { backup, cleanPaste, insideRepo, keyProblem, readOnly } from '../scripts/backup-supabase.mjs'

const methods: string[] = []
let broken = ''

async function fakeStorage(input: string | URL | Request, init: RequestInit = {}) {
  const url = new URL(input instanceof Request ? input.url : input)
  methods.push(`${init.method ?? 'GET'} ${url.pathname}`)
  if (url.pathname.startsWith('/storage/v1/object/list/')) {
    if (url.pathname.endsWith(broken)) return Response.json({ message: 'permission denied' }, { status: 403 })
    const { prefix } = JSON.parse(String(init.body))
    return Response.json(prefix === '' ? [{ name: 'u1', id: null }]
      : [{ name: 'a.jpg', id: 'f1', metadata: { size: 5 } }, { name: 'b.jpg', id: 'f2', metadata: { size: 5 } }])
  }
  if (url.pathname.endsWith('/fabrics/u1/b.jpg')) return Response.json({ message: 'gone' }, { status: 404 })
  return new Response('12345')
}
const run = (folder: string) => backup({ url: 'https://x.supabase.co', key: 'sb_secret_do_not_save', folder, fetcher: fakeStorage, log: () => {} })
const temp = () => mkdtempSync(path.join(tmpdir(), 'kidstudio-backup-'))

describe('the storage download', () => {
  it('carries on after a failure and lists what is missing', async () => {
    const folder = temp()
    broken = 'nothing'
    const one = await run(folder)
    expect(one.saved).toEqual({ fabrics: 1, logos: 2 })
    expect(one.missing).toEqual([expect.stringContaining('fabrics/u1/b.jpg')])
    broken = 'fabrics'
    const two = await run(folder)
    expect(two.saved).toEqual({ logos: 2 })
    expect(two.missing).toEqual([expect.stringContaining('bucket fabrics')])
    expect(readFileSync(path.join(folder, 'storage', 'logos', 'u1', 'a.jpg'), 'utf8')).toBe('12345')
    expect(methods.every(m => /^GET \/storage|^POST \/storage\/v1\/object\/list\//.test(m))).toBe(true)
    rmSync(folder, { recursive: true, force: true })
  })

  it('leaves no folder behind when the key is refused', async () => {
    const folder = path.join(tmpdir(), `kidstudio-refused-${process.pid}`)
    const refuse = async () => Response.json({ message: 'Invalid API key' }, { status: 401 })
    const result = await backup({ url: 'https://x.supabase.co', key: 'sb_secret_x', folder, fetcher: refuse, log: () => {} })
    expect(result.missing).toHaveLength(2)
    expect(existsSync(folder)).toBe(false)
  })
})

/** The file the SQL Editor would download for this query result. */
const csv = (rows: Record<string, unknown>[]) => [Object.keys(rows[0]).join(','),
  ...rows.map(r => Object.values(r).map(v => `"${String(v).replaceAll('"', '""')}"`).join(','))].join('\n')

describe.each(['before approval.sql', 'after approval.sql'])('the table export and its check, %s', when => {
  const after = when.startsWith('after')

  it('saves every table without passwords or tokens, and says COMPLETE only when all is there', async () => {
    const db = await createDatabase(AS_LIVE, { automaticGrants: false })
    const user = await addUser(db, 'a@example.com')
    // a value too large for one piece of XML, with characters XML and CSV care about
    const long = 'é<&>",\n'.repeat(2_000_000)
    await db.query(`insert into public.fabrics (user_id, name, storage_path) values ($1, $2, $3)`, [user, long, `${user}/a.jpg`])
    await db.query(`insert into storage.objects (bucket_id, name, metadata) values ('fabrics', $1, '{"size": 5}')`, [`${user}/a.jpg`])
    if (after) await db.exec(sql('approval.sql'))
    const exported = (await db.query<Record<string, unknown>>(readFileSync('scripts/export-tables.sql', 'utf8'))).rows
    const names = exported.map(r => r.table_name)
    expect(names.includes('account_status')).toBe(after)

    const folder = temp()
    const file = path.join(folder, 'Supabase Snippet.csv')
    writeFileSync(file, csv(exported))
    expect(parseCsv(csv(exported))).toHaveLength(exported.length)
    const quiet = () => {}
    expect((await check(folder, quiet)).problems).toEqual([expect.stringContaining('not downloaded')])

    mkdirSync(path.join(folder, 'storage', 'fabrics', user), { recursive: true })
    writeFileSync(path.join(folder, 'storage', 'fabrics', user, 'a.jpg'), '12345')
    expect((await check(folder, quiet)).status).toBe('COMPLETE')
    expect(JSON.parse(readFileSync(path.join(folder, 'tables', 'fabrics.json'), 'utf8'))[0].name).toBe(long)
    const accounts = readFileSync(path.join(folder, 'tables', '_accounts.json'), 'utf8')
    expect(accounts).toContain('a@example.com')
    expect(accounts).not.toMatch(/SECRET|password|token/i)

    // a file cut short, a table left out, a wrong file size
    writeFileSync(file, csv(exported.map(r => r.table_name === 'fabrics' ? { ...r, rows_base64: String(r.rows_base64).slice(0, 500) } : r)))
    expect((await check(folder, quiet)).status).toBe('INCOMPLETE')
    writeFileSync(file, csv(exported.filter(r => r.table_name !== 'designs')))
    expect((await check(folder, quiet)).status).toBe('INCOMPLETE')
    writeFileSync(file, csv(exported))
    writeFileSync(path.join(folder, 'storage', 'fabrics', user, 'a.jpg'), '123')
    expect((await check(folder, quiet)).status).toBe('INCOMPLETE')
    rmSync(folder, { recursive: true, force: true })
  }, 120_000)
})

describe('the scripts’ guards', () => {
  it('blocks anything but listing and downloading', () => {
    const guarded = readOnly(() => 'sent')
    for (const method of ['POST', 'PATCH', 'PUT', 'DELETE']) {
      expect(() => guarded('https://x.supabase.co/storage/v1/object/fabrics', { method })).toThrow(/Blocked/)
    }
    for (const address of ['/rest/v1/designs', '/auth/v1/admin/users']) {
      expect(() => guarded(`https://x.supabase.co${address}`)).toThrow(/Blocked/)
    }
  })

  it('cleans what a paste carries along', () => {
    const key = `sb_secret_${'a'.repeat(31)}`
    expect(cleanPaste(`\x1b[200~ "${key.slice(0, 20)}\r\n${key.slice(20)}" \x16\r\n\x1b[201~`)).toBe(key)
    expect(keyProblem(key)).toBeNull()
  })

  it.each(['', 'sb_publishable_abcdefghijklmnopqrstuvwxyz', 'eyJhbGciOiJIUzI1NiJ9.e30.abc', 'https://abcd.supabase.co',
    'sb_secret_abc••••••••••••••••••••••••', 'sb_secret_abc', 'hunter2hunter2'])('rejects "%s" without repeating it', key => {
    const problem = keyProblem(key)
    expect(problem).toBeTruthy()
    if (key) expect(problem).not.toContain(key.slice(-8))
  })

  it('refuses to save inside the repository', () => {
    expect(insideRepo('.')).toBe(true)
    expect(insideRepo('backups')).toBe(true)
    expect(insideRepo(path.join(tmpdir(), 'x'))).toBe(false)
  })
})
