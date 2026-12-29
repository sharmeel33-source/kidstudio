// @vitest-environment node
/** The demo must not be able to reach the database, storage or AI: follow every import it has. */
import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const src = path.resolve(import.meta.dirname, '../src')

function resolve(from: string, spec: string): string | null {
  const base = spec.startsWith('@/') ? path.join(src, spec.slice(2)) : spec.startsWith('.') ? path.resolve(path.dirname(from), spec) : null
  if (!base) return null
  const found = ['', '.ts', '.tsx', '/index.ts', '/index.tsx'].map(e => base + e).find(f => existsSync(f) && statSync(f).isFile())
  if (!found) throw new Error(`cannot follow ${spec} from ${from}`)
  return found
}

function walk(entry: string) {
  const files = new Set<string>()
  const packages = new Set<string>()
  const queue = [entry]
  while (queue.length) {
    const file = queue.pop()!
    if (files.has(file) || !/\.tsx?$/.test(file)) continue
    files.add(file)
    const text = readFileSync(file, 'utf8')
    // "import type" is removed when built, so it reaches nothing
    for (const [, type, spec] of text.matchAll(/(?:^|\n)\s*(?:import|export)\s+(type\s+)?(?:[\w*{}\s,]+from\s+)?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)
      .map(m => [m[0], m[1], m[2] ?? m[3]])) {
      if (type) continue
      const next = resolve(file, spec!)
      if (next) queue.push(next)
      else packages.add(spec!)
    }
  }
  return { files: [...files].map(f => path.relative(src, f).replaceAll('\\', '/')), packages }
}

describe('the public demo', () => {
  const demo = walk(path.join(src, 'demo/DemoApp.tsx'))

  it('never imports the database client, sign-in or AI code', () => {
    expect(demo.files.filter(f => /lib\/supabase|AuthProvider|features\/(auth|account)|advisor\/ai\.|aiModel/.test(f))).toEqual([])
    expect([...demo.packages].filter(p => p.includes('supabase'))).toEqual([])
  })

  it('makes no requests of its own', () => {
    for (const file of demo.files.filter(f => f.startsWith('demo/'))) {
      expect(readFileSync(path.join(src, file), 'utf8'), file).not.toMatch(/fetch\(|XMLHttpRequest|localStorage|indexedDB/)
    }
  })

  it('is checked the same way the app is, which does reach the database', () => {
    expect(walk(path.join(src, 'App.tsx')).files).toContain('lib/supabase.ts')
  })
})
