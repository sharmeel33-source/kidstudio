/** The crop on the straightened fabric: which repeats make up the tile. */
import type { Plane, Raster } from './geometry.ts'
import { renderPlane } from './geometry.ts'
import { detectRepeat } from './detectRepeat.ts'

/**
 * All positions and sizes are fractions of the straightened rectangle
 * (so they stay valid at any picture resolution).
 */
export interface Pattern {
  plain: boolean
  x0: number
  y0: number
  periodX: number
  periodY: number
  nx: number
  ny: number
}

export const MAX_REPEATS = 12
/** Extra strip beyond the crop, as a share of one repeat, used to hide seams. */
export const BLEND_SHARE = 0.25

const ANALYSIS_SIZE = 900

/** As many whole repeats as fit, centred, leaving room for the blend strip. */
export function suggestCrop(periodX: number, periodY: number): Pattern {
  const count = (p: number) => Math.max(1, Math.min(MAX_REPEATS, Math.floor(1 / p - BLEND_SHARE)))
  const nx = count(periodX)
  const ny = count(periodY)
  const start = (n: number, p: number) => Math.max(0, (1 - (n + BLEND_SHARE) * p) / 2)
  return { plain: false, x0: start(nx, periodX), y0: start(ny, periodY), periodX, periodY, nx, ny }
}

/** Keep a hand-adjusted crop inside the picture. */
export function clampPattern(p: Pattern): Pattern {
  const periodX = Math.min(0.8, Math.max(0.005, p.periodX))
  const periodY = Math.min(0.8, Math.max(0.005, p.periodY))
  const count = (n: number, period: number) =>
    Math.max(1, Math.min(n, MAX_REPEATS, Math.floor(1 / period - BLEND_SHARE)))
  const nx = count(p.nx, periodX)
  const ny = count(p.ny, periodY)
  const start = (v: number, n: number, period: number) =>
    Math.min(Math.max(0, v), Math.max(0, 1 - (n + BLEND_SHARE) * period))
  return {
    ...p, periodX, periodY, nx, ny,
    x0: start(p.x0, nx, periodX), y0: start(p.y0, ny, periodY),
  }
}

/** A central square for fabric with no pattern. */
export function plainCrop(plane: Plane): Pattern {
  const side = Math.min(plane.width, plane.height) * 0.7
  const periodX = side / plane.width
  const periodY = side / plane.height
  return {
    plain: true, nx: 1, ny: 1, periodX, periodY,
    x0: (1 - periodX) / 2, y0: (1 - periodY) / 2,
  }
}

export function renderOverview(photo: Raster, plane: Plane, maxSide: number): Raster {
  const scale = Math.min(1, maxSide / Math.max(plane.width, plane.height))
  return renderPlane(
    photo, plane, 0, 0, plane.width, plane.height,
    Math.max(1, Math.round(plane.width * scale)), Math.max(1, Math.round(plane.height * scale)),
  )
}

export function detectPattern(photo: Raster, plane: Plane): Pattern {
  const overview = renderOverview(photo, plane, ANALYSIS_SIZE)
  const found = detectRepeat(overview)
  if (!found) return plainCrop(plane)
  return suggestCrop(found.periodX / overview.width, found.periodY / overview.height)
}
