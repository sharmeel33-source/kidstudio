import { useState } from 'react'
import { Layers, Plus } from 'lucide-react'
import PageHeader from '@/components/PageHeader'
import EmptyState from '@/components/EmptyState'
import { Button } from '@/components/ui/button'
import { useFabrics } from './useFabrics'
import FabricCard from './FabricCard'
import FabricUploadModal from './FabricUploadModal'

export default function FabricsPage() {
  const { fabrics, loading, refetch, deleteFabric } = useFabrics()
  const [modalOpen, setModalOpen] = useState(false)

  return (
    <>
      <PageHeader
        title="Fabrics"
        subtitle="Upload and manage your fabric swatches."
        action={
          <Button size="sm" onClick={() => setModalOpen(true)} type="button" className="gap-1.5">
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
      ) : fabrics.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="No fabrics yet"
          description="Upload a photo of your fabric swatch to get started. The pattern repeat size is used for real-world scale in the 3D viewer."
          action={
            <Button size="sm" onClick={() => setModalOpen(true)} type="button">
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
              onDelete={deleteFabric}
            />
          ))}
        </div>
      )}

      <FabricUploadModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onUploaded={refetch}
      />
    </>
  )
}
