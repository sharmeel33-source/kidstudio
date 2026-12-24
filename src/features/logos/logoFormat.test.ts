import { describe, expect, it } from 'vitest'
import { isHeic, logoFormat, unsupportedLogoMessage } from './logoFormat'

describe('logoFormat', () => {
  it('accepts JPEG, PNG and WebP by type', () => {
    expect(logoFormat({ type: 'image/jpeg', name: 'a.jpg' })).toEqual({ contentType: 'image/jpeg', ext: 'jpg' })
    expect(logoFormat({ type: 'image/png', name: 'a.png' })).toEqual({ contentType: 'image/png', ext: 'png' })
    expect(logoFormat({ type: 'image/webp', name: 'a.webp' })).toEqual({ contentType: 'image/webp', ext: 'webp' })
  })
  it('uses the file name only when the browser gives no type', () => {
    expect(logoFormat({ type: '', name: 'logo.WEBP' })?.ext).toBe('webp')
    expect(logoFormat({ type: '', name: 'logo.bmp' })).toBeNull()
  })
  it('refuses other types, including GIF, SVG and HEIC', () => {
    for (const type of ['image/gif', 'image/svg+xml', 'image/heic', 'image/heif']) {
      expect(logoFormat({ type, name: 'x' })).toBeNull()
    }
  })
  it('recognises HEIC by type or name and explains it', () => {
    expect(isHeic({ type: 'image/heic', name: 'a' })).toBe(true)
    expect(isHeic({ type: '', name: 'IMG_1.HEIC' })).toBe(true)
    expect(isHeic({ type: 'image/png', name: 'a.png' })).toBe(false)
    expect(unsupportedLogoMessage({ type: 'image/heic', name: 'a' })).toMatch(/HEIC/)
    expect(unsupportedLogoMessage({ type: 'image/gif', name: 'a' })).toMatch(/JPG, PNG or WebP/)
  })
})
