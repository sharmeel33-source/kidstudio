import { describe, it, expect } from 'vitest'
import {
  cleanCode, isCompleteCode, autoCheckMode, secondsLeft, savePending, loadPending, clearPending,
  friendlyAuthError, RESEND_SECONDS,
} from './codeSignIn'

function memoryStore() {
  const m = new Map<string, string>()
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  }
}

describe('cleanCode', () => {
  it('keeps digits only and at most 8', () => {
    expect(cleanCode('123 456')).toBe('123456')
    expect(cleanCode('12-34-56-78')).toBe('12345678')
    expect(cleanCode('1234567890')).toBe('12345678')
    expect(cleanCode(' a1b2 ')).toBe('12')
    expect(cleanCode('')).toBe('')
  })
  it('accepts 6 to 8 digits as a complete code', () => {
    expect(isCompleteCode('123456')).toBe(true)
    expect(isCompleteCode('1234567')).toBe(true)
    expect(isCompleteCode('12345678')).toBe(true)
    expect(isCompleteCode('12345')).toBe(false)
    expect(isCompleteCode('123456789')).toBe(false)
    expect(isCompleteCode('12345a')).toBe(false)
  })
})

describe('autoCheckMode', () => {
  it('does not check before 6 digits', () => {
    expect(autoCheckMode('1234', '12345')).toBe('no')
    expect(autoCheckMode('', '123')).toBe('no')
  })
  it('checks at once when autofill or paste brings the whole code', () => {
    expect(autoCheckMode('', '123456')).toBe('now')
    expect(autoCheckMode('', '12345678')).toBe('now')
    expect(autoCheckMode('1', '123456')).toBe('now')
  })
  it('waits a moment after a typed 6th or 7th digit, and checks at once at 8', () => {
    expect(autoCheckMode('12345', '123456')).toBe('soon')
    expect(autoCheckMode('123456', '1234567')).toBe('soon')
    expect(autoCheckMode('1234567', '12345678')).toBe('now')
  })
})

describe('secondsLeft', () => {
  it('counts down the resend wait and stops at 0', () => {
    expect(secondsLeft(1000, 1000)).toBe(RESEND_SECONDS)
    expect(secondsLeft(1000, 1000 + 59_500)).toBe(1)
    expect(secondsLeft(1000, 1000 + 60_000)).toBe(0)
    expect(secondsLeft(1000, 1000 + 999_000)).toBe(0)
  })
})

describe('pending code step', () => {
  it('is remembered, with its time', () => {
    const s = memoryStore()
    savePending(s, { email: 'a@b.com', sentAt: 5000 })
    expect(loadPending(s, 6000)).toEqual({ email: 'a@b.com', sentAt: 5000 })
  })
  it('is forgotten after an hour, when cleared, and when damaged', () => {
    const s = memoryStore()
    savePending(s, { email: 'a@b.com', sentAt: 0 })
    expect(loadPending(s, 61 * 60 * 1000)).toBeNull()
    savePending(s, { email: 'a@b.com', sentAt: 5000 })
    clearPending(s)
    expect(loadPending(s, 6000)).toBeNull()
    s.setItem('kidstudio-pending-code', '{not json')
    expect(loadPending(s, 6000)).toBeNull()
    s.setItem('kidstudio-pending-code', JSON.stringify({ email: '', sentAt: 1 }))
    expect(loadPending(s, 6000)).toBeNull()
  })
  it('ignores a time far in the future (a wrong phone clock earlier)', () => {
    const s = memoryStore()
    savePending(s, { email: 'a@b.com', sentAt: 10_000_000 })
    expect(loadPending(s, 1000)).toBeNull()
  })
})

describe('friendlyAuthError', () => {
  it('explains a wrong or old code', () => {
    expect(friendlyAuthError({ code: 'otp_expired', message: 'Token has expired or is invalid' }, 'verify')).toMatch(/did not work/)
  })
  it('explains rate limits differently for send and verify', () => {
    expect(friendlyAuthError({ status: 429 }, 'send')).toMatch(/Too many codes/)
    expect(friendlyAuthError({ status: 429 }, 'verify')).toMatch(/Too many tries/)
  })
  it('explains a failed security check', () => {
    expect(friendlyAuthError({ message: 'captcha verification process failed' }, 'send')).toMatch(/security check/)
  })
  it('has a safe fallback', () => {
    expect(friendlyAuthError(new Error('boom'), 'send')).toMatch(/Could not send/)
    expect(friendlyAuthError(undefined, 'verify')).toMatch(/Could not check/)
  })
})
