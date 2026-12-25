/**
 * The rules engine: precise, repeatable checks on a design. Pure functions only.
 *
 * Thresholds here are rules of thumb, not the factory's limits. Sizes and
 * positions are only ever compared with the business's own standards.
 */
import { AREA_LABELS, POSITION_LABELS, type Area, type Position } from '@/features/garments/boys-shirt/placement'
import type { Fit, Offsets, References } from '@/features/designs/placement/measure'
import type { Method } from '@/features/designs/placement/schema'
import { METHOD_LABELS } from '@/features/designs/placement/schema'
import { MIN_STITCH_MM } from '@/features/logos/effects/analyse'
import type { Standard } from '@/features/logos/standards/schema'
import { MODEL_BUTTON_HEX, type Trims } from '@/features/garments/boys-shirt/trims'
import type { Fabric } from '@/types/database'
import type { ChartLink } from '@/features/sizing/link'
import { difference, fromHex, type ColourShare } from './colour'

export type Level = 'ok' | 'warn' | 'fail'

export interface Check {
  id: string
  level: Level
  title: string
  detail?: string
  /** a change the user can choose to make */
  fix?: { label: string; width_mm: number }
  /** a button that goes to the place where the user can fix it */
  action?: 'choose-chart' | 'switch-chart'
}

/** Colours closer than this are hard to tell apart on cloth. */
const TOO_CLOSE = 25

/** Share of the logo (0–1) that sits on a colour too close to its own. */
export function hiddenShare(logo: ColourShare[], background: ColourShare[]): number {
  return logo.reduce((total, l) => total + l.share * background
    .filter(b => difference(l.rgb, b.rgb) < TOO_CLOSE)
    .reduce((sum, b) => sum + b.share, 0), 0)
}

export function contrastCheck(logo: ColourShare[], background: ColourShare[], on: 'fabric' | 'patch'): Check {
  const hidden = hiddenShare(logo, background)
  const where = on === 'patch' ? 'patch background' : 'fabric'
  if (hidden > 0.5) {
    return {
      id: 'contrast', level: 'fail', title: `Logo is hard to see on the ${where}`,
      detail: `Much of the logo is close to the ${where} colour. Change the logo colours, the ${on === 'patch' ? 'patch background' : 'fabric'}, or use a woven patch with a contrasting background.`,
    }
  }
  if (hidden > 0.2) {
    return {
      id: 'contrast', level: 'warn', title: `Parts of the logo blend into the ${where}`,
      detail: 'Look at the close-up view before you decide.',
    }
  }
  return { id: 'contrast', level: 'ok', title: `Logo stands out from the ${where}` }
}

/** Several strongly different colours, each covering a good part of the cloth. */
export function isBusy(fabric: ColourShare[]): boolean {
  const big = fabric.filter(c => c.share >= 0.15)
  return big.length >= 3 && big.some(a => big.some(b => difference(a.rgb, b.rgb) > 40))
}

export function fitChecks(fit: Fit, area: Area, what: 'logo' | 'patch'): Check[] {
  const checks: Check[] = []
  if (fit.offPanel) {
    checks.push({
      id: 'off-panel', level: 'fail',
      title: `Part of the ${what} runs off the ${AREA_LABELS[area].toLowerCase()} fabric`,
      detail: 'Move it or make it smaller.',
    })
  }
  if (fit.crossesPlacket) {
    checks.push({
      id: 'placket', level: 'warn', title: `The ${what} crosses the button placket`,
      detail: 'Check with your factory that it can be produced.',
    })
  }
  if (fit.crossesYokeSeam) {
    checks.push({ id: 'yoke', level: 'warn', title: `The ${what} crosses the back yoke seam` })
  }
  const crossing = {
    edge: `The ${what} crosses a pocket edge`,
    flap: `The ${what} overlaps the pocket flap`,
    hem: `The ${what} crosses the folded top of the pocket`,
  }
  if (fit.pocket && fit.pocket !== 'on') {
    checks.push({ id: 'pocket', level: 'warn', title: crossing[fit.pocket], detail: 'Move it or make it smaller.' })
  }
  if (!checks.length) checks.push({ id: 'seams', level: 'ok', title: 'Clear of seams, placket and edges' })
  if (fit.pocket === 'on') {
    checks.push({
      id: 'pocket', level: 'ok', title: `The ${what} sits on the pocket`,
      detail: 'Ask your factory how they decorate a pocket.',
    })
  }
  return checks
}

export function methodChecks(input: {
  method: Method | null
  /** the logo has shading or gradients */
  shaded: boolean
  fineDetail: boolean
  busyFabric: boolean
}): Check[] {
  const { method, shaded, fineDetail, busyFabric } = input
  if (!method) return [{ id: 'method', level: 'fail', title: 'No production method chosen' }]

  const checks: Check[] = []
  if (method === 'embroidery' && fineDetail) {
    checks.push({
      id: 'fine-detail', level: 'warn', title: 'Details may be too fine to embroider',
      detail: `Some lines or gaps are under ${MIN_STITCH_MM} mm at this size. Make the logo bigger or ask your factory.`,
    })
  }
  if (shaded && method !== 'heat_transfer') {
    checks.push({
      id: 'shading', level: 'warn', title: 'The logo has shading or gradients',
      detail: `${METHOD_LABELS[method]} uses solid colours, so soft shades will change. Heat transfer keeps them.`,
    })
  }
  if (busyFabric && method !== 'woven_patch') {
    checks.push({
      id: 'busy', level: 'warn', title: 'Busy fabric pattern',
      detail: 'A woven patch would give the logo a calm background.',
    })
  }
  if (!checks.length) checks.push({ id: 'method', level: 'ok', title: `${METHOD_LABELS[method]} suits this logo` })
  return checks
}

/** How close a preview value must be to count as matching a standard (cm). */
const SIZE_TOLERANCE_CM = 0.2
const PLACE_TOLERANCE_CM = 0.5

export function standardCheck(input: {
  position: Position
  /** the size being checked, or null when no standards exist at all */
  size: string | null
  standards: Standard[]
  method: Method | null
  width_mm: number
  offsetsFrom: (references: References) => Offsets
}): Check {
  const { position, size, standards, method, width_mm, offsetsFrom } = input
  const id = 'standard'
  if (position === 'custom') {
    return {
      id, level: 'warn', title: 'Custom position: no standard applies',
      detail: 'Choose a named position to compare it with your standards.',
    }
  }
  const place = POSITION_LABELS[position].toLowerCase()
  const standard = standards.find(s => s.position === position && s.size_label === size)
  if (!standard) {
    return {
      id, level: 'fail',
      title: size ? `No standard set for ${place}, size ${size}` : `No standard set for ${place}`,
      detail: 'Add your factory’s real values on the Standards page.',
    }
  }

  const differences: string[] = []
  const width = width_mm / 10
  const wrongWidth = standard.logo_width_cm !== null
    && Math.abs(width - standard.logo_width_cm) > SIZE_TOLERANCE_CM
  if (wrongWidth) differences.push(`width ${width.toFixed(1)} cm, standard ${standard.logo_width_cm} cm`)
  if (standard.method && method && standard.method !== method) {
    differences.push(`method ${METHOD_LABELS[method]}, standard ${METHOD_LABELS[standard.method]}`)
  }
  const offsets = offsetsFrom({ down: standard.down_from, across: standard.across_from })
  if (standard.down_cm !== null && Math.abs(offsets.downCm - standard.down_cm) > PLACE_TOLERANCE_CM) {
    differences.push(`distance down ${offsets.downCm.toFixed(1)} cm, standard ${standard.down_cm} cm`)
  }
  if (
    standard.across_cm !== null && offsets.acrossCm !== null
    && Math.abs(offsets.acrossCm - standard.across_cm) > PLACE_TOLERANCE_CM
  ) {
    differences.push(`distance across ${offsets.acrossCm.toFixed(1)} cm, standard ${standard.across_cm} cm`)
  }

  const missing = [
    standard.logo_width_cm === null && 'logo width',
    standard.down_cm === null && 'distance down',
    standard.across_cm === null && 'distance across',
  ].filter(Boolean)

  const fix = wrongWidth
    ? { label: `Use standard width (${standard.logo_width_cm} cm)`, width_mm: standard.logo_width_cm! * 10 }
    : undefined
  const notApproved = standard.status !== 'approved' ? `The standard is still ${standard.status}.` : ''

  if (differences.length) {
    return {
      id, level: 'warn', title: `Differs from your size ${size} standard`,
      detail: [`${differences.join('; ')}.`, notApproved].filter(Boolean).join(' '), fix,
    }
  }
  if (notApproved || missing.length) {
    return {
      id, level: 'fail', title: `Size ${size} standard is not final`,
      detail: [notApproved, missing.length ? `Missing: ${missing.join(', ')}.` : ''].filter(Boolean).join(' '),
    }
  }
  return { id, level: 'ok', title: `Matches your approved size ${size} standard` }
}

const DETAILS = [
  ['composition', 'composition'],
  ['gsm', 'GSM'],
  ['fabric_width', 'fabric width'],
  ['supplier', 'supplier'],
] as const

export function fabricChecks(fabric: Fabric | null): Check[] {
  if (!fabric) return [{ id: 'fabric', level: 'fail', title: 'No fabric chosen' }]

  const scaled = fabric.is_plain || (fabric.crop_width_cm !== null && fabric.crop_height_cm !== null)
  const missing = DETAILS.filter(([key]) => !fabric[key]).map(([, label]) => label)
  return [
    scaled
      ? { id: 'scale', level: 'ok', title: fabric.is_plain ? 'Plain fabric: no pattern size needed' : 'Fabric pattern has its real size' }
      : {
        id: 'scale', level: 'fail', title: 'Fabric real size is missing',
        detail: 'The preview scale is an example only. Edit the fabric and add its size.',
      },
    missing.length
      ? { id: 'details', level: 'warn', title: 'Fabric details are missing', detail: `Not filled in: ${missing.join(', ')}.` }
      : { id: 'details', level: 'ok', title: 'Fabric details are filled in' },
  ]
}

/**
 * Buttons and pockets. Pocket sizes are preview settings and button counts are
 * never taken from the 3D model, so both stay open until the business enters them.
 *
 * @param fabricColours the fabric's main colours, or null while unknown
 */
export function trimChecks(
  trims: Trims,
  fabric: Fabric | null,
  fabricColours: ColourShare[] | null,
  chart: PocketChart = { linked: false },
): Check[] {
  const checks: Check[] = []
  const flapButtons = trims.pockets > 0 && trims.pocketStyle === 'flap' && trims.flapButton

  if (!trims.buttonColour) {
    checks.push({
      id: 'button-colour', level: 'warn', title: 'Button colour not chosen',
      detail: `The shirt still shows the 3D model’s preview colour${flapButtons ? ', on the flap buttons too' : ''}. Choose a colour in the Shirt tab’s Buttons section.`,
    })
  }

  const button = fromHex(trims.buttonColour ?? MODEL_BUTTON_HEX)
  if (!fabricColours) {
    checks.push({ id: 'button-contrast', level: 'warn', title: 'Button contrast could not be checked yet' })
  } else {
    const preview = trims.buttonColour ? '' : 'Checked against the preview colour. '
    checks.push(hiddenShare([{ rgb: button, share: 1 }], fabricColours) > 0.5
      ? {
        id: 'button-contrast', level: 'warn', title: 'Buttons blend into the fabric',
        detail: `${preview}Fine if you want tone-on-tone buttons. Otherwise choose a colour that stands out.`,
      }
      : {
        id: 'button-contrast', level: 'ok', title: 'Buttons stand out from the fabric',
        ...(preview && { detail: preview.trim() }),
      })
  }

  // the automatic thread is always picked to show against the button
  if (trims.buttonThread && difference(fromHex(trims.buttonThread), button) < TOO_CLOSE) {
    checks.push({
      id: 'button-thread', level: 'warn', title: 'Button stitches are hard to see',
      detail: 'The thread is very close to the button colour. Fine if you want them hidden.',
    })
  }

  if (trims.buttonCount === null) {
    checks.push({
      id: 'button-count', level: 'warn', title: 'Button count to be confirmed',
      detail: 'Agree the number of buttons with your factory and type it in the Buttons section. The app never counts them from the 3D model.',
    })
  }

  if (trims.pockets) {
    if (fabric && !fabric.is_plain) {
      checks.push({
        id: 'pocket-pattern', level: 'warn', title: 'Pocket on a patterned fabric',
        detail: 'Agree with your factory whether the pocket matches the front’s pattern. Matching uses more fabric. The preview shows it matched.',
      })
    }
    checks.push(pocketSizeCheck(chart))
  }
  return checks
}

/** What the linked size chart says about the pocket measurements. */
export type PocketChart =
  | { linked: false }
  /** missing = labels of the pocket points without a value in every size */
  | { linked: true; label: string; missing: string[] }

function pocketSizeCheck(chart: PocketChart): Check {
  if (!chart.linked) {
    return {
      id: 'pocket-size', level: 'fail', title: 'Pocket size and position not set',
      detail: 'The studio’s pocket sizes are preview only — not a factory spec. This clears when you link an approved size chart that holds the pocket measurements.',
      action: 'choose-chart',
    }
  }
  if (chart.missing.length) {
    return {
      id: 'pocket-size', level: 'fail', title: 'Pocket measurements missing in the size chart',
      detail: `${chart.label} has no value in every size for: ${chart.missing.join(', ')}. Add them in a new version of the chart and approve it.`,
    }
  }
  return {
    id: 'pocket-size', level: 'ok', title: 'Pocket measurements are in the size chart',
    detail: `From ${chart.label}. The studio’s pocket sliders stay preview only.`,
  }
}

/** The size chart line of "Ready for factory?". */
export function sizeChartCheck(link: ChartLink | null): Check {
  if (!link) return { id: 'size-chart', level: 'warn', title: 'Checking your size charts…' }
  if (link.state === 'none' || link.state === 'unknown') {
    return {
      id: 'size-chart', level: 'fail', title: 'No size chart linked',
      detail: link.state === 'unknown'
        ? 'The linked size chart could not be found. Choose an approved one.'
        : 'Link one of your approved size charts so the factory gets real measurements.',
      action: 'choose-chart',
    }
  }
  if (link.state === 'newer') {
    return {
      id: 'size-chart', level: 'warn', title: `A newer approved size chart exists: ${link.newestLabel}`,
      detail: `This design still uses ${link.label}. It changes only when you tap Switch.`,
      action: 'switch-chart',
    }
  }
  return { id: 'size-chart', level: 'ok', title: `Size chart linked: ${link.label} (approved)` }
}

export function verdict(checks: Check[]): { level: Level; title: string } {
  const count = (level: Level) => checks.filter(c => c.level === level).length
  const fails = count('fail')
  const warns = count('warn')
  if (fails) return { level: 'fail', title: `Not ready yet: ${fails} to fix${warns ? `, ${warns} to check` : ''}` }
  if (warns) return { level: 'warn', title: `Nearly ready: ${warns} to check` }
  return { level: 'ok', title: 'Ready for factory' }
}
