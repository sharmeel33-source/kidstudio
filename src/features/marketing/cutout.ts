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
export async function cutOutGarment(thumbnail: string): Promise<HTMLCanvasElement | null> {
  const image = await load(thumbnail)
  // bg null = detected from the picture's border; a gentle tolerance keeps fabric colours safe
  const canvas = removeBackground(image, null, 14)
  const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
  return isUsableCutout(transparentShare(data)) ? canvas : null
}
