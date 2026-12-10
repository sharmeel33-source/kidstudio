/**
 * Grading: values worked out from a base size and the steps between sizes.
 * Pure functions. A calculated value always carries its trace, so it can be
 * followed back to the base size and each step. Typed values always win.
 */
import { tidyCm } from '@/lib/units'
import type { ChartContent, GradingRule, Size, StoredValue } from './schema'

export interface Trace {
  baseSizeId: string
  baseCm: number
  /** the steps added (going up) or taken away (going down), in order */
  steps: number[]
  direction: 'up' | 'down'
}

export type CellValue =
  | { kind: 'typed' | 'read'; cm: number; calculated: number | null }
  | { kind: 'calculated'; cm: number; trace: Trace }

/** What grading gives for one size, or null when it cannot be worked out. */
export function gradedCm(
  rule: GradingRule,
  sizes: Size[],
  values: Record<string, StoredValue> | undefined,
  sizeId: string,
): { cm: number; trace: Trace } | null {
  const from = sizes.findIndex(s => s.id === rule.base)
  const to = sizes.findIndex(s => s.id === sizeId)
  const base = values?.[rule.base]
  if (from < 0 || to < 0 || !base || from === to) return null

  const up = to > from
  const steps: number[] = []
  for (let i = Math.min(from, to); i < Math.max(from, to); i++) {
    const step = rule.steps[i]
    if (step === null || step === undefined) return null
    steps.push(step)
  }
  const total = steps.reduce((sum, step) => sum + step, 0)
  const cm = tidyCm(up ? base.cm + total : base.cm - total)
  if (!(cm > 0)) return null
  return {
    cm,
    trace: { baseSizeId: rule.base, baseCm: base.cm, steps: up ? steps : steps.reverse(), direction: up ? 'up' : 'down' },
  }
}

/** The value shown in one cell: typed or read first, then calculated, else none. */
export function cellValue(chart: ChartContent, pointId: string, sizeId: string): CellValue | null {
  const values = chart.measurements[pointId]
  const rule = chart.grading[pointId]
  const graded = rule ? gradedCm(rule, chart.sizes, values, sizeId) : null
  const stored = values?.[sizeId]
  if (stored) return { kind: stored.source, cm: stored.cm, calculated: graded?.cm ?? null }
  return graded ? { kind: 'calculated', cm: graded.cm, trace: graded.trace } : null
}

/** Every size's value for one point, in size order (null = missing). */
export const rowValues = (chart: ChartContent, pointId: string): (CellValue | null)[] =>
  chart.sizes.map(size => cellValue(chart, pointId, size.id))

/** "Size 6 = Size 4 (34 cm) + 1 + 1" — the trace in words, in cm. */
export function describeTrace(trace: Trace, sizes: Size[], sizeId: string, format: (cm: number) => string): string {
  const name = (id: string) => sizes.find(s => s.id === id)?.label || 'unnamed size'
  const steps = trace.steps.map(step => {
    const change = trace.direction === 'up' ? step : -step
    return change < 0 ? `− ${format(-change)}` : `+ ${format(change)}`
  }).join(' ')
  return `${name(sizeId)} = ${name(trace.baseSizeId)} (${format(trace.baseCm)}) ${steps}`
}
