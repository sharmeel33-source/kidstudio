/** Paste cells from a spreadsheet; check how they were matched; then fill the chart. */
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { formatLength, type Unit } from '@/lib/units'
import { readPaste, type PasteResult } from './paste'
import type { ChartContent } from './schema'
import type { PastedRow } from './paste'

interface Props {
  chart: ChartContent
  unit: Unit
  onApply: (rows: PastedRow[], replace: boolean) => void
  onClose: () => void
}

const FIELD = 'h-11 w-full rounded-xl border border-border bg-surface px-3 text-base text-text'

export default function PasteDialog({ chart, unit, onApply, onClose }: Props) {
  const [text, setText] = useState('')
  const [result, setResult] = useState<PasteResult | null>(null)
  const [replace, setReplace] = useState(false)
  const unitName = unit === 'cm' ? 'cm' : 'inches'

  const setPoint = (index: number, pointId: string | null) =>
    setResult(r => r && { ...r, rows: r.rows.map((row, i) => (i === index ? { ...row, pointId } : row)) })

  const usable = result?.rows.filter(r => r.pointId) ?? []

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose() }}>
      <DialogContent className="w-[calc(100%-2rem)] sm:max-w-2xl flex max-h-[90dvh] flex-col gap-4 overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Paste from a spreadsheet</DialogTitle>
          <DialogDescription>
            Copy the cells in Excel, Google Sheets or Numbers: a first row of size names (optional), then one
            row per measurement with its name first. Values are read in {unitName}, as the switch above is set.
          </DialogDescription>
        </DialogHeader>

        {!result ? (
          <>
            <textarea
              className="min-h-48 w-full rounded-xl border border-border bg-surface p-3 font-mono text-sm text-text"
              value={text}
              placeholder="Paste here"
              onChange={e => setText(e.target.value)}
              autoFocus
            />
            <div className="flex gap-2">
              <Button
                type="button"
                disabled={!text.trim()}
                onClick={() => setResult(readPaste(text, chart.points, chart.sizes, unit))}
              >
                Check
              </Button>
              <Button variant="outline" type="button" onClick={onClose}>Cancel</Button>
            </div>
          </>
        ) : (
          <>
            <p className="text-sm text-text-muted">
              {result.hadHeader ? 'Sizes were matched by their names.' : 'No size names found, so values were taken in size order.'}
              {result.extraColumns > 0 && ` ${result.extraColumns} column(s) matched no size and are left out.`}
              {' '}Choose the measurement for each row; rows set to “Skip” are left out. Cells marked ? could not be read and stay empty.
            </p>
            <ul className="flex flex-col gap-3">
              {result.rows.map((row, i) => (
                <li key={i} className="flex flex-col gap-2 rounded-xl border border-border p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-text">“{row.label || 'no name'}”</span>
                    <span className="text-sm text-text-muted">→</span>
                    <select
                      className={`${FIELD} sm:w-72`}
                      value={row.pointId ?? ''}
                      onChange={e => setPoint(i, e.target.value || null)}
                      aria-label={`Measurement for row ${row.label}`}
                    >
                      <option value="">Skip</option>
                      {chart.points.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
                    </select>
                  </div>
                  <div className="flex flex-wrap gap-1 text-xs">
                    {chart.sizes.filter(s => s.id in row.values).map(size => {
                      const cm = row.values[size.id]
                      return (
                        <span key={size.id} className="rounded-full bg-surface-muted px-2 py-1">
                          {size.label}: {cm === 'invalid' ? <span className="text-danger">?</span> : cm === null ? '—' : formatLength(cm, unit)}
                        </span>
                      )
                    })}
                  </div>
                </li>
              ))}
            </ul>
            <label className="flex min-h-[44px] items-center gap-2 text-sm text-text">
              <input
                type="checkbox"
                className="h-5 w-5 accent-[var(--color-accent)]"
                checked={replace}
                onChange={e => setReplace(e.target.checked)}
              />
              Replace values already in the chart (otherwise they are kept)
            </label>
            <div className="flex flex-wrap gap-2">
              <Button type="button" disabled={!usable.length} onClick={() => onApply(usable, replace)}>
                Fill the chart
              </Button>
              <Button variant="outline" type="button" onClick={() => setResult(null)}>Back</Button>
              <Button variant="outline" type="button" onClick={onClose}>Cancel</Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
