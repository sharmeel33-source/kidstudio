import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BACKGROUND_MESSAGES, backgroundReplySchema, SCENES } from './aiBackground'

describe('AI background contract', () => {
  it('accepts a picture reply and rejects anything else', () => {
    const png = { ok: true, image: { mime_type: 'image/png', data: 'A'.repeat(200) } }
    expect(backgroundReplySchema.safeParse(png).success).toBe(true)
    expect(backgroundReplySchema.safeParse({ ok: true, image: { mime_type: 'text/html', data: 'A'.repeat(200) } }).success).toBe(false)
    expect(backgroundReplySchema.safeParse({ ok: true, image: { mime_type: 'image/png', data: '' } }).success).toBe(false)
    expect(backgroundReplySchema.safeParse({ ok: false, code: 'busy' }).success).toBe(true)
  })
  it('offers a fixed list of scenes, never free text', () => {
    expect(Object.keys(SCENES).length).toBeGreaterThan(2)
    for (const scene of Object.values(SCENES)) expect(scene.label.length).toBeLessThan(40)
  })
  it('has a friendly message for every code the AI service can answer', () => {
    for (const code of ['not_set_up', 'limit', 'resting', 'busy', 'signed_out', 'failed']) {
      expect(BACKGROUND_MESSAGES[code]).toBeTruthy()
    }
  })
})

describe('the Edge Function matches the app (read from its source)', () => {
  const source = readFileSync('supabase/functions/ai-advisor/index.ts', 'utf8')
  it('knows exactly the scenes the app offers, and takes no free text', () => {
    const block = source.match(/const SCENES: Record<string, string> = \{([\s\S]*?)\n\}/)![1]
    const names = [...block.matchAll(/^\s*(\w+):/gm)].map(m => m[1]).sort()
    expect(names).toEqual(Object.keys(SCENES).sort())
    expect(source).toMatch(/Object\.hasOwn\(SCENES, body\.scene\)/)
  })
  it('asks for an empty scene only: no people, no clothing, never the shirt', () => {
    expect(source).toMatch(/no people, no clothing, no text, no logos/)
    expect(source).not.toMatch(/prompt: `[^`]*\$\{body\./)
  })
  it('never sends the shirt picture: the request has a prompt and steps only', () => {
    expect(source).toMatch(/\{ prompt: `\$\{SCENES\[scene\]\}\. \$\{SCENE_RULES\}`, steps: 4 \}/)
  })
})
