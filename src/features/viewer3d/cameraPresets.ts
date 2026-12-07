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
