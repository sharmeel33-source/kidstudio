import { Link } from 'react-router-dom'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { LogoWithUrl } from '@/types/database'

interface Props {
  open: boolean
  logos: LogoWithUrl[]
  loading: boolean
  onClose: () => void
  onPick: (logo: LogoWithUrl) => void
}

export default function LogoPickerDialog({ open, logos, loading, onClose, onPick }: Props) {
  return (
    <Dialog open={open} onOpenChange={o => { if (!o) onClose() }}>
      <DialogContent className="w-[calc(100%-2rem)] sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Choose a logo</DialogTitle>
          <DialogDescription>From your logo library.</DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="grid grid-cols-3 gap-3">
            {[1, 2, 3].map(i => <div key={i} className="aspect-square animate-pulse rounded-xl bg-surface-muted" />)}
          </div>
        ) : logos.length === 0 ? (
          <p className="text-sm text-text-muted">
            No logos yet. <Link to="/logos" className="text-accent underline">Upload one</Link> first.
          </p>
        ) : (
          <div className="grid grid-cols-3 gap-3">
            {logos.map(logo => (
              <button
                key={logo.id}
                type="button"
                onClick={() => onPick(logo)}
                className="flex flex-col gap-1 rounded-xl border border-border p-2 hover:border-accent"
              >
                <span className="flex aspect-square items-center justify-center rounded-lg bg-surface-muted p-2">
                  <img src={logo.processedUrl ?? logo.originalUrl ?? ''} alt="" className="max-h-full max-w-full object-contain" />
                </span>
                <span className="truncate text-xs text-text">{logo.name}</span>
              </button>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
