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

export interface AiImage { mime_type: 'image/jpeg'; data: string }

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

/** True if the picture's visible parts are mostly light. */
function isLight(canvas: HTMLCanvasElement): boolean {
  const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
  let light = 0
  let weight = 0
  for (let i = 0; i < data.length; i += 4) {
    light += (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) * data[i + 3]
    weight += data[i + 3]
  }
  return weight > 0 && light / weight > 140
}

/**
 * A small JPEG copy of a picture, as the text form the function expects.
 * JPEG has no see-through areas, so a logo gets a plain backing that contrasts
 * with it.
 */
export function aiImage(source: CanvasImageSource, width: number, height: number, side = 512): AiImage {
  const scale = Math.min(1, side / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.drawImage(source, 0, 0, canvas.width, canvas.height)
  const backing = isLight(canvas) ? 'rgb(60, 60, 60)' : 'rgb(255, 255, 255)'
  context.globalCompositeOperation = 'destination-over' // paint behind the picture
  context.fillStyle = backing
  context.fillRect(0, 0, canvas.width, canvas.height)
  return { mime_type: 'image/jpeg', data: canvas.toDataURL('image/jpeg', 0.8).split(',')[1] }
}

// the number goes up when who receives the pictures changes, so we ask again
const CONSENT_KEY = 'kidstudio.ai-consent.2'

export const hasAiConsent = () => {
  try { return localStorage.getItem(CONSENT_KEY) === 'yes' } catch { return false }
}

export const giveAiConsent = () => {
  try { localStorage.setItem(CONSENT_KEY, 'yes') } catch { /* private mode: ask again next time */ }
}
