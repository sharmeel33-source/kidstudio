/** The chart's warnings: what must be fixed before approving, and what to check. */
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react'
import type { Issue } from './validate'

export default function IssuesPanel({ issues, onPick }: { issues: Issue[]; onPick: (issue: Issue) => void }) {
  const fix = issues.filter(i => i.blocks)
  const check = issues.filter(i => !i.blocks)

  if (!issues.length) {
    return (
      <p className="flex items-center gap-2 rounded-xl bg-accent-soft p-3 text-sm text-text">
        <CheckCircle2 size={18} className="text-success" /> No warnings: every value is filled in and steady.
      </p>
    )
  }

  const list = (items: Issue[], icon: React.ReactNode) => (
    <ul className="flex flex-col gap-1">
      {items.map(issue => (
        <li key={issue.id}>
          <button
            type="button"
            onClick={() => onPick(issue)}
            className="flex min-h-[44px] w-full items-start gap-2 rounded-lg px-2 py-2 text-left text-sm text-text hover:bg-surface-muted"
          >
            {icon}
            <span>{issue.message}</span>
          </button>
        </li>
      ))}
    </ul>
  )

  return (
    <div className="flex flex-col gap-3">
      {fix.length > 0 && (
        <section className="flex flex-col gap-1">
          <h3 className="text-sm font-semibold text-text">To fix before approving ({fix.length})</h3>
          {list(fix, <XCircle size={18} className="mt-0.5 shrink-0 text-danger" aria-label="Fix" />)}
        </section>
      )}
      {check.length > 0 && (
        <section className="flex flex-col gap-1">
          <h3 className="text-sm font-semibold text-text">To check ({check.length})</h3>
          {list(check, <AlertTriangle size={18} className="mt-0.5 shrink-0 text-warning" aria-label="Check" />)}
        </section>
      )}
      <p className="text-xs text-text-muted">
        Rules of thumb, not your factory’s. Checks may be ticked as seen when approving (coming next).
      </p>
    </div>
  )
}
