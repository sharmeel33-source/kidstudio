/**
 * READ-ONLY copy of the two storage buckets of the live Supabase project.
 * Table data does not come through here: run scripts/export-tables.sql in the SQL
 * Editor, then check everything with scripts/check-backup.mjs.
 *
 *   node scripts/backup-supabase.mjs <folder-outside-the-repo>
 *
 * It asks for the project address and a secret key (sb_secret_...). The key is pasted
 * hidden, kept only in memory and never printed or written. Every request except
 * listing and downloading files is blocked in this script (see readOnly below).
 *
 * How the key is sent: supabase-js puts it in the `apikey` header, with an identical
 * copy in `Authorization: Bearer`, which Supabase accepts only when the two match.
 */
import { createClient } from '@supabase/supabase-js'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const BUCKETS = ['fabrics', 'logos']
const PAGE = 1000
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

/** Lets through listing and downloading files, nothing else. Listing is a POST in Supabase, but reads only. */
export const readOnly = fetcher => (input, init = {}) => {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url)
  const method = (init.method ?? (typeof input === 'object' && 'method' in input ? input.method : 'GET')).toUpperCase()
  const reads = (url.pathname.startsWith('/storage/v1/object/') && (method === 'GET' || method === 'HEAD'))
    || (method === 'POST' && url.pathname.startsWith('/storage/v1/object/list/'))
  if (!reads) throw new Error(`Blocked: this backup never sends ${method} ${url.pathname}`)
  return fetcher(input, init)
}

export function insideRepo(folder) {
  const from = path.relative(REPO, path.resolve(folder))
  return from === '' || (!from.startsWith('..') && !path.isAbsolute(from))
}

/** A storage name turned into a path that cannot leave its folder. */
export function safeJoin(root, name) {
  const target = path.resolve(root, name)
  if (!target.startsWith(path.resolve(root) + path.sep)) throw new Error(`Unsafe file name in storage: ${name}`)
  return target
}

async function allFiles(bucket, folder = '') {
  const files = []
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await bucket.list(folder, { limit: PAGE, offset, sortBy: { column: 'name', order: 'asc' } })
    if (error) throw new Error(error.message)
    for (const entry of data) {
      const name = folder ? `${folder}/${entry.name}` : entry.name
      if (entry.id === null) files.push(...await allFiles(bucket, name)) // a folder
      else files.push({ name, size: entry.metadata?.size })
    }
    if (data.length < PAGE) return files
  }
}

/** Downloads what it can. One failure never stops the rest; every failure is returned. */
export async function backup({ url, key, folder, fetcher = fetch, log = console.log }) {
  if (insideRepo(folder)) throw new Error('Choose a folder OUTSIDE the repository, so client data can never be committed.')
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: readOnly(fetcher) } })
  const result = { saved: {}, missing: [] }

  for (const name of BUCKETS) {
    const bucket = db.storage.from(name)
    let files
    try {
      files = await allFiles(bucket)
    } catch (error) {
      result.missing.push(`bucket ${name}: could not be listed (${error.message})`)
      continue
    }
    result.saved[name] = 0
    for (const file of files) {
      try {
        const { data, error } = await bucket.download(file.name)
        if (error) throw new Error(error.message)
        const bytes = Buffer.from(await data.arrayBuffer())
        if (file.size !== undefined && bytes.length !== file.size) throw new Error('incomplete download')
        const target = safeJoin(path.join(folder, 'storage', name), file.name)
        await mkdir(path.dirname(target), { recursive: true })
        await writeFile(target, bytes)
        result.saved[name]++
      } catch (error) {
        result.missing.push(`${name}/${file.name}: ${error.message}`)
      }
    }
    log(`bucket ${name}: ${result.saved[name]} of ${files.length} files saved`)
  }
  return result
}

/** Removes what a paste can carry along: paste markers, control codes, line breaks, spaces and quotes. */
export function cleanPaste(text) {
  return text
    .replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '') // terminal codes, such as the ones around a paste
    .replace(/[\x00-\x20\x7f-\xa0\u200b-\u200f\u2028\u2029\ufeff"'`\u2018\u2019\u201c\u201d]/g, '')
}

/** What is wrong with a pasted key, or null. Never includes any part of the key. */
export function keyProblem(key) {
  if (!key) return 'Key received: no, it was empty. Copy the key again, then right-click in this window to paste.'
  const wrong = why => `Key received: yes, ${key.length} characters, but ${why}`
  if (key.startsWith('sb_publishable_')) return wrong('it is the PUBLISHABLE key. Copy the SECRET key (sb_secret_).')
  if (key.startsWith('eyJ')) return wrong('it is an old-style JWT key. Copy the SECRET key (sb_secret_).')
  if (/^https?:/i.test(key)) return wrong('it is a web address. Your clipboard still held the address.')
  if (!key.startsWith('sb_secret_')) return wrong('it does not start with sb_secret_.')
  if (!/^[A-Za-z0-9_-]+$/.test(key)) return wrong('it has characters a key never has, such as dots from a hidden key. Use the copy button.')
  if (key.length < 30) return wrong('that is too short. Use the copy button, not a selection.')
  return null
}

/**
 * Shows the question on its own finished line, so nothing can redraw over it, then reads
 * what is typed or pasted. Input ends at Enter followed by a short quiet, so a paste with
 * line breaks in it stays in one piece and nothing is left over for the next question.
 */
function readInput(question, hidden) {
  const { stdin, stdout } = process
  stdout.write(`\n${question}\n> `)
  return new Promise(resolve => {
    let text = ''
    let done
    const finish = () => {
      stdin.off('data', onData)
      stdin.setRawMode(false)
      stdin.pause()
      stdout.write('\n')
      resolve(text)
    }
    const onData = chunk => {
      clearTimeout(done)
      if (chunk.includes('\x03')) { stdin.setRawMode(false); stdout.write('\nStopped.\n'); process.exit(1) }
      for (const c of chunk) {
        if (c === '\b' || c === '\x7f') {
          if (text && !hidden) stdout.write('\b \b')
          text = text.slice(0, -1)
          continue
        }
        text += c
        if (!hidden && c >= ' ') stdout.write(c)
      }
      if (/[\r\n]/.test(chunk)) done = setTimeout(finish, 300)
    }
    stdin.setEncoding('utf8')
    stdin.setRawMode(true)
    stdin.on('data', onData)
    stdin.resume()
  })
}

async function askAddress() {
  for (;;) {
    const url = cleanPaste(await readInput('Paste the project URL (https://….supabase.co), then press Enter.', false)).replace(/\/+$/, '')
    if (/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)) return url
    console.log('That is not a project URL. It looks like https://abcd.supabase.co')
  }
}

async function askKey() {
  for (;;) {
    const key = cleanPaste(await readInput(
      'Paste the secret key, then press Enter. (Right-click pastes. Nothing will show: that is on purpose.)\n'
      + 'Find it in Supabase > Project Settings > API Keys. Press Ctrl+C to stop.', true))
    const problem = keyProblem(key)
    if (!problem) {
      console.log(`Key received: yes, starts with sb_secret_, ${key.length} characters`)
      return key
    }
    console.log(problem)
  }
}

async function main() {
  const folder = path.resolve(process.argv[2] ?? '.')
  if (!process.argv[2]) throw new Error('Give the backup folder: node scripts/backup-supabase.mjs <folder>')
  if (!process.stdin.isTTY) throw new Error('Run this in a normal PowerShell window, so the key can be pasted hidden.')
  if (insideRepo(folder)) throw new Error('Choose a folder OUTSIDE the repository, so client data can never be committed.')
  const url = await askAddress()
  let result
  for (;;) {
    const key = await askKey()
    console.log(`Saving to ${folder}`)
    result = await backup({ url, key, folder })
    result.missing = result.missing.map(m => m.replaceAll(key, '[key]'))
    if (result.missing.length < BUCKETS.length || !result.missing.every(m => /invalid api key/i.test(m))) break
    console.log(`Supabase refused this key for ${url}. Check it is a secret key of THIS project and has not been deleted.`)
  }
  if (result.missing.length) {
    console.log(`\nNOT saved (${result.missing.length}):\n  ${result.missing.join('\n  ')}`)
    process.exitCode = 1
  } else console.log('All listed files were saved.')
  console.log(`Now check the whole backup: node scripts/check-backup.mjs "${folder}"`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(`Backup FAILED: ${error.message}`); process.exitCode = 1 })
}
