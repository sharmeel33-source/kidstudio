import { useState } from 'react'
import { Layers, Plus } from 'lucide-react'
import PageHeader from '@/components/PageHeader'
import EmptyState from '@/components/EmptyState'
import LoadError from '@/components/LoadError'
import { Button } from '@/components/ui/button'
import { useFabrics } from './useFabrics'
import FabricCard from './FabricCard'
import FabricEditor from './editor/FabricEditor'
import FabricDetailsDialog from './FabricDetailsDialog'
import type { FabricWithUrl } from '@/types/database'

export default function FabricsPage() {
  const { fabrics, loading, failed, refetch, deleteFabric, patchFabric } = useFabrics()
  /** null = closed; fabric null = adding a new one */
  const [editing, setEditing] = useState<{ fabric: FabricWithUrl | null } | null>(null)
  const [viewing, setViewing] = useState<FabricWithUrl | null>(null)
  const addFabric = () => setEditing({ fabric: null })

  return (
    <>
      <PageHeader
        title="Fabrics"
        subtitle="Upload and manage your fabric swatches."
        action={
          <Button size="sm" onClick={addFabric} type="button" className="gap-1.5">
            <Plus size={16} /> Upload fabric
          </Button>
        }
      />

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <div
              key={i}
              className="rounded-[14px] border animate-pulse"
              style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface-muted)', aspectRatio: '1' }}
            />
          ))}
        </div>
      ) : failed ? (
        <LoadError what="your fabrics" onRetry={refetch} />
      ) : fabrics.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="No fabrics yet"
          description="Upload a photo of your fabric swatch to get started. The pattern repeat size is used for real-world scale in the 3D viewer."
          action={
            <Button size="sm" onClick={addFabric} type="button">
              Upload your first fabric
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {fabrics.map(fabric => (
            <FabricCard
              key={fabric.id}
              fabric={fabric}
              onOpen={() => setViewing(fabric)}
              onEdit={() => setEditing({ fabric })}
              onDelete={() => {
                if (window.confirm(`Delete "${fabric.name}"? This cannot be undone.`)) deleteFabric(fabric)
              }}
            />
          ))}
        </div>
      )}

      {viewing && (
        <FabricDetailsDialog
          key={viewing.id}
          fabric={viewing}
          fabrics={fabrics}
          onOpenFabric={setViewing}
          onDetailsSaved={changes => {
            patchFabric(viewing.id, changes)
            setViewing(current => current && { ...current, ...changes })
          }}
          onClose={() => setViewing(null)}
          onEdit={() => { setViewing(null); setEditing({ fabric: viewing }) }}
        />
      )}
      {editing && (
        <FabricEditor fabric={editing.fabric} onClose={() => setEditing(null)} onSaved={refetch} />
      )}
    </>
  )
}
