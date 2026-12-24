/** Product pictures made from the design's saved 3D preview (browser only). No AI, no network. */
export type Format = 'square' | 'story'

export const FORMATS: Record<Format, { label: string; width: number; height: number }> = {
  square: { label: 'Square post', width: 1080, height: 1080 },
  story: { label: 'Story', width: 1080, height: 1920 },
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
export async function composePicture(thumbnail: string, format: Format, brand: string | null): Promise<Blob> {
  const { width, height } = FORMATS[format]
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = token('--color-surface-muted', '#F4EEE5')
  ctx.fillRect(0, 0, width, height)

  const image = await load(thumbnail)
  const room = { w: width * 0.86, h: height * (format === 'story' ? 0.6 : 0.78) }
  const scale = Math.min(room.w / image.naturalWidth, room.h / image.naturalHeight)
  const w = image.naturalWidth * scale
  const h = image.naturalHeight * scale
  const top = format === 'story' ? height * 0.14 : height * 0.06
  ctx.drawImage(image, (width - w) / 2, top, w, h)

  if (brand) {
    ctx.fillStyle = token('--color-text', '#2B2A28')
    ctx.textAlign = 'center'
    ctx.font = `600 ${format === 'story' ? 64 : 52}px Lora, serif`
    ctx.fillText(brand, width / 2, format === 'story' ? height * 0.86 : height * 0.93)
  }
  return new Promise((resolve, reject) =>
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('Could not make the picture.'))), 'image/jpeg', 0.92))
}
