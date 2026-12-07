import { Trash2, Wand2 } from 'lucide-react'
import type { LogoWithUrl } from '@/types/database'

interface LogoCardProps {
  logo: LogoWithUrl
  onDelete: (id: string, originalPath: string, processedPath: string | null) => void
  onRemoveBg: (logo: LogoWithUrl) => void
}

export default function LogoCard({ logo, onDelete, onRemoveBg }: LogoCardProps) {
  const displayUrl = logo.processedUrl ?? logo.originalUrl

  return (
    <div
      className="rounded-[14px] border overflow-hidden group relative flex flex-col"
      style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
    >
      {/* Logo preview — checkerboard bg shows transparency */}
      <div
        className="aspect-square flex items-center justify-center p-4"
        style={{
          backgroundImage:
            'repeating-conic-gradient(#e9dfd0 0% 25%, #f4eee5 0% 50%)',
          backgroundSize: '20px 20px',
        }}
      >
        {displayUrl ? (
          <img
            src={displayUrl}
            alt={logo.name}
            className="max-w-full max-h-full object-contain"
          />
        ) : (
          <span style={{ color: 'var(--color-text-muted)', fontFamily: 'var(--font-sans)' }} className="text-xs">
            Loading…
          </span>
        )}
      </div>

      {/* Info + actions */}
      <div className="px-3 py-2.5 flex items-center gap-2">
        <div className="flex-1 min-w-0">
          <p
            className="text-sm font-medium truncate"
            style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text)' }}
          >
            {logo.name}
          </p>
          <p
            className="text-xs"
            style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}
          >
            {logo.processed_path ? 'Background removed' : 'Original'}
          </p>
        </div>

        {/* Remove BG button */}
        <button
          type="button"
          onClick={() => onRemoveBg(logo)}
          className="shrink-0 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
          style={{ backgroundColor: 'var(--color-accent-soft)', color: 'var(--color-accent)' }}
          title="Remove background"
        >
          <Wand2 size={14} />
        </button>
      </div>

      {/* Delete button (hover) */}
      <button
        type="button"
        onClick={() => onDelete(logo.id, logo.original_path, logo.processed_path)}
        className="absolute top-2 right-2 w-8 h-8 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
        style={{ backgroundColor: 'rgba(180,83,60,0.9)', color: 'white' }}
        title="Delete logo"
      >
        <Trash2 size={14} />
      </button>
    </div>
  )
}
