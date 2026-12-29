/**
 * READ-ONLY backup of the live Supabase project: every table, the list of accounts,
 * and every file in the two storage buckets.
 *
 *   node scripts/backup-supabase.mjs [folder-outside-the-repo]
 *
 * It asks for the project address and the secret (service_role) key. The key is typed
 * hidden, kept only in memory and never printed or written. Every request that could
 * change anything is blocked in this script (see readOnly below).
 */
import { createClient } from '@supabase/supabase-js'
import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'

const BUCKETS = ['fabrics', 'logos']
/** account_status and account_log exist only after approval.sql has been run. */
const TABLES = ['profiles', 'fabrics', 'logos', 'designs', 'placement_standards', 'placement_settings',
  'size_charts', 'size_chart_versions', 'ai_cache', 'ai_usage', 'account_status', 'account_log']
const OPTIONAL = new Set(['account_status', 'account_log'])
const PAGE = 1000
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

/** Lets through reading only. Listing files is a POST in Supabase, but reads only. */
export const readOnly = fetcher => (input, init = {}) => {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url)
  const method = (init.method ?? (typeof input === 'object' && 'method' in input ? input.method : 'GET')).toUpperCase()
  const reads = method === 'GET' || method === 'HEAD' || (method === 'POST' && url.pathname.startsWith('/storage/v1/object/list/'))
  if (!reads) throw new Error(`Blocked: this backup never sends ${method} ${url.pathname}`)
  return fetcher(input, init)
}

export function insideRepo(folder) {
  const from = path.relative(REPO, path.resolve(folder))
  return from === '' || (!from.startsWith('..') && !path.isAbsolute(from))
}

/** A storage name turned into a path that cannot leave its folder. */
function safeJoin(root, name) {
  const target = path.resolve(root, name)
  if (!target.startsWith(path.resolve(root) + path.sep)) throw new Error(`Unsafe file name in storage: ${name}`)
  return target
}

async function tableRows(db, table) {
  const rows = []
  for (;;) {
    const { data, error, count } = await db.from(table).select('*', { count: 'exact' }).range(rows.length, rows.length + PAGE - 1)
    if (error) {
      if (OPTIONAL.has(table) && ['42P01', 'PGRST205'].includes(error.code)) return null
      throw new Error(`${table}: ${error.message}`)
    }
    rows.push(...data)
    if (!data.length || rows.length >= count) {
      if (rows.length !== count) throw new Error(`${table}: got ${rows.length} rows of ${count}. Run the backup again.`)
      return rows
    }
  }
}

async function allFiles(bucket, folder = '') {
  const files = []
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await bucket.list(folder, { limit: PAGE, offset, sortBy: { column: 'name', order: 'asc' } })
    if (error) throw new Error(`list ${folder || '/'}: ${error.message}`)
    for (const entry of data) {
      const name = folder ? `${folder}/${entry.name}` : entry.name
      if (entry.id === null) files.push(...await allFiles(bucket, name)) // a folder
      else files.push({ name, size: entry.metadata?.size })
    }
    if (data.length < PAGE) return files
  }
}

export async function backup({ url, key, folder, fetcher = fetch, log = console.log }) {
  if (insideRepo(folder)) throw new Error('Choose a folder OUTSIDE the repository, so client data can never be committed.')
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: readOnly(fetcher) } })
  const manifest = { made_at: new Date().toISOString(), tables: {}, accounts: 0, files: {} }
  await mkdir(path.join(folder, 'tables'), { recursive: true })

  for (const table of TABLES) {
    const rows = await tableRows(db, table)
    if (rows === null) { log(`table ${table}: not there yet, skipped`); continue }
    await writeFile(path.join(folder, 'tables', `${table}.json`), JSON.stringify(rows, null, 2))
    manifest.tables[table] = rows.length
    log(`table ${table}: ${rows.length} rows`)
  }

  const users = []
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: PAGE })
    if (error) throw new Error(`accounts: ${error.message}`)
    users.push(...data.users.map(u => ({ id: u.id, email: u.email, created_at: u.created_at, email_confirmed_at: u.email_confirmed_at })))
    if (data.users.length < PAGE) break
  }
  await writeFile(path.join(folder, 'accounts.json'), JSON.stringify(users, null, 2))
  manifest.accounts = users.length
  log(`accounts: ${users.length}`)

  for (const name of BUCKETS) {
    const bucket = db.storage.from(name)
    const root = path.join(folder, 'storage', name)
    await mkdir(root, { recursive: true })
    const files = await allFiles(bucket)
    manifest.files[name] = []
    for (const file of files) {
      const { data, error } = await bucket.download(file.name)
      if (error) throw new Error(`download ${name}/${file.name}: ${error.message}`)
      const bytes = Buffer.from(await data.arrayBuffer())
      if (file.size !== undefined && bytes.length !== file.size) throw new Error(`${name}/${file.name}: incomplete download`)
      const target = safeJoin(root, file.name)
      await mkdir(path.dirname(target), { recursive: true })
      await writeFile(target, bytes)
      manifest.files[name].push({ name: file.name, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') })
    }
    log(`bucket ${name}: ${files.length} files`)
  }

  // written last: a folder without it is an unfinished backup
  await writeFile(path.join(folder, 'manifest.json'), JSON.stringify(manifest, null, 2))
  return manifest
}

function ask(question, hidden = false) {
  const terminal = createInterface({ input: process.stdin, output: process.stdout, terminal: true })
  return new Promise(resolve => {
    terminal.question(question, answer => {
      terminal.close()
      if (hidden) process.stdout.write('\n')
      resolve(answer.trim())
    })
    if (hidden) terminal._writeToOutput = () => {} // show nothing while the key is typed or pasted
  })
}

async function main() {
  const stamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')
  const folder = path.resolve(process.argv[2] ?? path.join(homedir(), 'Documents', 'kidstudio-backups', stamp))
  if (!process.stdin.isTTY) throw new Error('Run this in a normal terminal (PowerShell), so the key can be typed hidden.')
  const url = await ask('Project URL (https://….supabase.co): ')
  const key = await ask('Secret key (hidden; Supabase > Project Settings > API keys): ', true)
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url) || !key) throw new Error('That does not look like a project URL and key.')
  console.log(`Saving to ${folder}`)
  await backup({ url: url.replace(/\/$/, ''), key, folder })
  console.log('Backup finished. It holds client data and email addresses: keep this folder private.')
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(`Backup FAILED: ${error.message}`); process.exitCode = 1 })
}
