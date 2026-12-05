import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  description: string
  action?: React.ReactNode
  className?: string
}

export default function EmptyState({ icon: Icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center gap-4 py-16 px-6 rounded-[14px] border border-dashed',
        className
      )}
      style={{ borderColor: 'var(--color-beige)', backgroundColor: 'var(--color-surface-muted)' }}
    >
      <div
        className="flex items-center justify-center w-14 h-14 rounded-full"
        style={{ backgroundColor: 'var(--color-accent-soft)' }}
      >
        <Icon size={24} style={{ color: 'var(--color-accent)' }} strokeWidth={1.5} />
      </div>
      <div className="flex flex-col gap-1 max-w-xs">
        <p
          style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}
          className="text-base font-semibold"
        >
          {title}
        </p>
        <p
          style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}
          className="text-sm leading-relaxed"
        >
          {description}
        </p>
      </div>
      {action && <div className="mt-1">{action}</div>}
    </div>
  )
}
