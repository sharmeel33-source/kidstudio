import { describe, expect, it } from 'vitest'
import { dbErrorMessage } from './dbErrors'

describe('dbErrorMessage', () => {
  it('explains a missing database update', () => {
    expect(dbErrorMessage({ message: 'column "colourways" does not exist' }, 'x')).toMatch(/needs updating/)
  })
  it('says plainly when the network is down or the sign-in ran out', () => {
    expect(dbErrorMessage(new TypeError('Failed to fetch'), 'x')).toMatch(/internet connection/)
    expect(dbErrorMessage({ message: 'JWT expired' }, 'x')).toMatch(/sign in again/)
  })
  it('falls back when there is no message', () => {
    expect(dbErrorMessage(null, 'Could not load.')).toBe('Could not load.')
  })
})
