/** Designs saved before 25 Dec 2026 have a small saved picture (320 px); new ones have 1024 px. */
export const SHARP_PICTURE_PX = 900

/** True when a design's saved picture is missing or too small for sharp marketing pictures. */
export function isSmallPicture(picture: string | null): Promise<boolean> {
  if (!picture) return Promise.resolve(true)
  return new Promise(resolve => {
    const image = new Image()
    image.onload = () => resolve(image.naturalWidth < SHARP_PICTURE_PX)
    image.onerror = () => resolve(false)
    image.src = picture
  })
}
