import { describe, it, expect } from 'vitest'
import {
  cleanCode, isCompleteCode, secondsLeft, savePending, loadPending, clearPending,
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
  it('keeps digits only and at most 6', () => {
    expect(cleanCode('123 456')).toBe('123456')
    expect(cleanCode('12-34-56-78')).toBe('123456')
    expect(cleanCode(' a1b2 ')).toBe('12')
    expect(cleanCode('')).toBe('')
  })
  it('knows when a code is complete', () => {
    expect(isCompleteCode('123456')).toBe(true)
    expect(isCompleteCode('12345')).toBe(false)
    expect(isCompleteCode('12345a')).toBe(false)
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
