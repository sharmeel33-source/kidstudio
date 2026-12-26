/**
 * The tech pack's content, as plain data. Pure functions: no PDF, no network.
 *
 * Rules: nothing here invents a value. A measurement comes
 * only from an APPROVED size chart version linked to the design (typed, read from
 * a photo and confirmed, or graded from a base size with its trace). Logo sizes
 * and positions come only from APPROVED placement standards. The studio's preview
 * distances and the 3D model's proportions are never used. Anything missing is
 * `null`, which the PDF prints as TO BE CONFIRMED.
 */
import { COLLAR_OPTIONS, SLEEVE_OPTIONS } from '@/features/garments/boys-shirt/config'
import { DEFAULT_POINTS, POCKET_POINT_IDS, SLEEVE_POINT_IDS } from '@/features/garments/boys-shirt/measurements'
import { POSITION_LABELS } from '@/features/garments/boys-shirt/placement'
import {
  FINISH_LABELS, POCKET_COUNT_LABELS, POCKET_STYLE_LABELS, trimList, type Trims,
} from '@/features/garments/boys-shirt/trims'
import { METHOD_LABELS, type DesignRow, type Placement, trimsOf } from '@/features/designs/placement/schema'
import { cellValue, describeTrace } from '@/features/sizing/grading'
import type { VersionRow } from '@/features/sizing/schema'
import type { Standard } from '@/features/logos/standards/schema'
import type { Fabric } from '@/types/database'
import { assignRefs, type DrawingInput } from './drawing'
import { formatLength as formatLengthRaw, pdfSafe, type Unit } from '@/lib/units'

const formatLength = (cm: number, unit: Unit) => pdfSafe(formatLengthRaw(cm, unit))

export const TBC = 'TO BE CONFIRMED'

/** null = to be confirmed */
export type Maybe<T = string> = T | null

export interface Row { label: string; value: Maybe }

export interface MeasurementCell {
  text: string
  /** where the number comes from, for the footnote */
  source: 'typed' | 'read' | 'calculated'
  /** calculated cells: base size and steps */
  trace?: string
}

export interface MeasurementRow {
  pointId: string
  /** the letter on the drawing, if this measurement is shown there */
  ref: string | null
  label: string
  how: Maybe
  /** one cell per size; null = missing, printed as TO BE CONFIRMED */
  cells: (MeasurementCell | null)[]
}

export type MeasurementsSection =
  | { state: 'none'; reason: string }
  | { state: 'approved'; chartLabel: string; approvedOn: Maybe; unit: Unit; sizes: string[]; rows: MeasurementRow[]; missing: number }

export interface LogoSize { size: string; width: Maybe; height: Maybe; down: Maybe; across: Maybe }

export interface LogoSpec {
  /** L1, L2... the same tag as on the drawing */
  tag: string
  logoId: string
  logoName: string
  position: string
  method: Maybe
  colourCount: Maybe<number>
  patch: Maybe
  /** one per chart size; empty when no size chart is linked */
  sizes: LogoSize[]
  /** why sizes are missing, if they are */
  note: Maybe
  referenceText: Maybe
}

export interface BomLine { item: string; detail: string; quantity: Maybe }

export interface Colourway {
  name: string
  fabricId: string | null
  fabric: string
  swatches: { label: string; hex: Maybe }[]
}

export interface TechPackData {
  title: string
  brand: Maybe
  generatedOn: string
  designName: string
  garment: string
  /** the unit all lengths are printed in */
  unit: string
  spec: Row[]
  fabric: { name: string; plain: boolean; rows: Row[] }
  measurements: MeasurementsSection
  logos: LogoSpec[]
  bom: BomLine[]
  colourways: Colourway[]
  drawing: DrawingInput
  notes: string[]
  /** everything still to be confirmed, in plain words */
  open: string[]
}

export interface BuildInput {
  design: DesignRow
  fabric: Fabric | null
  brand: Maybe
  /** the APPROVED version the design is linked to, if it was found */
  chart: (VersionRow & { chartName: string }) | null
  standards: Standard[]
  logoNames: Record<string, string>
  unit: Unit
  now: Date
  /** more colourways of the same design: another fabric and/or button colours (chosen when the pack is made) */
  extraColourways?: ExtraColourway[]
}

export interface ExtraColourway {
  fabric: Fabric | null
  /** null = the same as the design */
  buttonColour: string | null
  buttonThread: string | null
}

const present = (text: string | null | undefined): Maybe => (text && text.trim() ? text.trim() : null)

/** The approved standard for one placement and chart size, if there is one. */
export function standardFor(placement: Pick<Placement, 'position' | 'method'>, size: string, standards: Standard[]): Standard | null {
  return standards.find(s =>
    s.status === 'approved'
    && s.size_label.trim() === size.trim()
    && s.position === placement.position
    && (s.method === null || s.method === placement.method)) ?? null
}

function measurementsSection(input: BuildInput, open: string[]): MeasurementsSection {
  const { design, chart, unit } = input
  if (!design.size_chart_version_id) {
    open.push('No approved size chart is linked to this design, so every measurement is to be confirmed.')
    return { state: 'none', reason: 'No approved size chart is linked to this design.' }
  }
  if (!chart || chart.status !== 'approved' || chart.id !== design.size_chart_version_id) {
    open.push('The linked size chart version could not be found as approved, so every measurement is to be confirmed.')
    return { state: 'none', reason: 'The linked size chart version was not found as approved.' }
  }

  const sleevePoint = SLEEVE_POINT_IDS[design.sleeve]
  const otherSleeves = Object.values(SLEEVE_POINT_IDS).filter(id => id !== sleevePoint)
  const wantsPocket = design.pocket_count > 0
  const points = chart.points.filter(point =>
    !otherSleeves.includes(point.id) && (wantsPocket || !POCKET_POINT_IDS.includes(point.id)))

  let missing = 0
  const rows: MeasurementRow[] = points.map(point => ({
    pointId: point.id,
    ref: null,
    label: point.label,
    how: present(point.how),
    cells: chart.sizes.map(size => {
      const value = cellValue(chart, point.id, size.id)
      if (!value) { missing++; return null }
      return {
        text: formatLength(value.cm, unit),
        source: value.kind,
        ...(value.kind === 'calculated' && {
          trace: pdfSafe(describeTrace(value.trace, chart.sizes, size.id, cm => formatLength(cm, unit))),
        }),
      } satisfies MeasurementCell
    }),
  }))

  // the sleeve and pocket points the design needs but the chart does not have at all
  const needed = [sleevePoint, ...(wantsPocket ? POCKET_POINT_IDS : [])]
  for (const id of needed) {
    if (points.some(p => p.id === id)) continue
    const label = DEFAULT_POINTS.find(p => p.id === id)?.label ?? id
    rows.push({ pointId: id, ref: null, label, how: null, cells: chart.sizes.map(() => null) })
    missing += chart.sizes.length
  }
  const refs = assignRefs(rows.map(r => r.pointId), design.sleeve, design.pocket_count)
  rows.forEach(row => { row.ref = refs[row.pointId] ?? null })
  // lettered rows first, in letter order; the others keep their chart order after them
  rows.sort((a, b) => (a.ref === null ? 1 : 0) - (b.ref === null ? 1 : 0) || (a.ref ?? '').localeCompare(b.ref ?? ''))
  if (missing) open.push(`${missing} measurement value(s) are missing from the size chart.`)
  if (rows.some(r => !r.how)) open.push('Some measurements have no “how to measure” note.')
  return {
    state: 'approved',
    chartLabel: `${chart.chartName} · version ${chart.version}`,
    approvedOn: chart.approved_at ? chart.approved_at.slice(0, 10) : null,
    unit,
    sizes: chart.sizes.map(s => s.label),
    rows,
    missing,
  }
}

function logoSpecs(input: BuildInput, open: string[]): LogoSpec[] {
  const { design, chart, standards, logoNames, unit } = input
  const sizes = chart?.status === 'approved' ? chart.sizes.map(s => s.label) : []
  return design.placements.map((placement, index) => {
    const logoName = logoNames[placement.logo_id] ?? 'Logo (not found)'
    const position = POSITION_LABELS[placement.position]
    const rows: LogoSize[] = sizes.map(size => {
      const s = standardFor(placement, size, standards)
      const length = (cm: number | null) => (cm === null ? null : formatLength(cm, unit))
      return {
        size,
        width: length(s?.logo_width_cm ?? null),
        height: length(s?.logo_height_cm ?? null),
        down: length(s?.down_cm ?? null),
        across: length(s?.across_cm ?? null),
      }
    })
    const missingSizes = rows.filter(r => !r.width || !r.down || !r.across).length
    let note: Maybe = null
    if (!sizes.length) note = 'Logo sizes and positions per size need an approved size chart and approved placement standards.'
    else if (missingSizes) note = `${missingSizes} of ${sizes.length} sizes have no approved placement standard (or it has missing values).`
    if (note) open.push(`Logo “${logoName}” (${position}): ${note}`)
    if (!placement.method) open.push(`Logo “${logoName}” (${position}): production method not chosen.`)
    const reference = standards.find(s => s.status === 'approved' && s.position === placement.position)
    return {
      tag: `L${index + 1}`,
      logoId: placement.logo_id,
      logoName,
      position,
      method: placement.method ? METHOD_LABELS[placement.method] : null,
      colourCount: placement.method && placement.method !== 'heat_transfer' ? placement.colour_count : null,
      patch: placement.method === 'woven_patch'
        ? `${placement.patch.shape.replace('_', ' ')} patch, ${placement.patch.margin_mm} mm space around the logo (preview value, to be confirmed)`
        : null,
      sizes: rows,
      note,
      referenceText: reference
        ? `Down from ${reference.down_from.replace(/_/g, ' ')}; across from ${reference.across_from.replace(/_/g, ' ')}.`
        : null,
    }
  })
}

function fabricSection(fabric: Fabric | null, open: string[]) {
  if (!fabric) {
    open.push('No fabric is chosen for this design.')
    return { name: 'No fabric chosen', plain: false, rows: [{ label: 'Fabric', value: null }] }
  }
  const rows: Row[] = [
    { label: 'Sort / reference no.', value: present(fabric.sort_ref_no) },
    { label: 'Composition', value: present(fabric.composition) },
    { label: 'Weight (GSM)', value: present(fabric.gsm) },
    { label: 'Fabric width', value: present(fabric.fabric_width) },
    { label: 'Yarn count', value: present(fabric.yarn_count) },
    { label: 'Supplier', value: present(fabric.supplier) },
  ]
  if (!fabric.is_plain) {
    rows.push(
      { label: 'Pattern', value: present(fabric.pattern_description) },
      {
        label: 'Pattern repeat',
        value: fabric.repeat_width_cm && fabric.repeat_height_cm
          ? `${fabric.repeat_width_cm} × ${fabric.repeat_height_cm} cm (from the fabric scale)`
          : null,
      },
    )
  }
  const lacking = rows.filter(r => !r.value).map(r => r.label)
  if (lacking.length) open.push(`Fabric details missing: ${lacking.join(', ')}.`)
  return { name: fabric.name, plain: fabric.is_plain, rows }
}

export function bomLines(trims: Trims, fabric: Fabric | null): BomLine[] {
  return [
    { item: 'Main fabric', detail: fabric ? fabric.name : 'not chosen', quantity: null },
    { item: 'Sewing thread (body)', detail: 'colour and type to be confirmed with the factory', quantity: null },
    ...trimList(trims).map(t => ({ item: t.item, detail: t.detail, quantity: t.quantity === null ? null : String(t.quantity) })),
    { item: 'Brand label and care label', detail: 'to be confirmed with the factory', quantity: null },
  ].map(line => ({ ...line, quantity: line.quantity === null ? null : String(line.quantity) }))
}

export function buildTechPack(input: BuildInput): TechPackData {
  const { design, fabric, brand, now } = input
  const trims = trimsOf(design)
  const open: string[] = []

  const spec: Row[] = [
    { label: 'Garment', value: "Boys' shirt" },
    { label: 'Sleeve', value: SLEEVE_OPTIONS[design.sleeve].label === '¾' ? 'Three-quarter' : SLEEVE_OPTIONS[design.sleeve].label },
    { label: 'Collar', value: COLLAR_OPTIONS[design.collar].label },
    { label: 'Pockets', value: POCKET_COUNT_LABELS[trims.pockets] },
    ...(trims.pockets ? [{ label: 'Pocket style', value: POCKET_STYLE_LABELS[trims.pocketStyle] + (trims.pocketStyle === 'flap' ? (trims.flapButton ? ', with button' : ', no button') : '') }] : []),
    { label: 'Buttons', value: `${FINISH_LABELS[trims.buttonFinish]}${trims.buttonColour ? '' : ', colour to be confirmed'}` },
    { label: 'Number of buttons', value: null },
    { label: 'Logos', value: design.placements.length ? `${design.placements.length}` : 'None' },
  ]
  open.push('Number of buttons.')
  if (!trims.buttonColour) open.push('Button colour was not chosen.')

  const measurements = measurementsSection(input, open)
  const logos = logoSpecs(input, open)
  const fabricData = fabricSection(fabric, open)
  const bom = bomLines(trims, fabric)
  open.push('Fabric consumption, body thread and label details in the bill of materials.')

  const colourway: Colourway = {
    name: 'Colourway 1 (this design)',
    fabricId: fabric?.id ?? null,
    fabric: fabric?.name ?? 'No fabric chosen',
    swatches: [
      { label: 'Buttons', hex: trims.buttonColour },
      { label: 'Button thread', hex: trims.buttonThread },
      ...(trims.pockets ? [{ label: 'Pocket topstitching', hex: trims.topstitch }] : []),
    ],
  }

  const colourways = [colourway, ...(input.extraColourways ?? []).map((extra, i): Colourway => {
    const name = `Colourway ${i + 2}`
    if (!extra.fabric) open.push(`${name}: no fabric chosen.`)
    else if (!extra.fabric.composition || !extra.fabric.gsm) open.push(`${name}: fabric composition or weight is missing.`)
    const button = extra.buttonColour ?? trims.buttonColour
    const thread = extra.buttonThread ?? trims.buttonThread
    return {
      name,
      fabricId: extra.fabric?.id ?? null,
      fabric: extra.fabric?.name ?? 'No fabric chosen',
      swatches: [
        { label: 'Buttons', hex: button },
        { label: 'Button thread', hex: thread },
        ...(trims.pockets ? [{ label: 'Pocket topstitching', hex: trims.topstitch }] : []),
      ],
    }
  })]

  const refs = measurements.state === 'approved'
    ? Object.fromEntries(measurements.rows.flatMap(r => (r.ref ? [[r.pointId, r.ref] as const] : [])))
    : {}
  return {
    title: 'Tech pack',
    brand,
    generatedOn: now.toISOString().slice(0, 10),
    designName: design.name,
    unit: input.unit === 'cm' ? 'cm' : 'inches',
    garment: "Boys' shirt",
    spec,
    fabric: fabricData,
    measurements,
    logos,
    bom,
    colourways,
    drawing: { sleeve: design.sleeve, collar: design.collar, pockets: trims.pockets, pocketStyle: trims.pocketStyle, refs, logos: design.placements.map((p, i) => ({ tag: `L${i + 1}`, position: p.position })) },
    notes: [
      'All measurements and logo sizes come from the approved size chart and approved placement standards named in this document. Anything marked TO BE CONFIRMED has not been approved yet and must not be produced from.',
      'The picture is a computer preview. Its proportions and the screen colours are not measurements or thread, ink or button colour codes.',
      'Calculated measurements are worked out from a base size plus the grading steps shown beside them.',
      'Pocket size and position are taken from the size chart only, never from the preview.',
    ],
    open: [...new Set(open)],
  }
}

/** How many things are still to be confirmed (for the readiness line on screen). */
export const openCount = (data: TechPackData) => data.open.length
