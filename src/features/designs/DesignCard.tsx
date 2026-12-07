import { Link } from 'react-router-dom'
import { Shirt, Trash2 } from 'lucide-react'
import type { DesignRow } from './placement/schema'

export default function DesignCard({ design, onDelete }: { design: DesignRow; onDelete?: () => void }) {
  const logos = design.placements.length
  return (
    <div className="relative overflow-hidden rounded-[14px] border border-border bg-surface shadow-sm">
      <Link to={`/designs/${design.id}`} className="block">
        <div className="flex aspect-square items-center justify-center bg-surface-muted">
          {design.thumbnail
            ? <img src={design.thumbnail} alt="" className="h-full w-full object-cover" />
            : <Shirt size={40} strokeWidth={1.25} className="text-text-muted" />}
        </div>
        <div className="p-3">
          <p className="truncate font-heading text-sm font-semibold text-text">{design.name}</p>
          <p className="text-xs text-text-muted">
            {logos === 1 ? '1 logo' : `${logos} logos`} · {new Date(design.updated_at).toLocaleDateString()}
          </p>
        </div>
      </Link>
      {onDelete && (
        <button
          type="button"
          onClick={onDelete}
          aria-label={`Delete ${design.name}`}
          className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-full bg-surface/90 text-text-muted shadow-sm hover:text-danger"
        >
          <Trash2 size={16} />
        </button>
      )}
    </div>
  )
}
