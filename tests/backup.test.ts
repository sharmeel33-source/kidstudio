// @vitest-environment node
/** The backup script against a stand-in for Supabase's web API. */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
// @ts-expect-error plain JavaScript script
import { backup, insideRepo, readOnly } from '../scripts/backup-supabase.mjs'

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

  it('refuses to save inside the repository', () => {
    expect(insideRepo('.')).toBe(true)
    expect(insideRepo('backups')).toBe(true)
    expect(insideRepo(path.join(tmpdir(), 'x'))).toBe(false)
  })
})
