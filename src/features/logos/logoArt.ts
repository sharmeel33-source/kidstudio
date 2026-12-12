/** Loads logo artwork for the 3D shirt, trimmed to the visible design. */
import { useEffect, useState } from 'react'
import { clearEdgeStrips } from '@/lib/logoCleanup'
import type { LogoWithUrl } from '@/types/database'

export interface LogoArt {
  canvas: HTMLCanvasElement
  /** width ÷ height of the trimmed artwork */
  aspect: number
  /** farthest visible point from the middle, as a share of the width */
  reach: number
  /** no see-through pixels at all: the background was probably not removed */
  opaque: boolean
}

export type LogoArtState = LogoArt | 'error'

const MAX_SIDE = 1024
const VISIBLE_ALPHA = 12

/** The smallest rectangle holding every visible pixel of RGBA data. */
export function trimBounds(data: Uint8ClampedArray, width: number, height: number) {
  let left = width, top = height, right = -1, bottom = -1
  let opaque = true
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = data[(y * width + x) * 4 + 3]
      if (alpha < 250) opaque = false
      if (alpha < VISIBLE_ALPHA) continue
      if (x < left) left = x
      if (x > right) right = x
      if (y < top) top = y
      if (y > bottom) bottom = y
    }
  }
  if (right < 0) return null
  return { left, top, width: right - left + 1, height: bottom - top + 1, opaque }
}

function artReach(data: Uint8ClampedArray, width: number, height: number): number {
  let farthest = 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] < VISIBLE_ALPHA) continue
      farthest = Math.max(farthest, Math.hypot(x + 0.5 - width / 2, y + 0.5 - height / 2))
    }
  }
  return farthest / width
}

async function loadArt(url: string): Promise<LogoArt> {
  const image = new Image()
  image.crossOrigin = 'anonymous'
  image.src = url
  await image.decode()

  const scale = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight))
  const full = document.createElement('canvas')
  full.width = Math.max(1, Math.round(image.naturalWidth * scale))
  full.height = Math.max(1, Math.round(image.naturalHeight * scale))
  const context = full.getContext('2d', { willReadFrequently: true })!
  context.drawImage(image, 0, 0, full.width, full.height)

  // logos saved earlier may still carry a thin border line from background removal
  const picture = context.getImageData(0, 0, full.width, full.height)
  if (clearEdgeStrips(picture.data, full.width, full.height)) context.putImageData(picture, 0, 0)
  const bounds = trimBounds(picture.data, full.width, full.height)
  if (!bounds) throw new Error('The logo picture is empty.')

  const canvas = document.createElement('canvas')
  canvas.width = bounds.width
  canvas.height = bounds.height
  const trimmed = canvas.getContext('2d')!
  trimmed.drawImage(full, -bounds.left, -bounds.top)
  const reach = artReach(trimmed.getImageData(0, 0, bounds.width, bounds.height).data, bounds.width, bounds.height)
  return { canvas, aspect: bounds.width / bounds.height, reach, opaque: bounds.opaque }
}

// keyed by storage path: signed URLs change, the file does not
const cache = new Map<string, Promise<LogoArt>>()

export const artPath = (logo: LogoWithUrl) => logo.processed_path ?? logo.original_path

export function getLogoArt(logo: LogoWithUrl): Promise<LogoArt> {
  const path = artPath(logo)
  let art = cache.get(path)
  if (!art) {
    const url = logo.processedUrl ?? logo.originalUrl
    art = url ? loadArt(url) : Promise.reject(new Error('The logo file could not be found.'))
    art.catch(() => cache.delete(path))
    cache.set(path, art)
  }
  return art
}

/** Artwork for the logos in use, keyed by logo id. */
export function useLogoArt(logos: LogoWithUrl[], ids: string[]): Map<string, LogoArtState> {
  const [art, setArt] = useState(new Map<string, LogoArtState>())
  const wanted = [...new Set(ids)].sort().join()

  useEffect(() => {
    let cancelled = false
    for (const id of wanted.split(',')) {
      const logo = logos.find(l => l.id === id)
      if (!logo) continue
      const done = (value: LogoArtState) => {
        if (!cancelled) setArt(previous => new Map(previous).set(id, value))
      }
      getLogoArt(logo).then(done, () => done('error'))
    }
    return () => { cancelled = true }
  }, [logos, wanted])

  return art
}
