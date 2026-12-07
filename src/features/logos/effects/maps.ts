/** Builds and caches the textures a logo needs for the method previews. */
import * as THREE from 'three'
import type { LogoArt } from '@/features/logos/logoArt'
import {
  distanceTo, nearestSolid, reduceColours, signedDistance, silhouette, stitchAngles, type Rgb,
} from './analyse'
import { MAP_PADDING } from './patch'

const ART_SIDE = 384

export interface EffectMaps {
  /** the artwork as it is */
  full: THREE.DataTexture
  /** reduced to solid colours */
  flat: THREE.DataTexture
  /** r: distance to outline, g: distance to colour edge, b: stitch angle, a: distance to silhouette */
  field: THREE.DataTexture
  artPx: [number, number]
  padPx: number
  palette: Rgb[]
  /** colour of each pixel, -1 = see-through (for the fine-detail check) */
  labels: Int8Array
  width: number
}

const cache = new WeakMap<LogoArt, Map<number, EffectMaps>>()

export function getEffectMaps(art: LogoArt, colourCount: number): EffectMaps {
  let byCount = cache.get(art)
  if (!byCount) cache.set(art, byCount = new Map())
  let maps = byCount.get(colourCount)
  if (!maps) byCount.set(colourCount, maps = buildMaps(art, colourCount))
  return maps
}

function colourTexture(pixels: Uint8Array<ArrayBuffer>, width: number, height: number) {
  const texture = new THREE.DataTexture(pixels, width, height)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 8
  texture.needsUpdate = true
  return texture
}

function buildMaps(art: LogoArt, colourCount: number): EffectMaps {
  const scale = ART_SIDE / Math.max(art.canvas.width, art.canvas.height)
  const artWidth = Math.max(1, Math.round(art.canvas.width * scale))
  const artHeight = Math.max(1, Math.round(art.canvas.height * scale))
  const pad = Math.round(ART_SIDE * MAP_PADDING)
  const width = artWidth + 2 * pad
  const height = artHeight + 2 * pad

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.drawImage(art.canvas, pad, pad, artWidth, artHeight)
  const { data } = context.getImageData(0, 0, width, height)

  const { labels, palette } = reduceColours(data, colourCount)
  const source = nearestSolid(labels, width)

  const full = new Uint8Array(width * height * 4)
  const flat = new Uint8Array(width * height * 4)
  for (let i = 0; i < width * height; i++) {
    const from = Math.max(0, source[i])
    const colour = palette[Math.max(0, labels[from])] ?? [0, 0, 0]
    const own = data[i * 4 + 3] > 0 ? i : from
    for (let k = 0; k < 3; k++) {
      full[i * 4 + k] = data[own * 4 + k]
      flat[i * 4 + k] = colour[k]
    }
    full[i * 4 + 3] = data[i * 4 + 3]
    flat[i * 4 + 3] = 255
  }

  const inside = Uint8Array.from(labels, l => (l >= 0 ? 1 : 0))
  const outline = signedDistance(inside, width, height)
  const filled = signedDistance(silhouette(labels, width, height), width, height)
  const seam = distanceTo(
    i => labels[i] < 0 || labels[i] !== labels[i + 1] || labels[i] !== labels[i + width],
    width, height,
  )
  const angles = stitchAngles(labels, width)

  const half = new Uint16Array(width * height * 4)
  for (let i = 0; i < width * height; i++) {
    const near = Math.max(0, source[i])
    half[i * 4] = THREE.DataUtils.toHalfFloat(outline[i])
    half[i * 4 + 1] = THREE.DataUtils.toHalfFloat(seam[i])
    half[i * 4 + 2] = THREE.DataUtils.toHalfFloat(angles[near])
    half[i * 4 + 3] = THREE.DataUtils.toHalfFloat(filled[i])
  }
  const field = new THREE.DataTexture(half, width, height, THREE.RGBAFormat, THREE.HalfFloatType)
  field.magFilter = field.minFilter = THREE.LinearFilter
  field.needsUpdate = true

  return {
    full: colourTexture(full, width, height),
    flat: colourTexture(flat, width, height),
    field,
    artPx: [artWidth, artHeight],
    padPx: pad,
    palette,
    labels,
    width,
  }
}
