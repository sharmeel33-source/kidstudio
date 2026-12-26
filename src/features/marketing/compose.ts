/** Product pictures made from the design's saved 3D preview (browser only). No AI, no network. */
export type Format = 'square' | 'portrait' | 'story'

import { cutOutGarment } from './cutout'

/** Built-in backgrounds (no AI, no network). Colours come from the app's design tokens. */
export const BACKGROUNDS = {
  studio: { label: 'Studio' },
  warm: { label: 'Warm' },
  dark: { label: 'Dark' },
} as const
export type Background = keyof typeof BACKGROUNDS

export const FORMATS: Record<Format, { label: string; width: number; height: number }> = {
  square: { label: 'Square post (1:1)', width: 1080, height: 1080 },
  portrait: { label: 'Portrait post (4:5)', width: 1080, height: 1350 },
  story: { label: 'Story (9:16)', width: 1080, height: 1920 },
}

const token = (name: string, fallback: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('The picture could not be opened.'))
    image.src = src
  })
}

/** The preview on a calm studio background, with the brand name under it. */
export async function composePicture(
  thumbnail: string,
  format: Format,
  brand: string | null,
  background: Background = 'studio',
  /** an AI-made scene (data URL) drawn behind the garment instead of a built-in background */
  scene: string | null = null,
): Promise<Blob> {
  const { width, height } = FORMATS[format]
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  const dark = background === 'dark'
  if (background === 'studio') {
    ctx.fillStyle = token('--color-surface-muted', '#F4EEE5')
  } else {
    const gradient = ctx.createLinearGradient(0, 0, width * 0.3, height)
    gradient.addColorStop(0, token(dark ? '--color-text' : '--color-accent-soft', dark ? '#2B2A28' : '#F3E7D9'))
    gradient.addColorStop(1, token(dark ? '--color-text-muted' : '--color-beige', dark ? '#7A746B' : '#E9DFD0'))
    ctx.fillStyle = gradient
  }
  ctx.fillRect(0, 0, width, height)
  if (scene) {
    const picture = await load(scene)
    const cover = Math.max(width / picture.naturalWidth, height / picture.naturalHeight)
    const [dw, dh] = [picture.naturalWidth * cover, picture.naturalHeight * cover]
    ctx.drawImage(picture, (width - dw) / 2, (height - dh) / 2, dw, dh)
  }

  // the garment cut out of its flat preview colour, or the whole picture if that cannot be trusted
  const cutout = await cutOutGarment(thumbnail).catch(() => null)
  const image = cutout ?? await load(thumbnail)
  const [sourceW, sourceH] = image instanceof HTMLCanvasElement ? [image.width, image.height] : [image.naturalWidth, image.naturalHeight]
  const room = { w: width * 0.86, h: height * (format === 'story' ? 0.6 : 0.78) }
  const scale = Math.min(room.w / sourceW, room.h / sourceH)
  const w = sourceW * scale
  const h = sourceH * scale
  const top = format === 'story' ? height * 0.14 : height * 0.06
  if (cutout) { ctx.shadowColor = 'rgba(0,0,0,0.25)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 18 }
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, (width - w) / 2, top, w, h)
  ctx.shadowColor = 'transparent'

  if (brand && scene) {
    // readable on any picture: the name sits on a soft light panel
    ctx.fillStyle = 'rgba(255,255,255,0.78)'
    const [bx, bw, bh] = [width * 0.25, width * 0.5, format === 'story' ? 96 : 80]
    const by = (format === 'story' ? height * 0.86 : height * 0.93) - bh * 0.68
    ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, bh / 2); ctx.fill()
  }
  if (brand) {
    ctx.fillStyle = dark ? token('--color-surface', '#FFFFFF') : token('--color-text', '#2B2A28')
    ctx.textAlign = 'center'
    ctx.font = `600 ${format === 'story' ? 64 : 52}px Lora, serif`
    ctx.fillText(brand, width / 2, format === 'story' ? height * 0.86 : height * 0.93)
  }
  return new Promise((resolve, reject) =>
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('Could not make the picture.'))), 'image/jpeg', 0.92))
}

/** Where to draw a picture so it fills the frame (cropping the overflow), centred. */
export function coverRect(srcW: number, srcH: number, width: number, height: number) {
  const scale = Math.max(width / srcW, height / srcH)
  const w = srcW * scale
  const h = srcH * scale
  return { x: (width - w) / 2, y: (height - h) / 2, w, h }
}

/** The average colour of one edge row of a picture, as an rgb() string. */
function edgeColour(image: HTMLImageElement, bottom: boolean): string {
  const probe = document.createElement('canvas')
  probe.width = 64
  probe.height = 64
  const ctx = probe.getContext('2d')!
  ctx.drawImage(image, 0, 0, 64, 64)
  const { data } = ctx.getImageData(0, bottom ? 62 : 0, 64, 2)
  const sum = [0, 0, 0]
  for (let i = 0; i < data.length; i += 4) { sum[0] += data[i]; sum[1] += data[i + 1]; sum[2] += data[i + 2] }
  const n = data.length / 4
  return `rgb(${Math.round(sum[0] / n)}, ${Math.round(sum[1] / n)}, ${Math.round(sum[2] / n)})`
}

/**
 * A picture framed for sharing, with the brand name under it. The owner's own photo fills the frame ('cover', the overflow is cropped);
 * the AI picture is shown WHOLE ('contain': head to feet, never cropped) and the frame is filled with its own backdrop colours.
 */
export async function composePhoto(photo: string, format: Format, brand: string | null, fit: 'cover' | 'contain' = 'cover'): Promise<Blob> {
  const { width, height } = FORMATS[format]
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  const image = await load(photo)
  let at = coverRect(image.naturalWidth, image.naturalHeight, width, height)
  if (fit === 'contain') {
    const gradient = ctx.createLinearGradient(0, 0, 0, height)
    gradient.addColorStop(0, edgeColour(image, false))
    gradient.addColorStop(1, edgeColour(image, true))
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, width, height)
    const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight)
    const [w, h] = [image.naturalWidth * scale, image.naturalHeight * scale]
    at = { x: (width - w) / 2, y: (height - h) / 2, w, h }
  }
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, at.x, at.y, at.w, at.h)
  if (brand) {
    ctx.fillStyle = 'rgba(255,255,255,0.78)'
    const [bx, bw, bh] = [width * 0.25, width * 0.5, format === 'story' ? 96 : 80]
    const by = (format === 'story' ? height * 0.9 : height * 0.93) - bh * 0.68
    ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, bh / 2); ctx.fill()
    ctx.fillStyle = token('--color-text', '#2B2A28')
    ctx.textAlign = 'center'
    ctx.font = `600 ${format === 'story' ? 56 : 48}px Lora, serif`
    ctx.fillText(brand, width / 2, format === 'story' ? height * 0.9 : height * 0.93)
  }
  return new Promise((resolve, reject) =>
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('Could not make the picture.'))), 'image/jpeg', 0.92))
}
