/** All size charts: create a named chart, open one, or delete an unapproved one. */
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Plus, Ruler, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import PageHeader from '@/components/PageHeader'
import EmptyState from '@/components/EmptyState'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useAuth } from '@/app/AuthProvider'
import { dbErrorMessage } from '@/lib/dbErrors'
import { createChart, deleteChart, useSizeCharts, type ChartSummary } from './chartStore'
import { STATUS_LABELS } from './versions'

const FIELD = 'h-11 w-full rounded-xl border border-border bg-surface px-3 text-base text-text'

export default function SizeChartsPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { charts, loading, error, refetch } = useSizeCharts()
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [doomed, setDoomed] = useState<ChartSummary | null>(null)

  async function create() {
    if (!user || !name.trim()) return
    setBusy(true)
    try {
      const id = await createChart(user.id, name)
      navigate(`/sizes/${id}`)
    } catch (err) {
      toast.error(dbErrorMessage(err, 'Could not create the size chart.'))
      setBusy(false)
    }
  }

  async function remove(chart: ChartSummary) {
    try {
      await deleteChart(chart.id)
      toast.success('Size chart deleted.')
      setDoomed(null)
      refetch()
    } catch (err) {
      toast.error(dbErrorMessage(err, 'Could not delete the size chart.'))
    }
  }

  const add = (
    <Button type="button" onClick={() => { setName(''); setCreating(true) }}>
      <Plus size={16} /> New chart
    </Button>
  )

  return (
    <>
      <PageHeader title="Size charts" subtitle="Your measurements for each size, ready for the factory." action={error ? undefined : add} />

      {loading ? (
        <div className="flex flex-col gap-3">
          {[1, 2].map(i => <div key={i} className="h-20 animate-pulse rounded-[14px] bg-surface-muted" />)}
        </div>
      ) : error ? (
        <Card className="p-6 text-sm text-text">{error}</Card>
      ) : !charts.length ? (
        <EmptyState
          icon={Ruler}
          title="No size charts yet"
          description="Make a chart, then type or paste your measurements. It starts empty: nothing is filled in for you."
          action={add}
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {charts.map(chart => {
            const latest = chart.versions[0]
            const approved = chart.versions.find(v => v.status === 'approved')
            return (
              <li key={chart.id}>
                <Card className="flex items-center gap-3 p-4">
                  <Link to={`/sizes/${chart.id}`} className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-text">{chart.name}</span>
                    <span className="block text-sm text-text-muted">
                      {latest ? `${STATUS_LABELS[latest.status]} · version ${latest.version}` : 'No versions'}
                      {approved && latest?.status !== 'approved' ? ` · version ${approved.version} approved` : ''}
                    </span>
                  </Link>
                  {!approved && (
                    <button
                      type="button"
                      aria-label={`Delete ${chart.name}`}
                      onClick={() => setDoomed(chart)}
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border text-text-muted"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </Card>
              </li>
            )
          })}
        </ul>
      )}

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="w-[calc(100%-2rem)] sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>New size chart</DialogTitle>
            <DialogDescription>Give it a name, such as “Regular fit”. You can have several charts.</DialogDescription>
          </DialogHeader>
          <form className="flex flex-col gap-3" onSubmit={e => { e.preventDefault(); create() }}>
            <input
              aria-label="Chart name"
              className={FIELD}
              value={name}
              maxLength={80}
              placeholder="Chart name"
              onChange={e => setName(e.target.value)}
              autoFocus
            />
            <Button type="submit" disabled={busy || !name.trim()}>{busy ? 'Creating…' : 'Create'}</Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!doomed} onOpenChange={open => { if (!open) setDoomed(null) }}>
        <DialogContent className="w-[calc(100%-2rem)] sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete “{doomed?.name}”?</DialogTitle>
            <DialogDescription>Its measurements are deleted too. This cannot be undone.</DialogDescription>
          </DialogHeader>
          <div className="flex gap-3">
            <Button variant="outline" type="button" onClick={() => setDoomed(null)}>Keep it</Button>
            <Button type="button" className="flex-1" onClick={() => doomed && remove(doomed)}>Delete</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
