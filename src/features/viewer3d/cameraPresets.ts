import type { Vector3Tuple } from 'three'

export type PresetName = 'front' | 'back' | 'side' | 'auto'

export interface CameraPreset {
  position: Vector3Tuple
  target: Vector3Tuple
}

// The shirt model is centred on the origin; the camera sits a little above it.
const TARGET: Vector3Tuple = [0, 0, 0]
const DIST = 2.8

export const CAMERA_PRESETS: Record<Exclude<PresetName, 'auto'>, CameraPreset> = {
  front: { position: [0,      0.15, DIST],  target: TARGET },
  back:  { position: [0,      0.15, -DIST],  target: TARGET },
  side:  { position: [DIST,   0.15, 0.4],   target: TARGET },
}

export const DEFAULT_PRESET: PresetName = 'front'

const HALF_FOV = (23 * Math.PI) / 180 // the camera's vertical field of view is 46 degrees
/** Half the shirt's height and width in the viewer (model size x VIEW_SCALE), with a little air. */
const SHIRT_HALF_HEIGHT = 0.78
const SHIRT_HALF_WIDTH = 0.85

/**
 * How far back the camera must be for the WHOLE shirt to show above the controls.
 * `reserve` is the strip at the bottom (px) that the Front/Back/Side bar covers.
 * Never closer than the usual distance, so large screens look as before.
 */
export function fitDistance(width: number, height: number, reserve: number): number {
  if (width < 1 || height < 1) return DIST
  const usable = Math.max(0.4, (height - reserve) / height)
  const byHeight = SHIRT_HALF_HEIGHT / (Math.tan(HALF_FOV) * usable)
  const byWidth = SHIRT_HALF_WIDTH / (Math.tan(HALF_FOV) * (width / height))
  return Math.round(Math.max(DIST, byHeight, byWidth) * 20) / 20
}
