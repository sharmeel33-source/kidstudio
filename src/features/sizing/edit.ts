/**
 * Changes to a draft size chart. Pure functions: each returns a new chart and
 * never fills a value the user did not give.
 */
import { tidyCm } from '@/lib/units'
import type { PastedRow } from './paste'
import { MAX_SIZES, MIN_SIZES, type ChartContent, type Point } from './schema'

const copy = (chart: ChartContent): ChartContent => structuredClone(chart)

/** Types a value (cm) into a cell, or clears it with null. */
export function setValue(chart: ChartContent, pointId: string, sizeId: string, cm: number | null): ChartContent {
  const next = copy(chart)
  const row = { ...(next.measurements[pointId] ?? {}) }
  if (cm === null) delete row[sizeId]
  else row[sizeId] = { cm: tidyCm(cm), source: 'typed' }
  if (Object.keys(row).length) next.measurements[pointId] = row
  else delete next.measurements[pointId]
  return next
}

export function renameSize(chart: ChartContent, sizeId: string, label: string): ChartContent {
  const next = copy(chart)
  next.sizes = next.sizes.map(s => (s.id === sizeId ? { ...s, label } : s))
  return next
}

/** A new size at the end, empty. Grading gets an unset step to reach it. */
export function addSize(chart: ChartContent, newId: () => string = () => crypto.randomUUID()): ChartContent {
  if (chart.sizes.length >= MAX_SIZES) return chart
  const next = copy(chart)
  next.sizes.push({ id: newId(), label: `Size ${next.sizes.length + 1}` })
  for (const rule of Object.values(next.grading)) rule.steps.push(null)
  return next
}

/**
 * Removes a size and its values. The grading steps either side of it join up
 * only if both were set; a rule based on the removed size is dropped.
 */
export function removeSize(chart: ChartContent, sizeId: string): ChartContent {
  const index = chart.sizes.findIndex(s => s.id === sizeId)
  if (index < 0 || chart.sizes.length <= MIN_SIZES) return chart
  const next = copy(chart)
  next.sizes.splice(index, 1)
  for (const row of Object.values(next.measurements)) delete row[sizeId]
  for (const [pointId, rule] of Object.entries(next.grading)) {
    if (rule.base === sizeId) { delete next.grading[pointId]; continue }
    const before = rule.steps[index - 1]
    const after = rule.steps[index]
    if (index === 0) rule.steps.splice(0, 1)
    else if (index === chart.sizes.length - 1) rule.steps.splice(index - 1, 1)
    else {
      const joined = before === null || before === undefined || after === null || after === undefined
        ? null : tidyCm(before + after)
      rule.steps.splice(index - 1, 2, joined)
    }
  }
  return pruneEmpty(next)
}

export function updatePoint(chart: ChartContent, pointId: string, changes: Partial<Omit<Point, 'id'>>): ChartContent {
  const next = copy(chart)
  next.points = next.points.map(p => (p.id === pointId ? { ...p, ...changes } : p))
  return next
}

export function addPoint(chart: ChartContent, label: string, newId: () => string = () => crypto.randomUUID()): ChartContent {
  const next = copy(chart)
  next.points.push({ id: `custom_${newId()}`, label, how: '', grows: true })
  return next
}

export function removePoint(chart: ChartContent, pointId: string): ChartContent {
  const next = copy(chart)
  next.points = next.points.filter(p => p.id !== pointId)
  delete next.measurements[pointId]
  delete next.grading[pointId]
  return next
}

/** Moves a point one place up (-1) or down (+1). */
export function movePoint(chart: ChartContent, pointId: string, by: -1 | 1): ChartContent {
  const index = chart.points.findIndex(p => p.id === pointId)
  const to = index + by
  if (index < 0 || to < 0 || to >= chart.points.length) return chart
  const next = copy(chart)
  const [point] = next.points.splice(index, 1)
  next.points.splice(to, 0, point)
  return next
}

/** Sets (or with null, clears) a point's grading. Steps are cm, one fewer than sizes. */
export function setGrading(
  chart: ChartContent,
  pointId: string,
  rule: { base: string; steps: (number | null)[] } | null,
): ChartContent {
  const next = copy(chart)
  if (!rule) delete next.grading[pointId]
  else {
    const steps = Array.from({ length: next.sizes.length - 1 }, (_, i) => {
      const step = rule.steps[i]
      return step === null || step === undefined ? null : tidyCm(step)
    })
    next.grading[pointId] = { base: rule.base, steps }
  }
  return next
}

/**
 * Puts confirmed pasted (or read) rows into the chart. Empty and unreadable
 * cells are skipped; existing values are only replaced when `replace` is true.
 */
export function applyRows(
  chart: ChartContent,
  rows: PastedRow[],
  options: { replace: boolean; source?: 'typed' | 'read' },
): { chart: ChartContent; filled: number; kept: number } {
  const next = copy(chart)
  let filled = 0
  let kept = 0
  for (const row of rows) {
    if (!row.pointId || !next.points.some(p => p.id === row.pointId)) continue
    const values = { ...(next.measurements[row.pointId] ?? {}) }
    for (const [sizeId, cm] of Object.entries(row.values)) {
      if (typeof cm !== 'number' || !next.sizes.some(s => s.id === sizeId)) continue
      if (values[sizeId] && !options.replace) { kept++; continue }
      values[sizeId] = { cm: tidyCm(cm), source: options.source ?? 'typed' }
      filled++
    }
    if (Object.keys(values).length) next.measurements[row.pointId] = values
  }
  return { chart: next, filled, kept }
}

const pruneEmpty = (chart: ChartContent): ChartContent => {
  for (const [pointId, row] of Object.entries(chart.measurements)) {
    if (!Object.keys(row).length) delete chart.measurements[pointId]
  }
  return chart
}

/** Values filled in for a size or a point (to warn before removing it). */
export const valuesInSize = (chart: ChartContent, sizeId: string) =>
  Object.values(chart.measurements).filter(row => row[sizeId]).length

export const valuesInPoint = (chart: ChartContent, pointId: string) =>
  Object.keys(chart.measurements[pointId] ?? {}).length
