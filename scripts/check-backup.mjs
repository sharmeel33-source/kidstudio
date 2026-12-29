/**
 * Checks a backup folder and writes manifest.json. Works on your computer only.
 *
 *   node scripts/check-backup.mjs <backup-folder>
 *
 * The folder holds the file downloaded from the SQL Editor (export-tables.sql, CSV or
 * JSON) and storage/<bucket>/... from backup-supabase.mjs. COMPLETE means every row
 * and every file the database listed is there.
 */
import { createHash } from 'node:crypto'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { safeJoin } from './backup-supabase.mjs'

const EXPECTED = ['profiles', 'fabrics', 'logos', 'designs', 'placement_standards', 'placement_settings',
  'size_charts', 'size_chart_versions', 'ai_cache', 'ai_usage', '_accounts', '_files']
const PICTURES = { fabrics: ['storage_path', 'original_path', 'label_path'], logos: ['original_path', 'processed_path'] }

export function parseCsv(text) {
  const rows = [[]]
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c !== '"') cell += c
      else if (text[i + 1] === '"') { cell += '"'; i++ } else quoted = false
    } else if (c === '"') quoted = true
    else if (c === ',') { rows.at(-1).push(cell); cell = '' }
    else if (c === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]) }
    else if (c !== '\r') cell += c
  }
  rows.at(-1).push(cell)
  const [head, ...body] = rows.filter(r => r.length > 1)
  return body.map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])))
}

export async function check(folder, log = console.log) {
  const found = (await readdir(folder)).filter(f => /\.(csv|json)$/i.test(f) && !['manifest.json', 'accounts.json'].includes(f))
  if (found.length !== 1) throw new Error(`Put exactly one downloaded .csv or .json file in ${folder} (found ${found.length}).`)
  const text = (await readFile(path.join(folder, found[0]), 'utf8')).replace(/^\ufeff/, '')
  const exported = found[0].toLowerCase().endsWith('.json') ? JSON.parse(text) : parseCsv(text)

  const problems = []
  const warnings = []
  const tables = {}
  await mkdir(path.join(folder, 'tables'), { recursive: true })
  for (const entry of exported) {
    const name = String(entry.table_name)
    try {
      const rows = JSON.parse(Buffer.from(entry.rows_base64, 'base64').toString('utf8'))
      if (rows.length !== Number(entry.row_count)) throw new Error('count differs')
      tables[name] = rows
      await writeFile(safeJoin(path.join(folder, 'tables'), `${name}.json`), JSON.stringify(rows, null, 2))
    } catch {
      problems.push(`table ${name}: cut off or damaged (expected ${entry.row_count} rows). Download it again.`)
    }
  }
  for (const name of EXPECTED) {
    if (!exported.some(e => e.table_name === name)) problems.push(`table ${name}: not in the downloaded file`)
  }

  const files = []
  for (const file of tables._files ?? []) {
    const label = `${file.bucket_id}/${file.name}`
    try {
      const bytes = await readFile(safeJoin(path.join(folder, 'storage', file.bucket_id), file.name))
      if (file.size !== null && bytes.length !== Number(file.size)) problems.push(`file ${label}: wrong size`)
      else files.push({ name: label, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') })
    } catch {
      problems.push(`file ${label}: not downloaded`)
    }
  }

  // a row pointing at a picture that is not on the server: nothing to back up, but worth knowing
  const onServer = new Set((tables._files ?? []).map(f => `${f.bucket_id}/${f.name}`))
  for (const [table, columns] of Object.entries(PICTURES)) {
    for (const row of tables[table] ?? []) {
      for (const column of columns) {
        if (row[column] && !onServer.has(`${table}/${row[column]}`)) warnings.push(`${table} row ${row.id}: ${column} is already missing on the server`)
      }
    }
  }

  const manifest = {
    status: problems.length ? 'INCOMPLETE' : 'COMPLETE', checked_at: new Date().toISOString(), export_file: found[0],
    rows: Object.fromEntries(Object.entries(tables).map(([name, rows]) => [name, rows.length])),
    files, problems, warnings,
  }
  await writeFile(path.join(folder, 'manifest.json'), JSON.stringify(manifest, null, 2))
  for (const [name, rows] of Object.entries(manifest.rows)) log(`${name}: ${rows}`)
  log(`files checked: ${files.length} of ${(tables._files ?? []).length}`)
  for (const line of warnings) log(`warning: ${line}`)
  for (const line of problems) log(`MISSING: ${line}`)
  log(manifest.status)
  return manifest
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) { console.error('Give the backup folder: node scripts/check-backup.mjs <folder>'); process.exitCode = 1 }
  else check(path.resolve(process.argv[2])).then(
    m => { if (m.status !== 'COMPLETE') process.exitCode = 1 },
    error => { console.error(`Check FAILED: ${error.message}`); process.exitCode = 1 })
}
