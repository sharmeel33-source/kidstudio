/**
 * Size chart checks. Pure functions. The thresholds are rules of thumb, not
 * the factory's. Missing values block approval; every other warning must be
 * ticked as seen before approving. Nothing is ever filled in or corrected.
 */
import { CM_PER_INCH, formatLength, type Unit } from '@/lib/units'
import { SLEEVE_ORDER } from '@/features/garments/boys-shirt/measurements'
import { rowValues } from './grading'
import type { ChartContent } from './schema'

export type IssueKind =
  | 'missing' | 'size-name' | 'point-name' | 'not-growing' | 'odd-jump' | 'unit-mixup'
  | 'sleeve-order' | 'grading-differs' | 'grading-base' | 'no-how'

export interface Issue {
  /** stable, so a tick "seen" stays with the same warning */
  id: string
  kind: IssueKind
  /** true = must be fixed before approving; false = may be ticked as seen */
  blocks: boolean
  pointId?: string
  sizeId?: string
  message: string
}

/** A step this far from the point's usual step looks odd (0.5 = 50 %). */
export const ODD_JUMP = 0.5
/** A typed value this close to 2.54× (or ÷) its neighbours looks like the wrong unit. */
const UNIT_MIXUP_TOLERANCE = 0.12
/** Typed and calculated values closer than this agree (cm). */
const SAME_CM = 0.05

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

export function chartIssues(chart: ChartContent, unit: Unit = 'cm'): Issue[] {
  const issues: Issue[] = []
  const show = (cm: number) => `${formatLength(cm, unit)} ${unit === 'cm' ? 'cm' : 'in'}`
  const sizeName = (i: number) => chart.sizes[i].label.trim() || `size ${i + 1}`

  // names
  const seenSizes = new Map<string, number>()
  chart.sizes.forEach((size, i) => {
    const name = size.label.trim().toLowerCase()
    if (!name) {
      issues.push({ id: `size-name:${size.id}`, kind: 'size-name', blocks: true, sizeId: size.id, message: `Size ${i + 1} has no name.` })
    } else if (seenSizes.has(name)) {
      issues.push({ id: `size-name:${size.id}`, kind: 'size-name', blocks: true, sizeId: size.id, message: `Two sizes are both called “${size.label.trim()}”.` })
    }
    seenSizes.set(name, i)
  })
  const seenPoints = new Set<string>()
  for (const point of chart.points) {
    const name = point.label.trim().toLowerCase()
    if (!name || seenPoints.has(name)) {
      issues.push({
        id: `point-name:${point.id}`, kind: 'point-name', blocks: true, pointId: point.id,
        message: name ? `Two measurement points are both called “${point.label.trim()}”.` : 'A measurement point has no name.',
      })
    }
    seenPoints.add(name)
  }

  for (const point of chart.points) {
    const label = point.label.trim() || 'Unnamed point'
    const row = rowValues(chart, point.id)

    if (!point.how.trim()) {
      issues.push({
        id: `no-how:${point.id}`, kind: 'no-how', blocks: false, pointId: point.id,
        message: `${label}: no note on how it is measured (for example full or half chest). Your factory needs it.`,
      })
    }

    // missing values
    const missing = row.flatMap((cell, i) => (cell ? [] : [i]))
    if (missing.length) {
      issues.push({
        id: `missing:${point.id}`, kind: 'missing', blocks: true, pointId: point.id,
        message: missing.length === row.length
          ? `${label}: no values yet.`
          : `${label}: missing for ${missing.map(sizeName).join(', ')}.`,
      })
    }

    // grading that cannot start, or disagrees with a typed value
    const rule = chart.grading[point.id]
    if (rule && !chart.measurements[point.id]?.[rule.base]) {
      issues.push({
        id: `grading-base:${point.id}`, kind: 'grading-base', blocks: false, pointId: point.id,
        message: `${label}: grading has no value at its base size, so nothing is calculated.`,
      })
    }
    row.forEach((cell, i) => {
      if (cell && cell.kind !== 'calculated' && cell.calculated !== null && Math.abs(cell.calculated - cell.cm) > SAME_CM) {
        issues.push({
          id: `grading-differs:${point.id}:${chart.sizes[i].id}`, kind: 'grading-differs', blocks: false,
          pointId: point.id, sizeId: chart.sizes[i].id,
          message: `${label}, ${sizeName(i)}: typed ${show(cell.cm)}, grading gives ${show(cell.calculated)}.`,
        })
      }
    })

    // steps between neighbouring sizes that both have values
    const steps: { from: number; to: number; step: number }[] = []
    for (let i = 0; i + 1 < row.length; i++) {
      const a = row[i]
      const b = row[i + 1]
      if (a && b) steps.push({ from: i, to: i + 1, step: b.cm - a.cm })
    }
    if (point.grows) {
      for (const { from, to, step } of steps) {
        if (step <= 0) {
          issues.push({
            id: `not-growing:${point.id}:${chart.sizes[to].id}`, kind: 'not-growing', blocks: false,
            pointId: point.id, sizeId: chart.sizes[to].id,
            message: `${label}: ${sizeName(to)} is ${step === 0 ? 'the same as' : 'smaller than'} ${sizeName(from)}.`,
          })
        }
      }
    }
    const usual = steps.length >= 3 ? median(steps.map(s => s.step)) : 0
    if (usual > 0) {
      for (const { from, to, step } of steps) {
        if (step > 0 && Math.abs(step - usual) > ODD_JUMP * usual) {
          issues.push({
            id: `odd-jump:${point.id}:${chart.sizes[to].id}`, kind: 'odd-jump', blocks: false,
            pointId: point.id, sizeId: chart.sizes[to].id,
            message: `${label}: the step from ${sizeName(from)} to ${sizeName(to)} is ${show(step)}; the usual step is ${show(usual)}.`,
          })
        }
      }
    }

    // a value about 2.54 times off its neighbours: probably typed in the wrong unit
    row.forEach((cell, i) => {
      if (!cell || cell.kind === 'calculated') return
      const near = [row[i - 1], row[i + 1]].filter(c => c && c.kind !== 'calculated').map(c => c!.cm)
      if (!near.length) return
      const ratio = cell.cm / median(near)
      const off = [CM_PER_INCH, 1 / CM_PER_INCH].some(r => Math.abs(ratio / r - 1) < UNIT_MIXUP_TOLERANCE)
      if (off) {
        issues.push({
          id: `unit-mixup:${point.id}:${chart.sizes[i].id}`, kind: 'unit-mixup', blocks: false,
          pointId: point.id, sizeId: chart.sizes[i].id,
          message: `${label}, ${sizeName(i)}: ${show(cell.cm)} is about 2.54 times off its neighbours. Was it typed in the other unit?`,
        })
      }
    })
  }

  // sleeves: long, then ¾, then half, each shorter than the one before
  const present = SLEEVE_ORDER.filter(id => chart.points.some(p => p.id === id))
  for (let k = 0; k + 1 < present.length; k++) {
    const longer = rowValues(chart, present[k])
    const shorter = rowValues(chart, present[k + 1])
    const names = present.slice(k, k + 2).map(id => chart.points.find(p => p.id === id)!.label.trim())
    chart.sizes.forEach((size, i) => {
      const a = longer[i]
      const b = shorter[i]
      if (a && b && b.cm >= a.cm) {
        issues.push({
          id: `sleeve-order:${present[k + 1]}:${size.id}`, kind: 'sleeve-order', blocks: false,
          pointId: present[k + 1], sizeId: size.id,
          message: `${sizeName(i)}: ${names[1]} (${show(b.cm)}) is not shorter than ${names[0]} (${show(a.cm)}).`,
        })
      }
    })
  }
  return issues
}

/**
 * What a tick "seen" is stored as: the warning and its exact words (in cm), so
 * if the values change, the changed warning must be ticked again.
 */
export const ackKey = (issue: Issue) => `${issue.id}|${issue.message}`

/**
 * The stored tick for a warning shown in any unit: ticks always use the cm
 * wording, so switching units never loses or fakes a tick.
 */
export function ackKeyOf(chart: ChartContent, issueId: string): string | null {
  const issue = chartIssues(chart).find(i => i.id === issueId)
  return issue ? ackKey(issue) : null
}

/** Can this chart be approved? Missing values and name problems block; other warnings need a tick. */
export function approvalBlockers(chart: ChartContent, issues = chartIssues(chart)): { blocking: Issue[]; unticked: Issue[] } {
  const ticked = new Set(chart.acknowledged)
  return {
    blocking: issues.filter(i => i.blocks),
    unticked: issues.filter(i => !i.blocks && !ticked.has(ackKey(i))),
  }
}

export function canApprove(chart: ChartContent): boolean {
  const { blocking, unticked } = approvalBlockers(chart)
  return !blocking.length && !unticked.length
}

/** True if every size has a value for all these points (typed, read or calculated). */
export function hasAllValues(chart: ChartContent, pointIds: string[]): boolean {
  return pointIds.every(id => chart.points.some(p => p.id === id) && rowValues(chart, id).every(Boolean))
}
