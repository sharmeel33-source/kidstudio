import { useState } from 'react'
import { CheckCircle2 } from 'lucide-react'
import PageHeader from '@/components/PageHeader'
import ShirtViewer from '@/features/viewer3d/ShirtViewer'
import { useFabrics } from '@/features/fabrics/useFabrics'
import type { FabricWithUrl } from '@/types/database'

export default function DesignsPage() {
  const { fabrics, loading } = useFabrics()
  const [selected, setSelected] = useState<FabricWithUrl | null>(null)

  // Auto-select first fabric once loaded
  const activeFabric = selected ?? (fabrics.length > 0 ? fabrics[0] : null)

  return (
    <div className="flex flex-col h-full gap-0">
      <PageHeader
        title="Design studio"
        subtitle="Choose a fabric to see it on your shirt."
      />

      {/* ── Main layout: viewer + fabric picker ───────────────────────── */}
      <div className="flex flex-col md:flex-row gap-4 flex-1 min-h-0 px-4 pb-4 md:px-6 md:pb-6">

        {/* 3D Viewer */}
        <ShirtViewer
          fabric={activeFabric}
          className="flex-1 min-h-[55vw] md:min-h-0"
        />

        {/* Fabric picker panel */}
        <div className="md:w-56 flex flex-col gap-3">
          <h2 className="text-sm font-medium"
            style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text)' }}>
            Fabrics
          </h2>

          {loading && (
            <div className="flex flex-col gap-2">
              {[1, 2, 3].map(i => (
                <div key={i} className="h-14 rounded-xl animate-pulse"
                  style={{ backgroundColor: 'var(--color-surface-muted)' }} />
              ))}
            </div>
          )}

          {!loading && fabrics.length === 0 && (
            <p className="text-xs" style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}>
              No fabrics yet. Upload one in the Fabrics tab.
            </p>
          )}

          {!loading && fabrics.length > 0 && (
            <div className="flex flex-row md:flex-col gap-2 overflow-x-auto md:overflow-x-visible pb-1 md:pb-0">
              {fabrics.map(f => (
                <FabricChip
                  key={f.id}
                  fabric={f}
                  active={activeFabric?.id === f.id}
                  onSelect={() => setSelected(f)}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Fabric chip (thumbnail + name) ────────────────────────────────────────────

function FabricChip({
  fabric, active, onSelect,
}: { fabric: FabricWithUrl; active: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className="flex items-center gap-2.5 p-2 rounded-xl border transition-colors text-left shrink-0 md:shrink"
      style={{
        borderColor: active ? 'var(--color-accent)' : 'var(--color-border)',
        backgroundColor: active ? 'var(--color-accent-soft)' : 'var(--color-surface)',
        fontFamily: 'var(--font-sans)',
        minWidth: '10rem',
      }}>

      {/* Thumbnail */}
      <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0"
        style={{ backgroundColor: 'var(--color-surface-muted)' }}>
        {fabric.imageUrl && (
          <img src={fabric.imageUrl} alt={fabric.name}
            className="w-full h-full object-cover" />
        )}
      </div>

      {/* Name + repeat info */}
      <div className="flex-1 min-w-0">
        <p className="text-xs font-medium truncate"
          style={{ color: 'var(--color-text)' }}>
          {fabric.name}
        </p>
        {(fabric.repeat_width_cm || fabric.repeat_height_cm) && (
          <p className="text-xs truncate"
            style={{ color: 'var(--color-text-muted)' }}>
            {fabric.repeat_width_cm ?? '—'} × {fabric.repeat_height_cm ?? '—'} cm
          </p>
        )}
      </div>

      {active && (
        <CheckCircle2 size={14} style={{ color: 'var(--color-accent)', flexShrink: 0 }} />
      )}
    </button>
  )
}
