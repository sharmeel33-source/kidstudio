/**
 * Cutting the garment out of its saved preview picture, so it can stand on any
 * background WITHOUT being redrawn. The preview is the real 3D render on a flat
 * colour: the cut-out only makes that flat colour transparent (flood fill from the
 * edges, existing `removeBackground`), so every pixel of the garment stays exactly
 * as rendered. If the result looks unreliable the caller keeps the original picture.
 */
import { removeBackground } from '@/lib/imageUtils'

/** Share of fully see-through pixels (alpha 0..255 array, 4 bytes per pixel). */
export function transparentShare(rgba: ArrayLike<number>): number {
  const pixels = Math.floor(rgba.length / 4)
  if (!pixels) return 0
  let clear = 0
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] < 16) clear++
  return clear / pixels
}

/**
 * A usable cut-out removes a sensible part of the picture: some background, but not
 * the garment itself. Outside these limits the fill leaked into the shirt or found nothing.
 */
export const CUTOUT_LIMITS = { min: 0.12, max: 0.85 }

export const isUsableCutout = (share: number) => share >= CUTOUT_LIMITS.min && share <= CUTOUT_LIMITS.max

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('The picture could not be opened.'))
    image.src = src
  })
}

/** The garment on a transparent background, or null if the cut-out cannot be trusted. */
export async function cutOutGarment(thumbnail: string, tolerance = 14): Promise<HTMLCanvasElement | null> {
  const image = await load(thumbnail)
  // bg null = detected from the picture's border; a gentle tolerance keeps fabric colours safe
  const canvas = removeBackground(image, null, tolerance)
  const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
  return isUsableCutout(transparentShare(data)) ? canvas : null
}

/** The box around everything that is not see-through (alpha above 16), or null if there is nothing. */
export function opaqueBounds(rgba: ArrayLike<number>, width: number, height: number) {
  let [x0, y0, x1, y1] = [width, height, -1, -1]
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (rgba[(y * width + x) * 4 + 3] > 16) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }
}

/**
 * The saved preview cropped close around the shirt (on white), so the shirt fills the small picture the AI gets and
 * its fabric, collar, buttons and logo keep as many pixels as possible. The whole picture if the cut-out cannot be trusted.
 */
export async function tightShirtPicture(thumbnail: string): Promise<HTMLCanvasElement | HTMLImageElement> {
  const cut = await cutOutGarment(thumbnail).catch(() => null)
  const original = await load(thumbnail)
  if (!cut) return original
  const box = opaqueBounds(cut.getContext('2d')!.getImageData(0, 0, cut.width, cut.height).data, cut.width, cut.height)
  if (!box) return original
  const pad = Math.round(Math.max(box.w, box.h) * 0.04)
  const [x, y] = [Math.max(0, box.x - pad), Math.max(0, box.y - pad)]
  const [w, h] = [Math.min(original.naturalWidth - x, box.w + 2 * pad), Math.min(original.naturalHeight - y, box.h + 2 * pad)]
  const out = document.createElement('canvas')
  out.width = w
  out.height = h
  const ctx = out.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(original, x, y, w, h, 0, 0, w, h) // the real render, not the cut-out: every pixel as drawn
  return out
}
