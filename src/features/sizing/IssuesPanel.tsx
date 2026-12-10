/** The chart's warnings: what must be fixed before approving, and what to tick as seen. */
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react'
import type { Issue } from './validate'

interface Props {
  issues: Issue[]
  onPick: (issue: Issue) => void
  /** null = ticks cannot be changed (approved) */
  ticks: { isTicked: (issue: Issue) => boolean; onTick: (issue: Issue, seen: boolean) => void } | null
}

export default function IssuesPanel({ issues, onPick, ticks }: Props) {
  const fix = issues.filter(i => i.blocks)
  const check = issues.filter(i => !i.blocks)

  if (!issues.length) {
    return (
      <p className="flex items-center gap-2 rounded-xl bg-accent-soft p-3 text-sm text-text">
        <CheckCircle2 size={18} className="text-success" /> No warnings: every value is filled in and steady.
      </p>
    )
  }

  const item = (issue: Issue, icon: React.ReactNode) => (
    <li key={issue.id} className="flex items-start gap-1">
      <button
        type="button"
        onClick={() => onPick(issue)}
        className="flex min-h-[44px] flex-1 items-start gap-2 rounded-lg px-2 py-2 text-left text-sm text-text hover:bg-surface-muted"
      >
        {icon}
        <span className={ticks?.isTicked(issue) ? 'text-text-muted' : undefined}>{issue.message}</span>
      </button>
      {!issue.blocks && ticks && (
        <label className="flex min-h-[44px] shrink-0 cursor-pointer items-center gap-2 px-2 text-xs text-text-muted">
          <input
            type="checkbox"
            className="h-5 w-5 accent-[var(--color-accent)]"
            checked={ticks.isTicked(issue)}
            onChange={e => ticks.onTick(issue, e.target.checked)}
          />
          Seen
        </label>
      )}
    </li>
  )

  const unticked = ticks ? check.filter(i => !ticks.isTicked(i)).length : check.length

  return (
    <div className="flex flex-col gap-3">
      {fix.length > 0 && (
        <section className="flex flex-col gap-1">
          <h3 className="text-sm font-semibold text-text">To fix before approving ({fix.length})</h3>
          <ul className="flex flex-col gap-1">
            {fix.map(i => item(i, <XCircle size={18} className="mt-0.5 shrink-0 text-danger" aria-label="Fix" />))}
          </ul>
        </section>
      )}
      {check.length > 0 && (
        <section className="flex flex-col gap-1">
          <h3 className="text-sm font-semibold text-text">
            To check ({check.length}{ticks ? `, ${unticked} not yet ticked as seen` : ''})
          </h3>
          <ul className="flex flex-col gap-1">
            {check.map(i => item(i, <AlertTriangle size={18} className="mt-0.5 shrink-0 text-warning" aria-label="Check" />))}
          </ul>
        </section>
      )}
      <p className="text-xs text-text-muted">
        Rules of thumb, not your factory’s. Each “to check” warning must be ticked as seen before approving; if
        its values change, it must be ticked again.
      </p>
    </div>
  )
}
