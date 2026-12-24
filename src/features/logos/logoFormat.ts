/**
 * Which logo file types the app accepts, and how each is stored. The storage
 * bucket allows the same three types (see supabase/security-hardening-2026-12-24.sql).
 * HEIC/HEIF is not decoded by Chrome, Firefox or Edge, so it is refused with a
 * clear message; an iPhone converts its own photos to JPEG when they are
 * chosen through the file picker.
 */
export const LOGO_TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
} as const

export type LogoType = keyof typeof LOGO_TYPES

export interface LogoFormat { contentType: LogoType; ext: (typeof LOGO_TYPES)[LogoType] }

const BY_EXTENSION: Record<string, LogoType> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
}

/** The type to store a picked file as, or null if it is not an accepted logo type. */
export function logoFormat(file: { type: string; name: string }): LogoFormat | null {
  const type = file.type.toLowerCase()
  const byName = BY_EXTENSION[file.name.split('.').pop()?.toLowerCase() ?? '']
  const contentType = type in LOGO_TYPES ? (type as LogoType) : type === '' ? byName : undefined
  return contentType ? { contentType, ext: LOGO_TYPES[contentType] } : null
}

export function isHeic(file: { type: string; name: string }): boolean {
  return /image\/hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name)
}

export function unsupportedLogoMessage(file: { type: string; name: string }): string {
  return isHeic(file)
    ? 'This is a HEIC photo, which most browsers cannot open. On an iPhone, choose it from the Photos picker (it is converted automatically), or save it as JPG or PNG first.'
    : 'Please choose a JPG, PNG or WebP picture.'
}
