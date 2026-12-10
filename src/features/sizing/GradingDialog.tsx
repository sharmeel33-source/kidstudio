/** Grading for one measurement point: a base size and the steps between sizes. */
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { formatLength, formatStep, parseStep, type Unit } from '@/lib/units'
import { setGrading } from './edit'
import { rowValues } from './grading'
import type { ChartContent } from './schema'

interface Props {
  chart: ChartContent
  pointId: string
  unit: Unit
  editable: boolean
  onSave: (rule: { base: string; steps: (number | null)[] } | null) => void
  onClose: () => void
}

const FIELD = 'h-11 w-full rounded-xl border border-border bg-surface px-3 text-base text-text'

export default function GradingDialog({ chart, pointId, unit, editable, onSave, onClose }: Props) {
  const point = chart.points.find(p => p.id === pointId)!
  const rule = chart.grading[pointId]
  const typed = chart.measurements[pointId] ?? {}
  const firstTyped = chart.sizes.find(s => typed[s.id])?.id
  const [base, setBase] = useState(rule?.base ?? firstTyped ?? chart.sizes[0].id)
  const shown = (cm: number | null | undefined) => (cm === null || cm === undefined ? '' : formatStep(cm, unit).replace(/^\+/, ''))
  const [steps, setSteps] = useState<string[]>(() =>
    Array.from({ length: chart.sizes.length - 1 }, (_, i) => shown(rule?.steps[i])))
  const [same, setSame] = useState(() => !rule || new Set(rule.steps.map(String)).size <= 1)

  const parsed = steps.map(text => parseStep(text, unit))
  const bad = parsed.some(step => step === 'invalid')
  const numbers = parsed.map(step => (typeof step === 'number' ? step : null))
  const preview = bad ? null : rowValues(setGrading(chart, pointId, { base, steps: numbers }), pointId)
  const baseName = chart.sizes.find(s => s.id === base)?.label || 'the base size'
  const unitName = unit === 'cm' ? 'cm' : 'in'

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose() }}>
      <DialogContent className="w-[calc(100%-2rem)] sm:max-w-lg flex max-h-[90dvh] flex-col gap-4 overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Grading: {point.label}</DialogTitle>
          <DialogDescription>
            Calculated values start from the value typed at the base size and add each step. A value you type
            always wins over a calculated one.
          </DialogDescription>
        </DialogHeader>

        <label className="flex flex-col gap-1.5 text-sm font-medium text-text">
          Base size
          <select className={FIELD} value={base} disabled={!editable} onChange={e => setBase(e.target.value)}>
            {chart.sizes.map(s => <option key={s.id} value={s.id}>{s.label || 'Unnamed size'}</option>)}
          </select>
        </label>
        {!typed[base] && (
          <p className="rounded-xl bg-accent-soft px-3 py-2 text-sm text-text">
            Type a value for {baseName} in the table first: grading starts from it.
          </p>
        )}

        <label className="flex min-h-[44px] items-center gap-2 text-sm text-text">
          <input
            type="checkbox"
            className="h-5 w-5 accent-[var(--color-accent)]"
            checked={same}
            disabled={!editable}
            onChange={e => {
              setSame(e.target.checked)
              if (e.target.checked) setSteps(steps.map(() => steps[0] ?? ''))
            }}
          />
          Same step between every size
        </label>

        {same ? (
          <label className="flex flex-col gap-1.5 text-sm font-medium text-text">
            Step ({unitName})
            <input
              className={FIELD}
              inputMode="decimal"
              readOnly={!editable}
              value={steps[0] ?? ''}
              placeholder="e.g. 1"
              onChange={e => setSteps(steps.map(() => e.target.value))}
            />
          </label>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {steps.map((text, i) => (
              <label key={chart.sizes[i].id} className="flex flex-col gap-1 text-xs font-medium text-text-muted">
                {chart.sizes[i].label || `Size ${i + 1}`} → {chart.sizes[i + 1].label || `Size ${i + 2}`} ({unitName})
                <input
                  className={FIELD}
                  inputMode="decimal"
                  readOnly={!editable}
                  value={text}
                  onChange={e => setSteps(steps.map((t, j) => (j === i ? e.target.value : t)))}
                />
              </label>
            ))}
          </div>
        )}
        {bad && <p className="text-sm text-danger">A step is not a length. Steps may be 0 or negative, like “-0.5”.</p>}

        {preview && (
          <div className="flex flex-col gap-1">
            <p className="text-xs font-semibold uppercase tracking-widest text-text-muted">Result</p>
            <div className="flex flex-wrap gap-2 text-sm">
              {chart.sizes.map((size, i) => {
                const cell = preview[i]
                return (
                  <span key={size.id} className="rounded-full bg-surface-muted px-3 py-1">
                    {size.label || '—'}:{' '}
                    {cell ? (
                      <span className={cell.kind === 'calculated' ? 'italic text-accent' : 'font-medium'}>
                        {formatLength(cell.cm, unit)}
                      </span>
                    ) : '—'}
                  </span>
                )
              })}
            </div>
            <p className="text-xs text-text-muted">Italic = calculated. Missing steps leave sizes empty.</p>
          </div>
        )}

        {editable ? (
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={bad} onClick={() => onSave({ base, steps: numbers })}>Use this grading</Button>
            {rule && <Button variant="outline" type="button" onClick={() => onSave(null)}>Remove grading</Button>}
            <Button variant="outline" type="button" onClick={onClose}>Cancel</Button>
          </div>
        ) : (
          <Button variant="outline" type="button" onClick={onClose}>Close</Button>
        )}
      </DialogContent>
    </Dialog>
  )
}
