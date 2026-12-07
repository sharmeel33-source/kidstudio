/** Talking to the ai-advisor Edge Function, and keeping its words safe to show. */
import { z } from 'zod'
import { supabase } from '@/lib/supabase'

const replySchema = z.object({
  ok: z.boolean(),
  code: z.string().optional(),
  result: z.unknown().optional(),
})

export const AI_MESSAGES: Record<string, string> = {
  not_set_up: 'The AI is not set up yet, so these suggestions come from the built-in checks only.',
  limit: 'Today’s free AI limit is used up. These suggestions come from the built-in checks. Try again tomorrow.',
  busy: 'The AI is busy right now. These suggestions come from the built-in checks. Try again in a minute.',
  signed_out: 'Please sign in again to use the AI.',
  failed: 'The AI could not answer. These suggestions come from the built-in checks.',
}

export interface AiImage { mime_type: 'image/jpeg' | 'image/png'; data: string }

export type AiReply<T> = { ok: true; result: T } | { ok: false; message: string }

export async function askAdvisor<T>(
  kind: string,
  facts: object,
  images: AiImage[],
  result: z.ZodType<T>,
): Promise<AiReply<T>> {
  const fail = (code = 'failed') => ({ ok: false as const, message: AI_MESSAGES[code] ?? AI_MESSAGES.failed })
  try {
    const { data, error } = await supabase.functions.invoke('ai-advisor', { body: { kind, facts, images } })
    if (error) {
      const status = (error as { context?: { status?: number } }).context?.status
      return fail(status === 404 ? 'not_set_up' : status === 401 ? 'signed_out' : 'failed')
    }
    const reply = replySchema.parse(data)
    if (!reply.ok) return fail(reply.code)
    return { ok: true, result: result.parse(reply.result) }
  } catch {
    return fail()
  }
}

const MEASUREMENT = /\b(?:cm|mm|inch(?:es)?|centimet(?:re|er)s?|millimet(?:re|er)s?)\b|\d\s*(?:cm|mm|["″])/i

/**
 * The AI must never give measurements, so any sentence that mentions a length
 * is dropped before the text is shown.
 */
export function withoutMeasurements(text: string): string {
  return text
    .split(/(?<=[.!?])\s+/)
    .filter(sentence => !MEASUREMENT.test(sentence))
    .join(' ')
    .trim()
}

/** A smaller copy of a picture, as the text form the function expects. */
export function aiImage(
  source: CanvasImageSource,
  width: number,
  height: number,
  mime_type: AiImage['mime_type'],
  side = 512,
): AiImage {
  const scale = Math.min(1, side / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height)
  return { mime_type, data: canvas.toDataURL(mime_type, 0.85).split(',')[1] }
}

const CONSENT_KEY = 'kidstudio.ai-consent'

export const hasAiConsent = () => {
  try { return localStorage.getItem(CONSENT_KEY) === 'yes' } catch { return false }
}

export const giveAiConsent = () => {
  try { localStorage.setItem(CONSENT_KEY, 'yes') } catch { /* private mode: ask again next time */ }
}
