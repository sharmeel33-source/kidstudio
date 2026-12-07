import type { ReactNode } from 'react'
import { Minus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'

export const inputClass = 'w-full h-11 px-3 rounded-xl border outline-none focus:border-[var(--color-accent)]'

export const inputStyle = {
  fontFamily: 'var(--font-sans)',
  color: 'var(--color-text)',
  backgroundColor: 'var(--color-surface)',
  borderColor: 'var(--color-border)',
  fontSize: '1rem',
}

export function Hint({ children }: { children: ReactNode }) {
  return (
    <p className="text-sm" style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}>
      {children}
    </p>
  )
}

export function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 flex-1 min-w-0 text-sm font-medium"
      style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text)' }}>
      {label}
      {children}
      {error && <span className="text-xs" style={{ color: 'var(--color-danger)' }}>{error}</span>}
    </label>
  )
}

export function Stepper({ label, value, onLess, onMore }: {
  label: string; value?: ReactNode; onLess: () => void; onMore: () => void
}) {
  return (
    <div className="flex items-center justify-between gap-2" style={{ fontFamily: 'var(--font-sans)' }}>
      <span className="text-sm" style={{ color: 'var(--color-text)' }}>{label}</span>
      <div className="flex items-center gap-2">
        <Button type="button" variant="outline" size="icon" aria-label={`${label}: less`} onClick={onLess}>
          <Minus size={16} />
        </Button>
        {value !== undefined && (
          <span className="w-8 text-center text-sm font-semibold" style={{ color: 'var(--color-text)' }}>
            {value}
          </span>
        )}
        <Button type="button" variant="outline" size="icon" aria-label={`${label}: more`} onClick={onMore}>
          <Plus size={16} />
        </Button>
      </div>
    </div>
  )
}

export function Check({ label, checked, onChange }: {
  label: string; checked: boolean; onChange: (v: boolean) => void
}) {
  return (
    <label className="flex items-center gap-3 min-h-[44px] text-sm cursor-pointer"
      style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text)' }}>
      <input type="checkbox" className="w-5 h-5 accent-[var(--color-accent)]"
        checked={checked} onChange={e => onChange(e.target.checked)} />
      {label}
    </label>
  )
}

export function StepButtons({ onBack, onNext, nextLabel = 'Next', disabled }: {
  onBack: () => void; onNext?: () => void; nextLabel?: ReactNode; disabled?: boolean
}) {
  return (
    <div className="flex gap-3">
      <Button type="button" variant="outline" onClick={onBack}>Back</Button>
      <Button type={onNext ? 'button' : 'submit'} className="flex-1" onClick={onNext} disabled={disabled}>
        {nextLabel}
      </Button>
    </div>
  )
}
