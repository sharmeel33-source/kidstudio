// @vitest-environment node
/** The backup script against a stand-in for Supabase's web API. */
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
// @ts-expect-error plain JavaScript script
import { backup, cleanPaste, insideRepo, keyProblem, readOnly } from '../scripts/backup-supabase.mjs'

const rows = Array.from({ length: 1500 }, (_, i) => ({ id: i }))
const methods: string[] = []

async function fakeSupabase(input: string | URL | Request, init: RequestInit = {}) {
  const url = new URL(input instanceof Request ? input.url : input)
  const method = init.method ?? 'GET'
  methods.push(`${method} ${url.pathname}`)
  if (url.pathname.startsWith('/rest/v1/')) {
    const table = url.pathname.split('/').pop()!
    if (table === 'account_status') return Response.json({ code: 'PGRST205', message: 'no table' }, { status: 404 })
    const all = table === 'designs' ? rows : [{ id: 1 }]
    const from = Number(url.searchParams.get('offset') ?? 0)
    const page = all.slice(from, from + Number(url.searchParams.get('limit') ?? 1000))
    return Response.json(page, { headers: { 'content-range': `${from}-${from + page.length - 1}/${all.length}` } })
  }
  if (url.pathname === '/auth/v1/admin/users') return Response.json({ users: [{ id: 'u1', email: 'a@example.com' }], aud: 'x' })
  if (url.pathname.startsWith('/storage/v1/object/list/')) {
    const { prefix } = JSON.parse(String(init.body))
    return Response.json(prefix === '' ? [{ name: 'u1', id: null }] : [{ name: 'a.jpg', id: 'f1', metadata: { size: 5 } }])
  }
  if (url.pathname.startsWith('/storage/v1/object/')) return new Response('12345')
  return new Response('unexpected', { status: 500 })
}

describe('backup script', () => {
  it('saves every table, account and file, reading only', async () => {
    const folder = mkdtempSync(path.join(tmpdir(), 'kidstudio-backup-'))
    const lines: string[] = []
    const manifest = await backup({ url: 'https://x.supabase.co', key: 'sb_secret_do_not_save', folder, fetcher: fakeSupabase, log: (l: string) => lines.push(l) })
    expect(manifest.tables.designs).toBe(1500)
    expect(manifest.tables).not.toHaveProperty('account_status')
    expect(manifest.files.fabrics).toHaveLength(1)
    expect(readFileSync(path.join(folder, 'storage', 'logos', 'u1', 'a.jpg'), 'utf8')).toBe('12345')
    const saved = lines.join() + readFileSync(path.join(folder, 'manifest.json'), 'utf8') + readFileSync(path.join(folder, 'accounts.json'), 'utf8')
    expect(saved).not.toContain('do_not_save')
    expect(methods.filter(m => !m.startsWith('GET') && !m.startsWith('HEAD') && !m.startsWith('POST /storage/v1/object/list/'))).toEqual([])
    rmSync(folder, { recursive: true, force: true })
  })

  it('blocks anything that could change data', () => {
    const guarded = readOnly(() => 'sent')
    for (const method of ['POST', 'PATCH', 'PUT', 'DELETE']) {
      expect(() => guarded('https://x.supabase.co/rest/v1/designs', { method })).toThrow(/Blocked/)
    }
    expect(() => guarded('https://x.supabase.co/storage/v1/object/fabrics', { method: 'DELETE' })).toThrow(/Blocked/)
  })

  it('leaves no folder behind when the key is refused', async () => {
    const folder = path.join(tmpdir(), `kidstudio-refused-${process.pid}`)
    const refuse = async () => Response.json({ message: 'Invalid API key' }, { status: 401 })
    await expect(backup({ url: 'https://x.supabase.co', key: 'sb_secret_x', folder, fetcher: refuse, log: () => {} })).rejects.toThrow(/Invalid API key/)
    expect(existsSync(folder)).toBe(false)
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
