/**
 * Which logo file types the app accepts, and how each is stored. The storage
 * bucket allows the same three types (see supabase/security-hardening-2026-12-24.sql).
 * HEIC/HEIF is decoded only by Apple browsers (Safari, and so the iPhone app). There it is
 * converted to PNG with the browser's own decoder (`heicToPng`): no extra package, which
 * avoids the LGPL licence of the HEIC decoder libraries. Other browsers refuse it with a clear message.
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
    ? 'This is a HEIC photo and this browser cannot open it. Open the app on an iPhone or iPad (they can), or save the picture as JPG or PNG first.'
    : 'Please choose a JPG, PNG or WebP picture.'
}

/** HEIC/HEIF as a PNG file, using the browser's own decoder; null where the browser cannot open HEIC. */
export async function heicToPng(file: File): Promise<File | null> {
  try {
    const bitmap = await createImageBitmap(file)
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0)
    bitmap.close()
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
    return blob ? new File([blob], file.name.replace(/\.[^.]+$/, '') + '.png', { type: 'image/png' }) : null
  } catch {
    return null
  }
}
