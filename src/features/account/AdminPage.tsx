import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import PageHeader from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { decide, fetchAccounts, setClient, type Account, type AccountList, type AccountStatus, type Decision } from './api'
import { useAccount } from './useAccount'

const TABS: { status: AccountStatus; label: string }[] = [
  { status: 'pending', label: 'Pending' },
  { status: 'approved', label: 'Approved' },
  { status: 'declined', label: 'Declined' },
]

const ACTIONS: Record<AccountStatus, { decision: Decision; label: string; outline?: boolean; confirm?: string }[]> = {
  pending: [
    { decision: 'approve', label: 'Approve' },
    { decision: 'decline', label: 'Decline', outline: true, confirm: 'Decline this request?' },
  ],
  approved: [{ decision: 'remove', label: 'Remove access', outline: true, confirm: 'Remove access? Their data is kept.' }],
  declined: [{ decision: 'approve', label: 'Approve' }],
}

const LOG_TEXT: Record<string, string> = {
  existing: 'kept approved (existing account)', client_on: 'marked as client', client_off: 'unmarked as client',
}

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export default function AdminPage() {
  const { isAdmin, adminChecked, refresh } = useAccount()
  const [data, setData] = useState<AccountList | null>(null)
  const [error, setError] = useState(false)
  const [tab, setTab] = useState<AccountStatus>('pending')
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setData(await fetchAccounts())
      setError(false)
    } catch {
      setError(true)
    }
  }, [])

  useEffect(() => { if (isAdmin) void load() }, [isAdmin, load])

  async function act(account: Account, decision: Decision, question?: string) {
    if (question && !window.confirm(`${question}\n\n${account.email}`)) return
    setBusy(account.user_id)
    try {
      const result = await decide(account.user_id, decision)
      if (result.changed && !result.emailed) toast.warning('Saved, but the email to them could not be sent. Please tell them yourself.')
      else toast.success(result.changed ? 'Saved. They have been emailed.' : 'Nothing to change.')
    } catch {
      toast.error('That did not work. Refresh the list and try again.')
    } finally {
      await Promise.all([load(), refresh()])
      setBusy(null)
    }
  }

  async function toggleClient(account: Account) {
    setBusy(account.user_id)
    try {
      await setClient(account.user_id, !account.is_client)
      toast.success(account.is_client ? 'No longer the client.' : 'Marked as the client.')
    } catch {
      toast.error('That did not work. Refresh the list and try again.')
    } finally {
      await load()
      setBusy(null)
    }
  }

  // the server refuses everyone else; this only avoids showing an empty admin screen
  if (!adminChecked) return <p className="text-sm text-text-muted" role="status">Loading…</p>
  if (!isAdmin) return <PageHeader title="Page not found" subtitle="There is nothing here." />

  const shown = data?.accounts.filter(a => a.status === tab) ?? []
  return (
    <>
      <PageHeader title="Accounts" subtitle="Who may use KIDSTUDIO" />

      <div role="tablist" aria-label="Accounts by status" className="grid grid-cols-3 gap-2 mb-4">
        {TABS.map(t => (
          <Button key={t.status} type="button" role="tab" aria-selected={tab === t.status}
            variant={tab === t.status ? 'default' : 'outline'} className="min-h-11" onClick={() => setTab(t.status)}>
            {t.label}{data ? ` (${data.accounts.filter(a => a.status === t.status).length})` : ''}
          </Button>
        ))}
      </div>

      {error && (
        <p role="alert" className="text-sm mb-4" style={{ color: 'var(--color-danger)' }}>
          Could not load the accounts. <button type="button" className="underline min-h-11 px-1" onClick={() => void load()}>Try again</button>
        </p>
      )}
      {!data && !error && <p className="text-sm text-text-muted" role="status">Loading…</p>}
      {data && !shown.length && <p className="text-sm text-text-muted">No {tab} accounts.</p>}

      <ul className="flex flex-col gap-3">
        {shown.map(account => (
          <li key={account.user_id} className="rounded-[14px] border p-4 flex flex-col sm:flex-row sm:items-center gap-3"
            style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-text break-all">{account.email}</p>
              <p className="text-xs text-text-muted">
                Asked {when(account.requested_at)}{account.decided_at ? ` · decided ${when(account.decided_at)}` : ''}
              </p>
            </div>
            {account.status === 'approved' && (
              <button type="button" role="switch" aria-checked={account.is_client} disabled={busy !== null}
                onClick={() => void toggleClient(account)}
                className="min-h-11 flex items-center justify-between gap-3 text-sm text-text cursor-pointer disabled:opacity-50">
                <span>Client</span>
                <span aria-hidden className="relative h-6 w-11 shrink-0 rounded-full"
                  style={{ backgroundColor: account.is_client ? 'var(--color-accent)' : 'var(--color-border)' }}>
                  <span className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow"
                    style={{ left: account.is_client ? '1.375rem' : '0.125rem' }} />
                </span>
              </button>
            )}
            <div className="flex gap-2">
              {ACTIONS[account.status].map(a => (
                <Button key={a.decision} type="button" variant={a.outline ? 'outline' : 'default'} className="min-h-11 flex-1 sm:flex-none"
                  disabled={busy !== null} onClick={() => void act(account, a.decision, a.confirm)}>
                  {a.label}
                </Button>
              ))}
            </div>
          </li>
        ))}
      </ul>

      {!!data?.log.length && (
        <section className="mt-10" aria-labelledby="log-heading">
          <h2 id="log-heading" className="text-xs font-semibold uppercase tracking-widest mb-3 text-text-muted">History</h2>
          <ul className="text-xs text-text-muted flex flex-col gap-2">
            {data.log.map((entry, i) => (
              <li key={i} className="break-all">
                {when(entry.at)}: {entry.user_email} {LOG_TEXT[entry.action] ?? entry.action}
                {entry.admin_email ? ` by ${entry.admin_email}` : ''}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
