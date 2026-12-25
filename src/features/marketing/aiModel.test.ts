import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { MODELS, MODEL_MESSAGES, modelReplySchema } from './aiModel'

const source = readFileSync('supabase/functions/ai-advisor/index.ts', 'utf8').replace(/\r\n/g, '\n')
const rules = /const MODEL_RULES = '([^']*)'/.exec(source)?.[1] ?? ''

describe('AI model picture contract', () => {
  it('accepts a picture reply and rejects anything else', () => {
    expect(modelReplySchema.safeParse({ ok: true, image: { mime_type: 'image/png', data: 'A'.repeat(200) } }).success).toBe(true)
    expect(modelReplySchema.safeParse({ ok: true, image: { mime_type: 'image/gif', data: 'A'.repeat(200) } }).success).toBe(false)
    expect(modelReplySchema.safeParse({ ok: false, code: 'resting' }).success).toBe(true)
  })
  it('offers only a fixed list of children, the same names as the function', () => {
    for (const id of Object.keys(MODELS)) expect(source).toContain(`${id}: 'a smiling boy`)
  })
  it('tells the model to copy the shirt exactly, with no text or watermark', () => {
    expect(rules).toMatch(/exact copy/)
    expect(rules).toMatch(/Do not redraw/)
    expect(rules).toMatch(/No text, no watermark/)
  })
  it('takes free text from nobody: the request body only names a fixed child and one picture', () => {
    expect(source).toContain('Object.hasOwn(MODEL_WHO, body.who)')
    expect(source).toContain('shirt.length !== 1')
  })
  it('has a friendly message for every code', () => {
    for (const code of ['not_set_up', 'limit', 'resting', 'busy', 'signed_out', 'failed']) expect(MODEL_MESSAGES[code]).toBeTruthy()
  })
})
