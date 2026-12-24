/** Browser-only helpers: photo files ⇄ pixels. */
import type { Raster } from './processing/geometry'

const MAX_PHOTO_SIDE = 3000
const MAX_PHOTO_BYTES = 1_000_000
export const MAX_TILE_BYTES = 700_000

export interface Photo {
  canvas: HTMLCanvasElement
  raster: Raster
  /** compressed copy kept so the fabric can be edited again */
  blob: Blob
}

function makeCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

function context(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('This browser cannot process images.')
  return ctx
}

function scaled(source: CanvasImageSource, width: number, height: number): HTMLCanvasElement {
  const canvas = makeCanvas(Math.max(1, Math.round(width)), Math.max(1, Math.round(height)))
  const ctx = context(canvas)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
  return canvas
}

function toJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      blob => (blob ? resolve(blob) : reject(new Error('Could not save the image.'))),
      'image/jpeg', quality,
    )
  })
}

/** Lower quality first, then size, until the JPEG fits. */
export async function encodeUnder(canvas: HTMLCanvasElement, maxBytes: number): Promise<Blob> {
  let current = canvas
  for (;;) {
    for (const quality of [0.92, 0.86, 0.8, 0.72]) {
      const blob = await toJpeg(current, quality)
      if (blob.size <= maxBytes) return blob
    }
    current = scaled(current, current.width * 0.85, current.height * 0.85)
  }
}

/** Decode an image file (the browser applies the phone's rotation). */
export async function loadPhoto(file: Blob, keepAsIs = false): Promise<Photo> {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode().catch(() => {
      throw new Error('This photo format could not be opened (HEIC photos only open on Apple devices). Please use a JPG, PNG or WebP.')
    })
    const fit = Math.min(1, MAX_PHOTO_SIDE / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = scaled(image, image.naturalWidth * fit, image.naturalHeight * fit)
    return {
      canvas,
      raster: context(canvas).getImageData(0, 0, canvas.width, canvas.height),
      blob: keepAsIs ? file : await encodeUnder(canvas, MAX_PHOTO_BYTES),
    }
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function rasterToCanvas(raster: Raster): HTMLCanvasElement {
  const canvas = makeCanvas(raster.width, raster.height)
  const image = context(canvas).createImageData(raster.width, raster.height)
  image.data.set(raster.data)
  context(canvas).putImageData(image, 0, 0)
  return canvas
}

/** Lets the screen show a "working" state before a heavy calculation. */
export const nextPaint = () =>
  new Promise<void>(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)))
