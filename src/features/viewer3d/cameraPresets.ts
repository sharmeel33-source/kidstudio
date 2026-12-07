import type { Vector3Tuple } from 'three'

export type PresetName = 'front' | 'back' | 'side' | 'auto'

export interface CameraPreset {
  position: Vector3Tuple
  target: Vector3Tuple
}

// Shirt visual centre is near y=0.1; we look slightly above it for a natural
// fashion-photo angle (looking at the chest/collar area, not the geometric centre).
const TARGET: Vector3Tuple = [0, 0.15, 0]
const DIST = 2.8

export const CAMERA_PRESETS: Record<Exclude<PresetName, 'auto'>, CameraPreset> = {
  front: { position: [0,      0.3,  DIST],  target: TARGET },
  back:  { position: [0,      0.3, -DIST],  target: TARGET },
  side:  { position: [DIST,   0.3,  0.4],   target: TARGET },
}

export const DEFAULT_PRESET: PresetName = 'front'
