import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { INSTAGRAM_MESSAGES } from './instagram'

const source = readFileSync('supabase/functions/ai-advisor/index.ts', 'utf8').replace(/\r\n/g, '\n')
const branch = source.slice(source.indexOf("body?.action === 'ig_status'"), source.indexOf('const kind = Object.hasOwn'))

describe('Instagram posting: the Edge Function is safe (read from its source)', () => {
  it('lets only the owner post or check, before anything else happens', () => {
    expect(branch.indexOf('!isOwner')).toBeGreaterThan(-1)
    expect(branch.indexOf('!isOwner')).toBeLessThan(branch.indexOf('IG_ACCESS_TOKEN'))
    expect(branch.indexOf('!isOwner')).toBeLessThan(branch.indexOf('igPost('))
  })
  it('posts only when the request says it was confirmed, with a size-limited caption', () => {
    expect(branch).toContain('body.confirm !== true')
    expect(branch).toContain('caption.length > 2200')
  })
  it('never sends the token to the app and reads it only from a secret', () => {
    expect(source).toContain("Deno.env.get('IG_ACCESS_TOKEN')")
    expect(branch).not.toMatch(/IG_ACCESS_TOKEN['"`)]?\s*\)\s*\}/)
    expect(/reply\([^)]*IG_ACCESS_TOKEN/.test(source)).toBe(false)
  })
  it('accepts only a JPEG and removes the parked file afterwards', () => {
    expect(source).toContain('bytes[0] !== 0xff')
    expect(source).toMatch(/finally \{[^}]*remove\(\[path\]\)/)
  })
})

describe('Instagram messages', () => {
  it('has plain words for every answer code', () => {
    for (const code of ['not_set_up', 'owner_only', 'signed_out', 'failed']) expect(INSTAGRAM_MESSAGES[code]).toBeTruthy()
  })
})
