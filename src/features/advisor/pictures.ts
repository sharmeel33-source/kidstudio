/** Reads colours out of fabric photos and logo artwork (browser only). */
import { useEffect, useState } from 'react'
import { reduceColours } from '@/features/logos/effects/analyse'
import type { LogoArt } from '@/features/logos/logoArt'
import type { ColourShare } from './colour'
import { mainColours } from './palette'

const SIDE = 200

function pixelsOf(source: CanvasImageSource, width: number, height: number): Uint8ClampedArray {
  const scale = Math.min(1, SIDE / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.drawImage(source, 0, 0, canvas.width, canvas.height)
  return context.getImageData(0, 0, canvas.width, canvas.height).data
}

export interface LogoColours {
  colours: ColourShare[]
  /** soft shading or gradients that solid threads and inks cannot copy */
  shaded: boolean
}

/** How far (in RGB) a pixel may sit from its solid colour before it counts as shading. */
const SHADE_DISTANCE = 30
const SHADED_SHARE = 0.12

const logoCache = new WeakMap<LogoArt, LogoColours>()

export function logoColours(art: LogoArt): LogoColours {
  let result = logoCache.get(art)
  if (result) return result

  const data = pixelsOf(art.canvas, art.canvas.width, art.canvas.height)
  const { labels, palette } = reduceColours(data, 8)
  let total = 0
  let off = 0
  labels.forEach((label, i) => {
    if (label < 0) return
    total++
    const c = palette[label]
    if (Math.hypot(data[i * 4] - c[0], data[i * 4 + 1] - c[1], data[i * 4 + 2] - c[2]) > SHADE_DISTANCE) off++
  })
  result = { colours: mainColours(data, 8), shaded: total > 0 && off / total > SHADED_SHARE }
  logoCache.set(art, result)
  return result
}

// keyed by storage path: signed URLs change, the file does not
const fabricCache = new Map<string, ColourShare[]>()

export type FabricColours = ColourShare[] | 'loading' | 'error'

export async function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image()
  image.crossOrigin = 'anonymous'
  image.src = url
  await image.decode()
  return image
}

export async function fabricColoursOf(path: string, url: string): Promise<ColourShare[]> {
  const known = fabricCache.get(path)
  if (known) return known
  const image = await loadImage(url)
  const colours = mainColours(pixelsOf(image, image.naturalWidth, image.naturalHeight))
  fabricCache.set(path, colours)
  return colours
}

export function useFabricColours(path: string | null, url: string | null): FabricColours {
  const [loaded, setLoaded] = useState<{ path: string; colours: ColourShare[] | 'error' } | null>(null)

  useEffect(() => {
    if (!path || !url || fabricCache.has(path)) return
    let cancelled = false
    fabricColoursOf(path, url)
      .then(colours => { if (!cancelled) setLoaded({ path, colours }) })
      .catch(() => { if (!cancelled) setLoaded({ path, colours: 'error' }) })
    return () => { cancelled = true }
  }, [path, url])

  if (!path || !url) return 'error'
  return fabricCache.get(path) ?? (loaded?.path === path ? loaded.colours : 'loading')
}
