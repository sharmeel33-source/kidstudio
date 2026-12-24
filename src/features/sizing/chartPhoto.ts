/**
 * Reading a size chart from a photo (Phase 6e). Pure functions only.
 *
 * The AI only COPIES what is printed: size names, measurement names and the
 * numbers as written. Everything here keeps it that way:
 * - the unit printed on the chart is never guessed ("unknown" = the user chooses);
 * - nothing is filled in, converted or completed;
 * - values the checks doubt are flagged, and the screen makes the user look at
 *   them before anything reaches the chart; filled values are marked `read`
 *   and the chart stays a draft, so the normal propose/approve steps still apply.
 */
import { z } from 'zod'
import { CM_PER_INCH, parseLength, type Unit } from '@/lib/units'
import { matchPoint, type PastedRow } from './paste'
import type { ChartContent, Size } from './schema'

export const MAX_PHOTO_SIZES = 12
export const MAX_PHOTO_ROWS = 60

/** What the ai-advisor function sends back (kind "chart"). */
export const chartAnswerSchema = z.object({
  /** the unit printed on the chart; "unknown" if none is printed */
  unit: z.enum(['cm', 'inch', 'unknown']).catch('unknown'),
  /** the size names across the top, as printed */
  sizes: z.array(z.string()).max(MAX_PHOTO_SIZES),
  rows: z.array(z.object({ label: z.string(), cells: z.array(z.string()).max(MAX_PHOTO_SIZES) })).max(MAX_PHOTO_ROWS),
})
export type ChartAnswer = z.infer<typeof chartAnswerSchema>

/** One row as shown for checking: the cells stay text so the user can correct them. */
export interface ReadRow {
  label: string
  pointId: string | null
  cells: string[]
}

export interface Reading {
  unit: Unit | null
  /** the size names printed on the chart */
  sizeNames: string[]
  rows: ReadRow[]
}

const clean = (text: string) => text.replace(/\s+/g, ' ').trim()

/**
 * The AI's answer as rows to check. Rows are matched to the chart's points by name;
 * a row that matches nothing starts as "skip".
 */
export function toReading(answer: ChartAnswer, chart: ChartContent): Reading {
  const taken = new Set<string>()
  const rows = answer.rows
    .map(row => ({ label: clean(row.label), cells: row.cells.map(clean) }))
    .filter(row => row.label || row.cells.some(Boolean))
    .map(row => {
      const match = matchPoint(row.label, chart.points)
      // two rows never start on the same point: the second one waits for the user
      const pointId = match && !taken.has(match) ? match : null
      if (pointId) taken.add(pointId)
      return { ...row, pointId }
    })
  return {
    unit: answer.unit === 'unknown' ? null : answer.unit,
    sizeNames: answer.sizes.map(clean),
    rows,
  }
}

/** Which of the chart's sizes each photo column goes to: by position. */
export function columnSizes(columns: number, sizes: Size[]): (Size | null)[] {
  return Array.from({ length: columns }, (_, c) => sizes[c] ?? null)
}

/** cm for a cell: null = empty, 'invalid' = not a length. */
export function cellCm(text: string, unit: Unit): number | null | 'invalid' {
  return parseLength(text, unit)
}

export type FlagReason = 'unreadable' | 'ragged' | 'shrinks' | 'implausible' | 'no-size'

export interface CellFlag { row: number; column: number; reason: FlagReason }

export const FLAG_TEXT: Record<FlagReason, string> = {
  unreadable: 'Not a length',
  ragged: 'This row has a different number of values than the sizes',
  shrinks: 'Gets smaller than the size before it',
  implausible: 'Looks too small or too big for a garment',
  'no-size': 'No size in the chart for this column',
}

/**
 * Cells the user must look at. Checks only: nothing is changed.
 * `grows` comes from the chart's point (most measurements grow with each size).
 */
export function flagCells(reading: Reading, chart: ChartContent, unit: Unit): CellFlag[] {
  const flags: CellFlag[] = []
  const columns = Math.max(reading.sizeNames.length, ...reading.rows.map(r => r.cells.length), 0)
  reading.rows.forEach((row, r) => {
    if (!row.pointId) return
    const point = chart.points.find(p => p.id === row.pointId)
    let previous: number | null = null
    for (let c = 0; c < columns; c++) {
      const text = row.cells[c] ?? ''
      if (!text) {
        if (c < reading.sizeNames.length && row.cells.length !== reading.sizeNames.length) {
          flags.push({ row: r, column: c, reason: 'ragged' })
        }
        continue
      }
      const cm = cellCm(text, unit)
      if (cm === 'invalid') { flags.push({ row: r, column: c, reason: 'unreadable' }); continue }
      if (cm === null) continue
      if (c >= chart.sizes.length) { flags.push({ row: r, column: c, reason: 'no-size' }); continue }
      if (cm < 1 || cm > 250 || (unit === 'inch' && cm / CM_PER_INCH > 100)) {
        flags.push({ row: r, column: c, reason: 'implausible' })
      }
      if (point?.grows && previous !== null && cm < previous) flags.push({ row: r, column: c, reason: 'shrinks' })
      previous = cm
    }
  })
  return flags
}

/** Notes about the shape of the reading compared with the chart (never blocks). */
export function structureNotes(reading: Reading, chart: ChartContent): string[] {
  const notes: string[] = []
  const photoSizes = reading.sizeNames.length || Math.max(0, ...reading.rows.map(r => r.cells.length))
  if (photoSizes > chart.sizes.length) {
    notes.push(`The photo has ${photoSizes} sizes but the chart has ${chart.sizes.length}. The extra ${photoSizes - chart.sizes.length} column(s) are left out; add sizes to the chart first if you need them.`)
  } else if (photoSizes && photoSizes < chart.sizes.length) {
    notes.push(`The photo has ${photoSizes} sizes and the chart has ${chart.sizes.length}. The last ${chart.sizes.length - photoSizes} size(s) stay empty.`)
  }
  const unmatched = reading.rows.filter(r => !r.pointId).length
  if (unmatched) notes.push(`${unmatched} row(s) match no measurement in the chart. Choose one for each, or leave them skipped.`)
  const used = reading.rows.flatMap(r => (r.pointId ? [r.pointId] : []))
  if (new Set(used).size !== used.length) notes.push('Two rows are set to the same measurement. The later one would replace the earlier.')
  const missing = chart.points.filter(p => !used.includes(p.id)).length
  if (missing && reading.rows.length) notes.push(`${missing} measurement(s) in the chart are not in the photo and stay empty.`)
  return notes
}

/** The confirmed rows, ready for `applyRows(..., { source: 'read' })`. */
export function toPastedRows(reading: Reading, chart: ChartContent, unit: Unit): PastedRow[] {
  return reading.rows.flatMap(row => {
    if (!row.pointId) return []
    const values: PastedRow['values'] = {}
    row.cells.forEach((text, c) => {
      const size = chart.sizes[c]
      if (size) values[size.id] = cellCm(text, unit)
    })
    return [{ label: row.label, pointId: row.pointId, values }]
  })
}
