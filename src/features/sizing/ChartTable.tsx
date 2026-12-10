/** The size chart table: measurement points down the side, sizes across. */
import { useState } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { formatLength, parseLength, type Unit } from '@/lib/units'
import { cellValue, type CellValue } from './grading'
import type { ChartContent } from './schema'
import type { Issue } from './validate'

interface Props {
  chart: ChartContent
  unit: Unit
  editable: boolean
  issues: Issue[]
  selected: { pointId: string; sizeId: string } | null
  onSelect: (cell: { pointId: string; sizeId: string }) => void
  onValue: (pointId: string, sizeId: string, cm: number | null) => void
  onRenameSize: (sizeId: string, label: string) => void
  onGrade: (pointId: string) => void
}

function ValueCell({ cell, unit, editable, flagged, selected, label, onSelect, onCommit }: {
  cell: CellValue | null
  unit: Unit
  editable: boolean
  flagged: boolean
  selected: boolean
  label: string
  onSelect: () => void
  onCommit: (cm: number | null) => void
}) {
  const [text, setText] = useState<string | null>(null)
  const own = cell && cell.kind !== 'calculated' ? formatLength(cell.cm, unit) : ''
  const calculated = cell?.kind === 'calculated'

  function commit() {
    if (text === null) return
    const typed = text
    setText(null)
    if (typed.trim() === own) return
    const cm = parseLength(typed, unit)
    if (cm === 'invalid') {
      toast.error(`“${typed}” is not a length in ${unit === 'cm' ? 'cm' : 'inches'}. Nothing was changed.`)
      return
    }
    onCommit(cm)
  }

  return (
    <input
      aria-label={label}
      inputMode="decimal"
      readOnly={!editable}
      value={text ?? own}
      placeholder={cell?.kind === 'calculated' ? formatLength(cell.cm, unit) : '—'}
      onFocus={() => { onSelect(); if (editable) setText(own) }}
      onChange={e => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={e => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') { setText(null); e.currentTarget.blur() }
      }}
      className={cn(
        'h-11 w-[4.5rem] rounded-lg border bg-surface px-2 text-center text-base text-text outline-none',
        'focus:border-accent',
        calculated ? 'placeholder:italic placeholder:text-accent' : 'placeholder:text-text-muted',
        cell?.kind === 'read' && 'bg-accent-soft',
        flagged ? 'border-warning' : 'border-border',
        selected && 'ring-2 ring-accent/40',
      )}
    />
  )
}

function GradeButton({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Grading for ${label}`}
      title="Grading"
      className={cn(
        'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border',
        active ? 'border-accent bg-accent-soft text-accent' : 'border-border text-text-muted',
      )}
    >
      <SlidersHorizontal size={16} />
    </button>
  )
}

export default function ChartTable(props: Props) {
  const { chart, unit, editable, issues, selected, onSelect, onValue, onRenameSize, onGrade } = props
  const flagged = new Set(issues.filter(i => i.sizeId).map(i => `${i.pointId}:${i.sizeId}`))

  return (
    <div className="overflow-x-auto rounded-[14px] border border-border bg-surface">
      <table className="border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            <th className="sticky left-0 z-10 w-44 min-w-44 border-b border-border bg-surface px-3 py-2 text-left text-xs font-semibold uppercase tracking-widest text-text-muted sm:w-60 sm:min-w-60">
              Measurement
            </th>
            {chart.sizes.map((size, i) => (
              <th key={size.id} className="border-b border-border px-1 py-2">
                <input
                  aria-label={`Name of size ${i + 1}`}
                  value={size.label}
                  readOnly={!editable}
                  maxLength={40}
                  onChange={e => onRenameSize(size.id, e.target.value)}
                  className="h-11 w-[4.5rem] rounded-lg border border-transparent bg-surface-muted px-1 text-center text-sm font-semibold text-text outline-none focus:border-accent"
                />
              </th>
            ))}
            <th className="border-b border-border px-2 py-2 text-xs font-semibold uppercase tracking-widest text-text-muted">
              Grading
            </th>
          </tr>
        </thead>
        <tbody>
          {chart.points.map(point => (
            <tr key={point.id}>
              <th
                scope="row"
                className="sticky left-0 z-10 w-44 min-w-44 border-b border-border bg-surface py-1 pl-3 pr-1 text-left align-middle font-medium text-text sm:w-60 sm:min-w-60"
              >
                <div className="flex items-center gap-1">
                  <div className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-sm">{point.label || 'Unnamed point'}</span>
                    {point.how
                      ? <span className="line-clamp-2 text-xs font-normal text-text-muted">{point.how}</span>
                      : <span className="text-xs font-normal italic text-warning">How measured? Not noted</span>}
                  </div>
                  <GradeButton active={!!chart.grading[point.id]} label={point.label} onClick={() => onGrade(point.id)} />
                </div>
              </th>
              {chart.sizes.map(size => (
                <td key={size.id} className="border-b border-border px-1 py-1">
                  <ValueCell
                    cell={cellValue(chart, point.id, size.id)}
                    unit={unit}
                    editable={editable}
                    flagged={flagged.has(`${point.id}:${size.id}`)}
                    selected={selected?.pointId === point.id && selected.sizeId === size.id}
                    label={`${point.label}, ${size.label}`}
                    onSelect={() => onSelect({ pointId: point.id, sizeId: size.id })}
                    onCommit={cm => onValue(point.id, size.id, cm)}
                  />
                </td>
              ))}
              <td className="border-b border-border px-2 py-1 text-center">
                <GradeButton active={!!chart.grading[point.id]} label={point.label} onClick={() => onGrade(point.id)} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
