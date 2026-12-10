/**
 * Size chart statuses and versions. Pure functions.
 * draft (editable) → proposed (locked, waiting) → approved (final, never changes).
 * A proposed chart can go back to draft. Editing an approved chart makes a new draft.
 */
import { formatLength, type Unit } from '@/lib/units'
import { rowValues } from './grading'
import type { ChartContent, ChartStatus } from './schema'
import { canApprove } from './validate'

export const STATUS_LABELS: Record<ChartStatus, string> = {
  draft: 'Draft',
  proposed: 'Proposed',
  approved: 'Approved',
}

/** The moves allowed from each status. */
export function nextStatuses(status: ChartStatus, chart: ChartContent): ChartStatus[] {
  if (status === 'draft') return ['proposed']
  if (status === 'proposed') return canApprove(chart) ? ['draft', 'approved'] : ['draft']
  return []
}

export const isEditable = (status: ChartStatus) => status === 'draft'

/** A new draft copied from any version; its warnings must be ticked again. */
export const draftFrom = ({ sizes, points, measurements, grading }: ChartContent): ChartContent =>
  structuredClone({ sizes, points, measurements, grading, acknowledged: [] })

export interface Difference {
  what: 'size' | 'point' | 'value'
  message: string
}

/** What changed from one version to another, in words. */
export function compareCharts(before: ChartContent, after: ChartContent, unit: Unit = 'cm'): Difference[] {
  const differences: Difference[] = []
  const show = (cm: number | undefined) => (cm === undefined ? 'empty' : `${formatLength(cm, unit)} ${unit === 'cm' ? 'cm' : 'in'}`)

  for (const size of after.sizes) {
    const old = before.sizes.find(s => s.id === size.id)
    if (!old) differences.push({ what: 'size', message: `Size added: ${size.label}` })
    else if (old.label !== size.label) differences.push({ what: 'size', message: `Size renamed: ${old.label} → ${size.label}` })
  }
  for (const size of before.sizes) {
    if (!after.sizes.some(s => s.id === size.id)) differences.push({ what: 'size', message: `Size removed: ${size.label}` })
  }
  for (const point of after.points) {
    const old = before.points.find(p => p.id === point.id)
    if (!old) differences.push({ what: 'point', message: `Measurement added: ${point.label}` })
    else if (old.label !== point.label) differences.push({ what: 'point', message: `Measurement renamed: ${old.label} → ${point.label}` })
    else if (old.how !== point.how) differences.push({ what: 'point', message: `${point.label}: how it is measured changed` })
  }
  for (const point of before.points) {
    if (!after.points.some(p => p.id === point.id)) differences.push({ what: 'point', message: `Measurement removed: ${point.label}` })
  }

  for (const point of after.points) {
    if (!before.points.some(p => p.id === point.id)) continue
    const was = rowValues(before, point.id)
    const now = rowValues(after, point.id)
    after.sizes.forEach((size, i) => {
      const j = before.sizes.findIndex(s => s.id === size.id)
      if (j < 0) return
      const a = was[j]?.cm
      const b = now[i]?.cm
      if (a !== b && (a === undefined || b === undefined || Math.abs(a - b) > 0.001)) {
        differences.push({ what: 'value', message: `${point.label}, ${size.label}: ${show(a)} → ${show(b)}` })
      }
    })
  }
  return differences
}
