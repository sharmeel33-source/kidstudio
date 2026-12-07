import type { PixelCrop } from 'react-image-crop'

/** Crop an HTMLImageElement to a Blob using an offscreen canvas. */
export function cropToBlob(image: HTMLImageElement, crop: PixelCrop): Promise<Blob> {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return Promise.reject(new Error('No 2d canvas context'))

  const scaleX = image.naturalWidth / image.width
  const scaleY = image.naturalHeight / image.height

  canvas.width = Math.round(crop.width * scaleX)
  canvas.height = Math.round(crop.height * scaleY)

  ctx.drawImage(
    image,
    Math.round(crop.x * scaleX),
    Math.round(crop.y * scaleY),
    Math.round(crop.width * scaleX),
    Math.round(crop.height * scaleY),
    0, 0,
    canvas.width, canvas.height,
  )

  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob)
      else reject(new Error('cropToBlob: canvas returned null'))
    }, 'image/jpeg', 0.92)
  })
}

/**
 * Remove the background from an image using flood-fill from the four corners.
 * Returns a new canvas with transparent background pixels.
 *
 * tolerancePercent: 0 = exact match only, 100 = remove almost everything.
 * A value of 15–30 works well for most solid-colour / white backgrounds.
 */
export function removeBackground(
  source: HTMLImageElement | HTMLCanvasElement,
  tolerancePercent: number,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = source instanceof HTMLCanvasElement ? source.width : source.naturalWidth
  canvas.height = source instanceof HTMLCanvasElement ? source.height : source.naturalHeight
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(source, 0, 0)

  const { width, height } = canvas
  const imageData = ctx.getImageData(0, 0, width, height)
  const data = imageData.data

  // Manhattan-distance threshold (each channel 0-255, so 0-765 total)
  const threshold = tolerancePercent * 7.65

  // Sample background colour from a 3×3 patch at the top-left corner
  const bgColor = sampleCornerColor(data, width)

  // BFS flood-fill starting from all four corners simultaneously
  const visited = new Uint8Array(width * height)
  const seeds = [0, width - 1, (height - 1) * width, height * width - 1]
  const queue: number[] = [...seeds]
  for (const s of seeds) visited[s] = 1

  let head = 0
  while (head < queue.length) {
    const idx = queue[head++]
    const px = idx * 4

    const dist =
      Math.abs(data[px]     - bgColor.r) +
      Math.abs(data[px + 1] - bgColor.g) +
      Math.abs(data[px + 2] - bgColor.b)

    if (dist > threshold) continue

    data[px + 3] = 0 // transparent

    const x = idx % width
    const y = (idx - x) / width

    if (x > 0           && !visited[idx - 1])     { visited[idx - 1]     = 1; queue.push(idx - 1) }
    if (x < width - 1   && !visited[idx + 1])     { visited[idx + 1]     = 1; queue.push(idx + 1) }
    if (y > 0           && !visited[idx - width])  { visited[idx - width] = 1; queue.push(idx - width) }
    if (y < height - 1  && !visited[idx + width])  { visited[idx + width] = 1; queue.push(idx + width) }
  }

  ctx.putImageData(imageData, 0, 0)
  return canvas
}

function sampleCornerColor(data: Uint8ClampedArray, width: number) {
  // Average the top-left 3×3 pixels
  let r = 0, g = 0, b = 0, n = 0
  for (let dy = 0; dy < 3; dy++) {
    for (let dx = 0; dx < 3; dx++) {
      const i = (dy * width + dx) * 4
      r += data[i]; g += data[i + 1]; b += data[i + 2]
      n++
    }
  }
  return { r: r / n, g: g / n, b: b / n }
}

/** Convert a canvas to a PNG Blob. */
export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob)
      else reject(new Error('canvasToBlob returned null'))
    }, 'image/png')
  })
}

/** Sanitise a filename for safe storage paths. */
export function safeFilename(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, '-')
    .replace(/^-+|-+$/g, '')
}
