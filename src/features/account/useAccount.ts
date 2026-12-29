import { createContext, useContext } from 'react'
import type { AccountStatus } from './api'

export interface Account {
  /** null = not known yet */
  status: AccountStatus | null
  failed: boolean
  isAdmin: boolean
  /** the server has answered whether this is the admin */
  adminChecked: boolean
  /** new requests waiting (admin only) */
  pending: number
  refresh: () => Promise<void>
}

export const AccountContext = createContext<Account | null>(null)

export function useAccount(): Account {
  const account = useContext(AccountContext)
  if (!account) throw new Error('useAccount must be used inside <AccountProvider>')
  return account
}
