import { Pencil, Trash2 } from 'lucide-react'
import type { FabricWithUrl } from '@/types/database'
import { describeScale } from './describeScale'

interface FabricCardProps {
  fabric: FabricWithUrl
  onOpen: () => void
  onEdit: () => void
  onDelete: () => void
}

export default function FabricCard({ fabric, onOpen, onEdit, onDelete }: FabricCardProps) {
  return (
    <div
      className="rounded-[14px] border overflow-hidden"
      style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
    >
      <button type="button" onClick={onOpen} className="block w-full text-left cursor-pointer">
        <div className="aspect-square overflow-hidden bg-[var(--color-surface-muted)]">
          {fabric.imageUrl ? (
            <img src={fabric.imageUrl} alt={fabric.name} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full animate-pulse" />
          )}
        </div>
        <div className="px-3 pt-3">
          <p className="text-sm font-medium truncate" style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text)' }}>
            {fabric.name}
          </p>
          <p className="text-xs mt-0.5" style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}>
            {describeScale(fabric)}
          </p>
        </div>
      </button>

      <div className="flex justify-end px-1 pb-1" style={{ color: 'var(--color-text-muted)' }}>
        <button type="button" onClick={onEdit} aria-label={`Edit ${fabric.name}`}
          className="w-11 h-11 rounded-full flex items-center justify-center cursor-pointer hover:bg-[var(--color-surface-muted)]">
          <Pencil size={16} />
        </button>
        <button type="button" onClick={onDelete} aria-label={`Delete ${fabric.name}`}
          className="w-11 h-11 rounded-full flex items-center justify-center cursor-pointer hover:bg-[var(--color-surface-muted)]">
          <Trash2 size={16} />
        </button>
      </div>
    </div>
  )
}
