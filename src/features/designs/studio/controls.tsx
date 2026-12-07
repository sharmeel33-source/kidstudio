import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="font-sans text-xs font-semibold uppercase tracking-widest text-text-muted">{children}</h2>
  )
}

export function Pill({
  active, onClick, children,
}: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'min-h-[44px] min-w-[44px] rounded-full border px-4 text-sm font-medium text-text transition-colors',
        active ? 'border-accent bg-accent-soft' : 'border-border bg-surface',
      )}
    >
      {children}
    </button>
  )
}

export function Slider({
  label, value, display, min, max, step, onChange,
}: {
  label: string
  value: number
  display: string
  min: number
  max: number
  step: number
  onChange: (value: number) => void
}) {
  return (
    <label className="flex flex-col">
      <span className="flex justify-between text-sm text-text">
        <span className="font-medium">{label}</span>
        <span className="text-text-muted">{display}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={e => onChange(Number(e.target.value))}
        className="h-11 w-full cursor-pointer accent-accent"
      />
    </label>
  )
}
