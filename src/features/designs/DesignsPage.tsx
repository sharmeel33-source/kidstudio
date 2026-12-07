import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Ruler, Shirt } from 'lucide-react'
import { toast } from 'sonner'
import PageHeader from '@/components/PageHeader'
import EmptyState from '@/components/EmptyState'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { dbErrorMessage } from '@/lib/dbErrors'
import DesignCard from './DesignCard'
import { deleteDesign, useDesigns } from './designStore'
import type { DesignRow } from './placement/schema'

const GRID = 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4'

export default function DesignsPage() {
  const { designs, loading, error, unreadable, refetch } = useDesigns()
  const [doomed, setDoomed] = useState<DesignRow | null>(null)

  async function confirmDelete() {
    if (!doomed) return
    try {
      await deleteDesign(doomed.id)
      toast.success('Design deleted.')
      refetch()
    } catch (err) {
      toast.error(dbErrorMessage(err, 'Could not delete the design.'))
    }
    setDoomed(null)
  }

  const newDesign = (
    <Button asChild>
      <Link to="/designs/new"><Plus size={16} /> New design</Link>
    </Button>
  )

  return (
    <>
      <PageHeader title="My Designs" subtitle="Your saved shirts." action={newDesign} />

      <Link
        to="/standards"
        className="mb-6 inline-flex min-h-[44px] items-center gap-2 rounded-full border border-border bg-surface px-4 text-sm text-text"
      >
        <Ruler size={16} className="text-accent" /> Logo placement standards
      </Link>

      {unreadable > 0 && (
        <p className="mb-4 rounded-xl bg-accent-soft px-4 py-3 text-sm text-text">
          {unreadable} saved design(s) could not be read and are not shown.
        </p>
      )}

      {loading ? (
        <div className={GRID}>
          {[1, 2, 3, 4].map(i => <div key={i} className="aspect-[4/5] animate-pulse rounded-[14px] bg-surface-muted" />)}
        </div>
      ) : error ? (
        <EmptyState
          icon={Shirt}
          title="Could not load designs"
          description={error}
          action={<Button type="button" onClick={refetch}>Try again</Button>}
        />
      ) : designs.length === 0 ? (
        <EmptyState
          icon={Shirt}
          title="No designs yet"
          description="Choose a fabric, add your logo and save your first shirt."
          action={newDesign}
        />
      ) : (
        <div className={GRID}>
          {designs.map(design => (
            <DesignCard key={design.id} design={design} onDelete={() => setDoomed(design)} />
          ))}
        </div>
      )}

      <Dialog open={doomed !== null} onOpenChange={open => { if (!open) setDoomed(null) }}>
        <DialogContent className="w-[calc(100%-2rem)] sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete this design?</DialogTitle>
            <DialogDescription>
              “{doomed?.name}” will be removed. Your fabrics and logos are kept.
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-3">
            <Button variant="outline" type="button" onClick={() => setDoomed(null)}>Cancel</Button>
            <Button type="button" className="flex-1" onClick={confirmDelete}>Delete</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
