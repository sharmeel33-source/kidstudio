import { cn } from '@/lib/utils'

interface PageHeaderProps {
  title: string
  subtitle?: string
  action?: React.ReactNode
  className?: string
}

export default function PageHeader({ title, subtitle, action, className }: PageHeaderProps) {
  return (
    <div className={cn('flex items-start justify-between gap-4 mb-8', className)}>
      <div className="flex flex-col gap-1">
        <h1
          style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}
          className="text-2xl sm:text-3xl font-semibold leading-tight"
        >
          {title}
        </h1>
        {subtitle && (
          <p
            style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}
            className="text-sm sm:text-base"
          >
            {subtitle}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}
