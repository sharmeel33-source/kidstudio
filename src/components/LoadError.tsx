import { AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'

/** Shown when a list could not be loaded: says so plainly and offers a retry (never looks like an empty library). */
export default function LoadError({ what, detail, onRetry }: { what: string; detail?: string | null; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-[14px] border px-4 py-4"
      style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-accent-soft)' }}>
      <div className="flex items-start gap-2">
        <AlertCircle size={18} className="mt-0.5 shrink-0" style={{ color: 'var(--color-danger)' }} aria-hidden />
        <div>
          <p className="text-sm font-medium" style={{ color: 'var(--color-text)' }}>Could not load {what}.</p>
          <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
            Check your internet connection and try again. Nothing was lost.
          </p>
          {detail && /database needs updating/i.test(detail) && <p className="mt-1 text-xs" style={{ color: 'var(--color-text-muted)' }}>{detail}</p>}
        </div>
      </div>
      <Button type="button" size="sm" variant="outline" onClick={onRetry}>Try again</Button>
    </div>
  )
}
