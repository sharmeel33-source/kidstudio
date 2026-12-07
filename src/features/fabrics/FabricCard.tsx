import { Trash2 } from 'lucide-react'
import type { FabricWithUrl } from '@/types/database'

interface FabricCardProps {
  fabric: FabricWithUrl
  onDelete: (id: string, path: string) => void
}

export default function FabricCard({ fabric, onDelete }: FabricCardProps) {
  return (
    <div
      className="rounded-[14px] border overflow-hidden group relative"
      style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
    >
      {/* Swatch image */}
      <div className="aspect-square overflow-hidden bg-[var(--color-surface-muted)]">
        {fabric.imageUrl ? (
          <img
            src={fabric.imageUrl}
            alt={fabric.name}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <span style={{ color: 'var(--color-text-muted)', fontFamily: 'var(--font-sans)' }} className="text-xs">
              Loading…
            </span>
          </div>
        )}
      </div>

      {/* Info */}
      <div className="px-3 py-3">
        <p
          className="text-sm font-medium truncate"
          style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text)' }}
        >
          {fabric.name}
        </p>
        {(fabric.repeat_width_cm || fabric.repeat_height_cm) && (
          <p
            className="text-xs mt-0.5"
            style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}
          >
            {fabric.repeat_width_cm ?? '?'} × {fabric.repeat_height_cm ?? '?'} cm repeat
          </p>
        )}
      </div>

      {/* Delete button (appears on hover) */}
      <button
        type="button"
        onClick={() => onDelete(fabric.id, fabric.storage_path)}
        className="absolute top-2 right-2 w-8 h-8 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
        style={{ backgroundColor: 'rgba(180,83,60,0.9)', color: 'white' }}
        title="Delete fabric"
      >
        <Trash2 size={14} />
      </button>
    </div>
  )
}
