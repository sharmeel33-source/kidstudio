/**
 * Boys' shirt garment template.
 *
 * Part names match the nodes in public/models/boys-shirt.glb
 * (built by model-source/build_shirt.py). Left / right are the wearer's.
 *
 * The model is NOT yet scaled to a kids' size, and sleeve lengths are visual
 * proportions only — neither may be used as measurements.
 */
export const MODEL_URL = '/models/boys-shirt.glb'

/** The model's UVs are the sewing pattern: 1 UV unit = this many centimetres. */
export const UV_UNIT_CM = 0.1

const BODY_PARTS = [
  'body_front_left',
  'body_front_right',
  'body_back',
  'body_yoke',
  'buttons_front',
]

export const SLEEVE_OPTIONS = {
  full: {
    label: 'Long',
    parts: [
      'sleeve_full_left',
      'sleeve_full_right',
      'cuff_left',
      'cuff_right',
      'buttons_cuff_left',
      'buttons_cuff_right',
    ],
  },
  threequarter: {
    label: '¾',
    parts: ['sleeve_threequarter_left', 'sleeve_threequarter_right'],
  },
  half: {
    label: 'Half',
    parts: ['sleeve_half_left', 'sleeve_half_right'],
  },
} as const

/** `collar_mandarin` is the collar stand, so the regular collar needs it too. */
export const COLLAR_OPTIONS = {
  regular: {
    label: 'Regular',
    parts: ['collar_mandarin', 'collar_regular', 'buttons_collar_stand', 'buttons_collar_points'],
  },
  mandarin: {
    label: 'Mandarin',
    parts: ['collar_mandarin', 'buttons_collar_stand'],
  },
} as const

export type SleeveOption = keyof typeof SLEEVE_OPTIONS
export type CollarOption = keyof typeof COLLAR_OPTIONS

export interface ShirtSelection {
  sleeve: SleeveOption
  collar: CollarOption
}

export const DEFAULT_SELECTION: ShirtSelection = { sleeve: 'full', collar: 'regular' }

export function visibleParts({ sleeve, collar }: ShirtSelection): string[] {
  return [...BODY_PARTS, ...SLEEVE_OPTIONS[sleeve].parts, ...COLLAR_OPTIONS[collar].parts]
}
