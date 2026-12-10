/** Rename, describe, reorder, add and remove measurement points. */
import { useState } from 'react'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { ChartContent, Point } from './schema'
import { valuesInPoint } from './edit'

interface Props {
  chart: ChartContent
  onUpdate: (pointId: string, changes: Partial<Omit<Point, 'id'>>) => void
  onMove: (pointId: string, by: -1 | 1) => void
  onRemove: (pointId: string) => void
  onAdd: (label: string) => void
}

const FIELD = 'h-11 w-full rounded-xl border border-border bg-surface px-3 text-base text-text'
const ICON = 'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border text-text-muted disabled:opacity-40'

export default function PointsEditor({ chart, onUpdate, onMove, onRemove, onAdd }: Props) {
  const [label, setLabel] = useState('')

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-3">
        {chart.points.map((point, i) => (
          <li key={point.id} className="flex flex-col gap-2 rounded-xl border border-border p-3">
            <div className="flex items-center gap-2">
              <input
                aria-label="Measurement name"
                className={FIELD}
                value={point.label}
                maxLength={80}
                onChange={e => onUpdate(point.id, { label: e.target.value })}
              />
              <button type="button" className={ICON} aria-label="Move up" disabled={i === 0} onClick={() => onMove(point.id, -1)}>
                <ArrowUp size={16} />
              </button>
              <button type="button" className={ICON} aria-label="Move down" disabled={i === chart.points.length - 1} onClick={() => onMove(point.id, 1)}>
                <ArrowDown size={16} />
              </button>
              <button
                type="button"
                className={ICON}
                aria-label={`Remove ${point.label}`}
                onClick={() => {
                  const count = valuesInPoint(chart, point.id)
                  if (count && !window.confirm(`Remove “${point.label}” and its ${count} value(s)?`)) return
                  onRemove(point.id)
                }}
              >
                <Trash2 size={16} />
              </button>
            </div>
            <input
              aria-label={`How ${point.label} is measured`}
              className={FIELD}
              value={point.how}
              maxLength={200}
              placeholder="How it is measured (as your factory does it)"
              onChange={e => onUpdate(point.id, { how: e.target.value })}
            />
            <label className="flex min-h-[44px] items-center gap-2 text-sm text-text">
              <input
                type="checkbox"
                className="h-5 w-5 accent-[var(--color-accent)]"
                checked={point.grows}
                onChange={e => onUpdate(point.id, { grows: e.target.checked })}
              />
              Gets bigger with each size (warn if it does not)
            </label>
          </li>
        ))}
      </ul>
      <form
        className="flex gap-2"
        onSubmit={e => {
          e.preventDefault()
          if (!label.trim()) return
          onAdd(label.trim())
          setLabel('')
        }}
      >
        <input
          aria-label="New measurement name"
          className={FIELD}
          value={label}
          maxLength={80}
          placeholder="New measurement, e.g. Armhole"
          onChange={e => setLabel(e.target.value)}
        />
        <Button type="submit" variant="outline" disabled={!label.trim()}>
          <Plus size={16} /> Add
        </Button>
      </form>
    </div>
  )
}
