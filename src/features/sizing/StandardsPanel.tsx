/** Read-only: the business's logo placement standards beside each size of a chart. */
import { Link } from 'react-router-dom'
import { formatLength, type Unit } from '@/lib/units'
import { POSITION_LABELS } from '@/features/garments/boys-shirt/placement'
import { METHOD_LABELS } from '@/features/designs/placement/schema'
import { missingValues, type Standard } from '@/features/logos/standards/schema'
import { standardsBySize } from './link'
import type { ChartContent } from './schema'

interface Props {
  chart: ChartContent
  standards: Standard[]
  loading: boolean
  error: string | null
  unit: Unit
}

export default function StandardsPanel({ chart, standards, loading, error, unit }: Props) {
  if (loading) return <div className="h-20 animate-pulse rounded-xl bg-surface-muted" />
  if (error) return <p className="text-sm text-danger">{error}</p>
  if (standards.length === 0) {
    return (
      <p className="text-sm text-text-muted">
        No placement standards yet. <Link to="/standards" className="text-accent underline">Add yours</Link>.
      </p>
    )
  }

  const { rows, unmatched } = standardsBySize(chart, standards)
  const length = (cm: number | null) => (cm === null ? 'not set' : `${formatLength(cm, unit)} ${unit === 'cm' ? 'cm' : 'in'}`)

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-text-muted">
        From <Link to="/standards" className="text-accent underline">Placement standards</Link>. Sizes are matched by
        identical name. Nothing is filled in for you.
      </p>
      <ul className="flex flex-col gap-2">
        {rows.map(row => (
          <li key={row.sizeId} className="rounded-xl border border-border bg-surface p-3 text-sm">
            <p className="font-semibold text-text">{row.label || 'Unnamed size'}</p>
            {row.standards.length === 0 ? (
              <p className="text-xs text-text-muted">No standard for this size.</p>
            ) : (
              <ul className="mt-1 flex flex-col gap-1">
                {row.standards.map(s => {
                  const missing = missingValues(s)
                  return (
                    <li key={s.id} className="text-xs text-text-muted">
                      <span className="font-medium text-text">{POSITION_LABELS[s.position]}</span>
                      {s.method && ` · ${METHOD_LABELS[s.method]}`}
                      {' · '}
                      <span className="capitalize">{s.status}</span>
                      <br />
                      Logo {length(s.logo_width_cm)}
                      {s.logo_height_cm !== null && ` × ${length(s.logo_height_cm)}`}
                      {' · '}down {length(s.down_cm)} · across {length(s.across_cm)}
                      {missing.length > 0 && <span className="text-warning"> · missing: {missing.join(', ')}</span>}
                    </li>
                  )
                })}
              </ul>
            )}
          </li>
        ))}
      </ul>
      {(unmatched.length > 0 || rows.some(r => r.standards.length === 0)) && (
        <p className="rounded-xl bg-accent-soft px-3 py-2 text-xs text-text">
          Some sizes have no standard because the names differ.
          {unmatched.length > 0 && <> Standards exist for: {unmatched.join(', ')}, which no size here is called.</>}
          {' '}Rename the sizes (in a draft version) so they match the names in Placement standards, or the other way round.
        </p>
      )}
    </div>
  )
}
