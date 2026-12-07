import type { Vector3Tuple } from 'three'

export type PresetName = 'front' | 'back' | 'side' | 'auto'

export interface CameraPreset {
  position: Vector3Tuple
  target: Vector3Tuple
}

// All presets look at the shirt's visual centre (slightly above origin).
// The shirt placeholder is ~1.4 units tall so y=0.5 is roughly mid-chest.
export const CAMERA_PRESETS: Record<Exclude<PresetName, 'auto'>, CameraPreset> = {
  front: { position: [0,  0.5,  3.2], target: [0, 0.5, 0] },
  back:  { position: [0,  0.5, -3.2], target: [0, 0.5, 0] },
  side:  { position: [3.2, 0.5, 0],   target: [0, 0.5, 0] },
}

export const DEFAULT_PRESET: PresetName = 'front'
