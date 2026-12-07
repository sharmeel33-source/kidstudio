import { useState } from 'react'
import { AlertTriangle, Pencil, Plus, Ruler, Trash2 } from 'lucide-react'
import PageHeader from '@/components/PageHeader'
import EmptyState from '@/components/EmptyState'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { POSITION_LABELS } from '@/features/garments/boys-shirt/placement'
import {
  ACROSS_LABELS, ACROSS_REFERENCES, DOWN_LABELS, DOWN_REFERENCES,
  type AcrossReference, type DownReference,
} from '@/features/designs/placement/measure'
import { METHOD_LABELS } from '@/features/designs/placement/schema'
import { missingValues, type Standard } from './schema'
import StandardDialog from './StandardDialog'
import { useReferences, useStandards } from './useStandards'

const SELECT = 'h-11 w-full rounded-xl border border-border bg-surface px-3 text-base text-text'

const value = (cm: number | null) => (cm === null ? '—' : `${cm} cm`)

export default function StandardsPage() {
  const { standards, loading, error, refetch, saveStandard, deleteStandard } = useStandards()
  const { references, saveReferences } = useReferences()
  const [editing, setEditing] = useState<Standard | 'new' | null>(null)
  const [doomed, setDoomed] = useState<Standard | null>(null)

  const add = (
    <Button type="button" onClick={() => setEditing('new')}>
      <Plus size={16} /> Add
    </Button>
  )

  return (
    <>
      <PageHeader
        title="Placement standards"
        subtitle="Your standard logo sizes and positions for each shirt size."
        action={error ? undefined : add}
      />

      <Card className="mb-6 p-4 sm:p-6">
        <h2 className="mb-1 text-lg font-semibold">Measure from</h2>
        <p className="mb-4 text-sm text-text-muted">
          Match this to how your factory measures. Sleeves always use the shoulder seam and sleeve centre line.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Down from
            <select
              className={SELECT}
              value={references.down}
              onChange={e => saveReferences({ ...references, down: e.target.value as DownReference })}
            >
              {DOWN_REFERENCES.map(r => <option key={r} value={r}>{DOWN_LABELS[r]}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Across from
            <select
              className={SELECT}
              value={references.across}
              onChange={e => saveReferences({ ...references, across: e.target.value as AcrossReference })}
            >
              {ACROSS_REFERENCES.map(r => <option key={r} value={r}>{ACROSS_LABELS[r]}</option>)}
            </select>
          </label>
        </div>
        <p className="mt-3 text-xs text-text-muted">
          Standards you already entered keep the points they were measured from.
        </p>
      </Card>

      {loading ? (
        <div className="flex flex-col gap-3">
          {[1, 2].map(i => <div key={i} className="h-24 animate-pulse rounded-[14px] bg-surface-muted" />)}
        </div>
      ) : error ? (
        <EmptyState
          icon={Ruler}
          title="Could not load standards"
          description={error}
          action={<Button type="button" onClick={refetch}>Try again</Button>}
        />
      ) : standards.length === 0 ? (
        <EmptyState
          icon={Ruler}
          title="No standards yet"
          description="Add them when you have your size chart and your factory's logo sizes."
          action={add}
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {standards.map(standard => {
            const missing = missingValues(standard)
            const sleeve = standard.position.endsWith('sleeve')
            return (
              <li key={standard.id} className="rounded-[14px] border border-border bg-surface p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-heading font-semibold">
                      Size {standard.size_label} · {POSITION_LABELS[standard.position]}
                    </p>
                    <p className="text-xs capitalize text-text-muted">
                      {standard.status}
                      {standard.method && ` · ${METHOD_LABELS[standard.method]}`}
                    </p>
                  </div>
                  <div className="flex">
                    <button type="button" aria-label="Edit" onClick={() => setEditing(standard)}
                      className="flex h-11 w-11 items-center justify-center rounded-full text-text-muted hover:text-text">
                      <Pencil size={16} />
                    </button>
                    <button type="button" aria-label="Delete" onClick={() => setDoomed(standard)}
                      className="flex h-11 w-11 items-center justify-center rounded-full text-text-muted hover:text-danger">
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
                <p className="mt-2 text-sm text-text">
                  Logo {value(standard.logo_width_cm)} × {value(standard.logo_height_cm)}
                </p>
                <p className="text-sm text-text-muted">
                  {value(standard.down_cm)} down from{' '}
                  {sleeve ? 'shoulder seam' : DOWN_LABELS[standard.down_from].toLowerCase()},{' '}
                  {value(standard.across_cm)} across from{' '}
                  {sleeve ? 'sleeve centre line' : ACROSS_LABELS[standard.across_from].toLowerCase()}
                </p>
                {missing.length > 0 && (
                  <p className="mt-2 flex items-center gap-2 text-sm text-text">
                    <AlertTriangle size={15} className="shrink-0 text-warning" /> Missing: {missing.join(', ')}
                  </p>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <StandardDialog
        editing={editing}
        references={references}
        onClose={() => setEditing(null)}
        onSave={saveStandard}
      />

      <Dialog open={doomed !== null} onOpenChange={o => { if (!o) setDoomed(null) }}>
        <DialogContent className="w-[calc(100%-2rem)] sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete this standard?</DialogTitle>
            <DialogDescription>
              {doomed && `Size ${doomed.size_label}, ${POSITION_LABELS[doomed.position]}.`}
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-3">
            <Button variant="outline" type="button" onClick={() => setDoomed(null)}>Cancel</Button>
            <Button type="button" className="flex-1" onClick={() => { deleteStandard(doomed!.id); setDoomed(null) }}>
              Delete
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
