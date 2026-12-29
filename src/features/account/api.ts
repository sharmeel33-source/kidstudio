/** Talking to the accounts Edge Function. The server decides everything; this only shows it. */
import { z } from 'zod'
import { supabase } from '@/lib/supabase'

export const statusSchema = z.enum(['pending', 'approved', 'declined'])
export type AccountStatus = z.infer<typeof statusSchema>

const meSchema = z.object({ ok: z.literal(true), status: statusSchema, isAdmin: z.boolean(), pending: z.number().optional() })

const listSchema = z.object({
  ok: z.literal(true),
  accounts: z.array(z.object({
    user_id: z.string(), email: z.string(), status: statusSchema, is_client: z.boolean(),
    requested_at: z.string(), decided_at: z.string().nullable(),
  })),
  log: z.array(z.object({ user_email: z.string().nullable(), action: z.string(), admin_email: z.string().nullable(), at: z.string() })),
})
export type AccountList = z.infer<typeof listSchema>
export type Account = AccountList['accounts'][number]
export type Decision = 'approve' | 'decline' | 'remove'

const invoke = async (body: object) => {
  const { data, error } = await supabase.functions.invoke('accounts', { body })
  if (error) throw error
  return data as unknown
}

/** Also sends the admin the "new request" email, the first time for a pending account. */
export const fetchMe = async () => meSchema.parse(await invoke({ action: 'me' }))
export const fetchAccounts = async () => listSchema.parse(await invoke({ action: 'list' }))
export const setClient = async (userId: string, isClient: boolean) =>
  z.object({ ok: z.literal(true), changed: z.boolean() }).parse(await invoke({ action: 'client', userId, isClient }))
export const decide = async (userId: string, decision: Decision) =>
  z.object({ ok: z.literal(true), changed: z.boolean(), emailed: z.boolean() })
    .parse(await invoke({ action: 'decide', userId, decision }))
