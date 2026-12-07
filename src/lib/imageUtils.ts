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

export interface BgColor { r: number; g: number; b: number }

/**
 * Auto-detect the background colour by sampling the full perimeter of the
 * image (all 4 edges) and returning the median R, G, B values.
 * The median is robust — a few logo pixels touching the edge won't throw it off.
 */
export function detectBgColor(
  source: HTMLImageElement | HTMLCanvasElement,
): BgColor {
  const w = source instanceof HTMLCanvasElement ? source.width : source.naturalWidth
  const h = source instanceof HTMLCanvasElement ? source.height : source.naturalHeight
  const canvas = document.createElement('canvas')
  canvas.width = w; canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(source, 0, 0)
  const data = ctx.getImageData(0, 0, w, h).data
  return samplePerimeterMedian(data, w, h)
}

/**
 * Sample a colour from a source image at normalised (0–1, 0–1) coordinates.
 * Uses a 3×3 average around the sample point to reduce JPEG noise.
 */
export function sampleColorAt(
  source: HTMLImageElement,
  normX: number,
  normY: number,
): BgColor {
  const size = 5
  const canvas = document.createElement('canvas')
  canvas.width = size; canvas.height = size
  const ctx = canvas.getContext('2d')!
  const sx = normX * source.naturalWidth - size / 2
  const sy = normY * source.naturalHeight - size / 2
  ctx.drawImage(source, sx, sy, size, size, 0, 0, size, size)
  const d = ctx.getImageData(0, 0, size, size).data
  let r = 0, g = 0, b = 0
  const n = size * size
  for (let i = 0; i < n; i++) { r += d[i * 4]; g += d[i * 4 + 1]; b += d[i * 4 + 2] }
  return { r: Math.round(r / n), g: Math.round(g / n), b: Math.round(b / n) }
}

/**
 * Remove the background of a logo using edge-seeded flood fill.
 *
 * bgColor — pass null to auto-detect from the image perimeter.
 * tolerancePercent — 0 = exact match only, 100 = very aggressive (0–100).
 * maxWidth — if set, the canvas is scaled down to this width for performance
 *   (useful for live preview; use undefined when saving at full resolution).
 *
 * The algorithm:
 *   1. Seed the BFS from every perimeter pixel whose colour is within
 *      tolerance of bgColor (not just 4 corners).
 *   2. Flood-fill outward, marking matching connected pixels transparent.
 *   3. Apply a one-pixel feathering pass on the resulting edge so the
 *      boundary fades smoothly rather than leaving a hard fringe.
 */
export function removeBackground(
  source: HTMLImageElement | HTMLCanvasElement,
  bgColor: BgColor | null,
  tolerancePercent: number,
  maxWidth?: number,
): HTMLCanvasElement {
  const srcW = source instanceof HTMLCanvasElement ? source.width : source.naturalWidth
  const srcH = source instanceof HTMLCanvasElement ? source.height : source.naturalHeight

  // Scale down for preview performance
  const scale = maxWidth ? Math.min(1, maxWidth / Math.max(srcW, srcH)) : 1
  const width  = Math.max(1, Math.round(srcW * scale))
  const height = Math.max(1, Math.round(srcH * scale))

  const canvas = document.createElement('canvas')
  canvas.width = width; canvas.height = height
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(source, 0, 0, width, height)

  const imageData = ctx.getImageData(0, 0, width, height)
  const data = imageData.data

  // Determine background colour
  const bg = bgColor ?? samplePerimeterMedian(data, width, height)

  // Threshold: 0–100% maps to Manhattan distance 0–300.
  // Manhattan max = 765 (R+G+B each 255).
  // This scale means:
  //   10 → 30  (precise, needs almost exact match)
  //   30 → 90  (handles JPEG noise, plain printed backgrounds)
  //   50 → 150 (handles uneven lighting / scanned photos)
  //   80 → 240 (very aggressive)
  const threshold = tolerancePercent * 3

  // ── 1. Seed BFS from every matching perimeter pixel ───────────────────
  const visited     = new Uint8Array(width * height)
  const transparent = new Uint8Array(width * height)
  const queue: number[] = []

  function tryEnqueue(idx: number) {
    if (visited[idx]) return
    const px = idx * 4
    if (data[px + 3] < 10) { visited[idx] = 1; transparent[idx] = 1; return } // already transparent
    const dist = colorDist(data, px, bg)
    if (dist <= threshold) {
      visited[idx] = 1
      queue.push(idx)
    }
  }

  for (let x = 0; x < width; x++) {
    tryEnqueue(x)                            // top edge
    tryEnqueue((height - 1) * width + x)     // bottom edge
  }
  for (let y = 1; y < height - 1; y++) {
    tryEnqueue(y * width)                    // left edge
    tryEnqueue(y * width + width - 1)        // right edge
  }

  // ── 2. BFS flood fill ────────────────────────────────────────────────
  let head = 0
  while (head < queue.length) {
    const idx = queue[head++]
    transparent[idx] = 1

    const x = idx % width
    const y = (idx - x) / width

    if (x > 0)           tryNeighbour(idx - 1)
    if (x < width - 1)   tryNeighbour(idx + 1)
    if (y > 0)           tryNeighbour(idx - width)
    if (y < height - 1)  tryNeighbour(idx + width)
  }

  function tryNeighbour(n: number) {
    if (visited[n]) return
    visited[n] = 1
    const npx = n * 4
    if (data[npx + 3] < 10) { transparent[n] = 1; return }
    if (colorDist(data, npx, bg) <= threshold) queue.push(n)
  }

  // ── 3. Apply transparency + feathered edges ───────────────────────────
  // Feather threshold: pixels at the boundary that are within 1.5× the
  // removal distance get a proportional alpha so the edge softens.
  const featherLimit = threshold * 1.5

  for (let idx = 0; idx < width * height; idx++) {
    const px = idx * 4

    if (transparent[idx]) {
      data[px + 3] = 0
      continue
    }

    // Feathering: opaque pixel adjacent to a transparent one
    const x = idx % width
    const y = (idx - x) / width
    const nearTransparent =
      (x > 0           && transparent[idx - 1])      ||
      (x < width - 1   && transparent[idx + 1])      ||
      (y > 0           && transparent[idx - width])  ||
      (y < height - 1  && transparent[idx + width])

    if (nearTransparent) {
      const dist = colorDist(data, px, bg)
      if (dist < featherLimit) {
        // dist=0 → alpha 0 (fully transparent), dist=featherLimit → alpha 255 (fully opaque)
        data[px + 3] = Math.round(255 * Math.min(1, dist / featherLimit))
      }
    }
  }

  ctx.putImageData(imageData, 0, 0)
  return canvas
}

// ── Internal helpers ──────────────────────────────────────────────────────

function colorDist(data: Uint8ClampedArray, px: number, bg: BgColor): number {
  return (
    Math.abs(data[px]     - bg.r) +
    Math.abs(data[px + 1] - bg.g) +
    Math.abs(data[px + 2] - bg.b)
  )
}

function samplePerimeterMedian(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): BgColor {
  const rs: number[] = []
  const gs: number[] = []
  const bs: number[] = []

  function push(idx: number) {
    const px = idx * 4
    if (data[px + 3] < 10) return // skip already-transparent pixels
    rs.push(data[px]); gs.push(data[px + 1]); bs.push(data[px + 2])
  }

  // Sample every pixel on all 4 edges
  for (let x = 0; x < width; x++) {
    push(x)
    push((height - 1) * width + x)
  }
  for (let y = 1; y < height - 1; y++) {
    push(y * width)
    push(y * width + width - 1)
  }

  if (rs.length === 0) return { r: 255, g: 255, b: 255 }

  rs.sort((a, b) => a - b)
  gs.sort((a, b) => a - b)
  bs.sort((a, b) => a - b)
  const mid = Math.floor(rs.length / 2)
  return { r: rs[mid], g: gs[mid], b: bs[mid] }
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

/**
 * Map a click on an <img> element (with object-contain sizing) back to
 * normalised source-image coordinates (0–1, 0–1).
 * Returns null if the click landed on the letterbox padding.
 */
export function objectContainNormCoords(
  e: React.MouseEvent<HTMLImageElement>,
): { normX: number; normY: number } | null {
  const el = e.currentTarget
  const rect = el.getBoundingClientRect()
  const natW = el.naturalWidth
  const natH = el.naturalHeight
  const boxW = rect.width
  const boxH = rect.height

  const natAspect = natW / natH
  const boxAspect = boxW / boxH

  let imgW: number, imgH: number, imgLeft: number, imgTop: number
  if (natAspect > boxAspect) {
    imgW = boxW; imgH = boxW / natAspect
    imgLeft = 0; imgTop = (boxH - imgH) / 2
  } else {
    imgH = boxH; imgW = boxH * natAspect
    imgLeft = (boxW - imgW) / 2; imgTop = 0
  }

  const relX = (e.clientX - rect.left - imgLeft) / imgW
  const relY = (e.clientY - rect.top  - imgTop)  / imgH
  if (relX < 0 || relX > 1 || relY < 0 || relY > 1) return null
  return { normX: relX, normY: relY }
}
