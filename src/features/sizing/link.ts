/**
 * Linking a design to an approved size chart. Pure functions.
 * A design only ever uses an APPROVED version, and stays on it until the user
 * taps Switch. Nothing here invents a value: a missing value stays missing.
 */
import { DEFAULT_POINTS, POCKET_POINT_IDS } from '@/features/garments/boys-shirt/measurements'
import type { Standard } from '@/features/logos/standards/schema'
import { cellValue } from './grading'
import type { ChartContent, VersionRow } from './schema'

/** An approved version with the name of the chart it belongs to. */
export interface ApprovedVersion extends VersionRow {
  chartName: string
}

export const versionLabel = (v: Pick<ApprovedVersion, 'chartName' | 'version'>) => `${v.chartName} · v${v.version}`

/** Where a design stands with its size chart. */
export type ChartLink =
  | { state: 'none' }
  /** linked, but the version could not be found (still loading, or deleted) */
  | { state: 'unknown' }
  | { state: 'current'; label: string }
  | { state: 'newer'; label: string; newestId: string; newestLabel: string }

export function linkStatus(linkedId: string | null, approved: ApprovedVersion[]): ChartLink {
  if (!linkedId) return { state: 'none' }
  const linked = approved.find(v => v.id === linkedId)
  if (!linked) return { state: 'unknown' }
  const newest = approved
    .filter(v => v.chart_id === linked.chart_id)
    .reduce((best, v) => (v.version > best.version ? v : best), linked)
  return newest.id === linked.id
    ? { state: 'current', label: versionLabel(linked) }
    : { state: 'newer', label: versionLabel(linked), newestId: newest.id, newestLabel: versionLabel(newest) }
}

/** One choice per chart: its newest approved version, plus the linked one if it is older. */
export function pickable(approved: ApprovedVersion[], linkedId: string | null): ApprovedVersion[] {
  const newest = new Map<string, ApprovedVersion>()
  for (const v of approved) {
    const best = newest.get(v.chart_id)
    if (!best || v.version > best.version) newest.set(v.chart_id, v)
  }
  const list = [...newest.values()]
  const linked = approved.find(v => v.id === linkedId)
  if (linked && !list.some(v => v.id === linked.id)) list.push(linked)
  return list.sort((a, b) => a.chartName.localeCompare(b.chartName) || b.version - a.version)
}

/**
 * The pocket measurements the chart does not have yet (empty = all there).
 * A point counts only when EVERY size has a value (typed, read or graded).
 */
export function pocketPointsMissing(chart: ChartContent): string[] {
  return POCKET_POINT_IDS.flatMap(id => {
    const label = chart.points.find(p => p.id === id)?.label
      ?? DEFAULT_POINTS.find(p => p.id === id)?.label ?? id
    if (!chart.points.some(p => p.id === id)) return [label]
    return chart.sizes.every(size => cellValue(chart, id, size.id) !== null) ? [] : [label]
  })
}

export interface SizeStandards {
  sizeId: string
  label: string
  standards: Standard[]
}

/** Standards beside each chart size. Sizes match by identical name only (spaces at the ends ignored). */
export function standardsBySize(chart: ChartContent, standards: Standard[]): {
  rows: SizeStandards[]
  /** standard size names that no chart size has */
  unmatched: string[]
} {
  const same = (a: string, b: string) => a.trim() === b.trim()
  const rows = chart.sizes.map(size => ({
    sizeId: size.id,
    label: size.label,
    standards: standards.filter(s => same(s.size_label, size.label)),
  }))
  const unmatched = [...new Set(standards.map(s => s.size_label.trim()))]
    .filter(label => !chart.sizes.some(size => same(size.label, label)))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  return { rows, unmatched }
}
