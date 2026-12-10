/** Every version of a chart, and what changed between two of them. */
import { useState } from 'react'
import { cn } from '@/lib/utils'
import type { Unit } from '@/lib/units'
import type { VersionRow } from './schema'
import { compareCharts, STATUS_LABELS } from './versions'

interface Props {
  versions: VersionRow[]
  viewingId: string
  unit: Unit
  /** null = cannot switch now (unsaved changes) */
  onOpen: ((version: VersionRow) => void) | null
}

const day = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : ''

const FIELD = 'h-11 rounded-xl border border-border bg-surface px-3 text-base text-text'

export default function VersionsPanel({ versions, viewingId, unit, onOpen }: Props) {
  const viewing = versions.find(v => v.id === viewingId)!
  const others = versions.filter(v => v.id !== viewingId)
  const [againstId, setAgainstId] = useState<string>(
    () => others.find(v => v.version < viewing.version)?.id ?? others[0]?.id ?? '')
  const against = others.find(v => v.id === againstId) ?? null
  const [older, newer] = against && against.version > viewing.version ? [viewing, against] : [against, viewing]
  const differences = older && newer ? compareCharts(older, newer, unit) : []

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-2">
        {versions.map(v => (
          <li key={v.id}>
            <button
              type="button"
              disabled={!onOpen || v.id === viewingId}
              onClick={() => onOpen?.(v)}
              className={cn(
                'flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left text-sm',
                v.id === viewingId ? 'border-accent bg-accent-soft' : 'border-border bg-surface',
              )}
            >
              <span className="font-medium text-text">Version {v.version}</span>
              <span className="text-text-muted">
                {STATUS_LABELS[v.status]}
                {v.status === 'approved' ? ` ${day(v.approved_at)}` : v.status === 'proposed' ? ` ${day(v.proposed_at)}` : ` · saved ${day(v.updated_at)}`}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {!onOpen && versions.length > 1 && <p className="text-xs text-text-muted">Save your changes to open another version.</p>}

      {others.length > 0 && (
        <div className="flex flex-col gap-2">
          <label className="flex flex-wrap items-center gap-2 text-sm text-text">
            Compare version {viewing.version} with
            <select className={FIELD} value={againstId} onChange={e => setAgainstId(e.target.value)}>
              {others.map(v => <option key={v.id} value={v.id}>version {v.version} ({STATUS_LABELS[v.status].toLowerCase()})</option>)}
            </select>
          </label>
          {older && newer && (
            differences.length ? (
              <div className="flex flex-col gap-1">
                <p className="text-xs text-text-muted">Changes from version {older.version} to version {newer.version}:</p>
                <ul className="flex flex-col gap-1 text-sm text-text">
                  {differences.map((d, i) => <li key={i} className="rounded-lg bg-surface-muted px-3 py-2">{d.message}</li>)}
                </ul>
              </div>
            ) : (
              <p className="text-sm text-text-muted">No differences between version {older.version} and version {newer.version}.</p>
            )
          )}
        </div>
      )}
    </div>
  )
}
