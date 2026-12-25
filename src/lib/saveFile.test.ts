import { describe, expect, it } from 'vitest'
import { isAppleTouch, SAVE_MESSAGES } from './saveFile'

describe('isAppleTouch', () => {
  it('knows iPhones and iPads, including iPads that call themselves Macs', () => {
    expect(isAppleTouch('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5)).toBe(true)
    expect(isAppleTouch('Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)', 5)).toBe(true)
    expect(isAppleTouch('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(true)
  })
  it('leaves computers and Android alone', () => {
    expect(isAppleTouch('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe(false)
    expect(isAppleTouch('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130', 0)).toBe(false)
    expect(isAppleTouch('Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile', 5)).toBe(false)
  })
  it('never says "saved" when the picture only went to the share list', () => {
    expect(SAVE_MESSAGES['share-list']).not.toMatch(/^Picture saved/)
  })
})
