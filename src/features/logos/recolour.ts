/** A copy of a logo with some of its colours changed (preview only). */
import { logoColours } from '@/features/advisor/pictures'
import { difference, fromHex, type ColourShare } from '@/features/advisor/colour'
import type { LogoArt } from './logoArt'

interface Swap { from: string; to: string }

/** Repaints every pixel belonging to a swapped colour, keeping its transparency. */
export function swapPixels(data: Uint8ClampedArray, palette: ColourShare[], swaps: Swap[]): void {
  if (!palette.length) return
  const closest = (rgb: [number, number, number]) => {
    let best = 0
    let score = Infinity
    palette.forEach((c, i) => {
      const d = (c.rgb[0] - rgb[0]) ** 2 + (c.rgb[1] - rgb[1]) ** 2 + (c.rgb[2] - rgb[2]) ** 2
      if (d < score) { score = d; best = i }
    })
    return best
  }
  const target = new Map<number, [number, number, number]>()
  for (const swap of swaps) {
    const from = fromHex(swap.from)
    const index = closest(from)
    // a colour the logo no longer has is left alone
    if (difference(palette[index].rgb, from) < 20) target.set(index, fromHex(swap.to))
  }
  if (!target.size) return
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue
    const to = target.get(closest([data[i], data[i + 1], data[i + 2]]))
    if (to) data.set(to, i)
  }
}

// one object per art and colour set, so effect maps stay cached
const cache = new WeakMap<LogoArt, Map<string, LogoArt>>()

export function recolour(art: LogoArt, swaps: Swap[]): LogoArt {
  if (!swaps.length) return art
  let made = cache.get(art)
  if (!made) cache.set(art, made = new Map())
  const key = swaps.map(s => `${s.from}>${s.to}`).join()
  let result = made.get(key)
  if (!result) {
    const canvas = document.createElement('canvas')
    canvas.width = art.canvas.width
    canvas.height = art.canvas.height
    const context = canvas.getContext('2d', { willReadFrequently: true })!
    context.drawImage(art.canvas, 0, 0)
    const picture = context.getImageData(0, 0, canvas.width, canvas.height)
    swapPixels(picture.data, logoColours(art).colours, swaps)
    context.putImageData(picture, 0, 0)
    made.set(key, result = { ...art, canvas })
  }
  return result
}
