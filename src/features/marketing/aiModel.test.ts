import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { MODELS, MODEL_AGES, MODEL_BACKDROPS, MODEL_MESSAGES, modelReplySchema } from './aiModel'

const source = readFileSync('supabase/functions/ai-advisor/index.ts', 'utf8').replace(/\r\n/g, '\n')
const rules = /const MODEL_COPY = '([^']*)'/.exec(source)?.[1] ?? ''

describe('AI model picture contract', () => {
  it('accepts a picture reply and rejects anything else', () => {
    expect(modelReplySchema.safeParse({ ok: true, image: { mime_type: 'image/png', data: 'A'.repeat(200) } }).success).toBe(true)
    expect(modelReplySchema.safeParse({ ok: true, image: { mime_type: 'image/gif', data: 'A'.repeat(200) } }).success).toBe(false)
    expect(modelReplySchema.safeParse({ ok: false, code: 'resting' }).success).toBe(true)
  })
  it('offers only a fixed list of ages, the same as the function', () => {
    const inFunction = /const MODEL_AGES = \[([^\]]*)\]/.exec(source)?.[1].split(',').map(n => Number(n.trim()))
    expect(inFunction).toEqual([...MODEL_AGES])
    expect(Object.keys(MODELS)).toEqual(MODEL_AGES.map(age => `boy${age}`))
  })
  it('asks for a professional modern studio photograph', () => {
    expect(source).toMatch(/professional, modern fashion studio photograph/)
  })
  it('tells the model to copy the shirt exactly, with no text or watermark', () => {
    expect(rules).toMatch(/Copy the shirt exactly/)
    expect(rules).toMatch(/Do not redraw/)
    expect(source).toContain('no watermark')
  })
  it('takes free text from nobody: the request body only names a fixed child and one picture', () => {
    expect(source).toContain('Object.hasOwn(MODEL_WHO, body.who)')
    expect(source).toContain('shirt.length < 1')
  })
  it('tries Gemini, then Cloudflare FLUX, and asks the fabric to be copied exactly', () => {
    expect(source).toContain("flux-2-klein-4b")
    expect(source.indexOf('geminiModelPicture(key')).toBeLessThan(source.indexOf('fluxModelPicture(account'))
    expect(source).toContain('exactly the fabric')
    expect(source).toContain('input_image_')
  })
  it('has a friendly message for every code', () => {
    for (const code of ['not_set_up', 'limit', 'resting', 'busy', 'signed_out', 'failed']) expect(MODEL_MESSAGES[code]).toBeTruthy()
  })
})

describe('the fabric must be copied as exactly as the AI can', () => {
  it('asks for the same pattern, colours and pattern size, on every part of the shirt', () => {
    expect(rules).toMatch(/same pattern, the same colours, and the same pattern size/)
    expect(rules).toMatch(/both sleeves, the collar and the pocket/)
    expect(rules).toMatch(/Do not add any other print/)
  })
  it('uses the fabric\'s few saved words only when they are plain words', () => {
    const clean = /const cleanLook = [\s\S]*?\n}\n/.exec(source)?.[0] ?? ''
    expect(clean).toContain('text.length <= 80')
    expect(clean).toContain('\\p{L}\\p{N}')
    expect(source).toContain('cleanLook(body.pattern)')
  })
})

describe('the failure message tells the truth', () => {
  it('has its own words for a picture the safety check refused, and retries it', () => {
    expect(MODEL_MESSAGES.flagged).toMatch(/safety check/)
    expect(source).toContain("new AiError('flagged'")
    expect(source).toContain('attempt <= 3')
    expect(source).toContain('fully and neatly dressed')
  })
})

describe('the backdrop of the AI picture', () => {
  it('has the same choices in the app and in the function, and asks the AI to draw it', () => {
    const block = /const MODEL_BACKDROPS[^{]*\{([\s\S]*?)\n\}/.exec(source)?.[1] ?? ''
    expect([...block.matchAll(/^\s+(\w+):/gm)].map(m => m[1])).toEqual(Object.keys(MODEL_BACKDROPS))
    expect(source).toContain("rules.replace('{backdrop}', backdrop)")
  })
})
