/**
 * Posting to the business's Instagram (client side). The post itself is made by the Edge Function
 * (`ai-advisor`, actions `ig_status` and `ig_post`) with a token that lives only in Supabase secrets.
 * Owner only, square pictures only (Instagram's feed rules), and every post needs a confirming tap.
 *
 * NEEDS the function redeployed AND the secret IG_ACCESS_TOKEN set (see supabase/INSTAGRAM-SETUP.md);
 * shown only when VITE_ENABLE_INSTAGRAM=yes.
 */
import { z } from 'zod'
import { supabase } from '@/lib/supabase'

export const INSTAGRAM_ENABLED = import.meta.env.VITE_ENABLE_INSTAGRAM === 'yes'

const replySchema = z.object({
  ok: z.boolean(),
  code: z.string().optional(),
  message: z.string().optional(),
  connected: z.boolean().optional(),
  username: z.string().optional(),
  id: z.string().optional(),
})

export const INSTAGRAM_MESSAGES: Record<string, string> = {
  not_set_up: 'Instagram is not connected yet. Follow the setup steps, then check again.',
  owner_only: 'Only the owner of the business can post to Instagram.',
  signed_out: 'Please sign in again.',
  failed: 'The post could not be made. Nothing was posted.',
}

export type InstagramStatus = { connected: false } | { connected: true; username: string }

/** Is Instagram connected? (`null` when the function could not be asked.) */
export async function instagramStatus(): Promise<{ ok: true; status: InstagramStatus } | { ok: false; message: string }> {
  try {
    const { data, error } = await supabase.functions.invoke('ai-advisor', { body: { action: 'ig_status' } })
    if (error) return { ok: false, message: (error as { context?: { status?: number } }).context?.status === 404 ? INSTAGRAM_MESSAGES.not_set_up : INSTAGRAM_MESSAGES.failed }
    const reply = replySchema.parse(data)
    if (!reply.ok) return { ok: false, message: reply.message ?? INSTAGRAM_MESSAGES[reply.code ?? 'failed'] ?? INSTAGRAM_MESSAGES.failed }
    return { ok: true, status: reply.connected ? { connected: true, username: reply.username ?? '' } : { connected: false } }
  } catch {
    return { ok: false, message: INSTAGRAM_MESSAGES.failed }
  }
}

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
    reader.onerror = () => reject(new Error('The picture could not be read.'))
    reader.readAsDataURL(blob)
  })
}

/** Posts a JPEG and its caption. Call it only after the person has tapped a clear "Yes, post now". */
export async function postToInstagram(picture: Blob, caption: string): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    const image = await toBase64(picture)
    const { data, error } = await supabase.functions.invoke('ai-advisor', { body: { action: 'ig_post', confirm: true, image, caption } })
    if (error) return { ok: false, message: INSTAGRAM_MESSAGES.failed }
    const reply = replySchema.parse(data)
    if (!reply.ok) return { ok: false, message: reply.message ?? INSTAGRAM_MESSAGES[reply.code ?? 'failed'] ?? INSTAGRAM_MESSAGES.failed }
    return { ok: true }
  } catch {
    return { ok: false, message: INSTAGRAM_MESSAGES.failed }
  }
}
