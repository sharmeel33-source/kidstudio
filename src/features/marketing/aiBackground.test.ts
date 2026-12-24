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
