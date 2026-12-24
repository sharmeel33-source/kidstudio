/**
 * AI backgrounds (client side). The AI draws ONLY the scene behind the garment: the
 * garment is the real cut-out of the design's own preview (`cutout.ts`), so it is
 * never redrawn or altered. Scenes are chosen from a fixed list: the words that go
 * to the image model live in the Edge Function, so the app cannot send free text.
 *
 * NEEDS the ai-advisor function to support `action: 'background'` (not deployed yet),
 * and is shown only when VITE_ENABLE_AI_BACKGROUND=yes.
 */
import { z } from 'zod'
import { supabase } from '@/lib/supabase'

export const SCENES = {
  nursery: { label: 'Soft nursery wall' },
  meadow: { label: 'Sunny meadow' },
  wood: { label: 'Light wood table' },
  studio: { label: 'Pastel studio' },
} as const
export type SceneId = keyof typeof SCENES

export const AI_BACKGROUND_ENABLED = import.meta.env.VITE_ENABLE_AI_BACKGROUND === 'yes'

export const backgroundReplySchema = z.object({
  ok: z.boolean(),
  code: z.string().optional(),
  /** a PNG or JPEG picture, base64 */
  image: z.object({ mime_type: z.enum(['image/png', 'image/jpeg']), data: z.string().min(100) }).optional(),
})

export const BACKGROUND_MESSAGES: Record<string, string> = {
  not_set_up: 'AI backgrounds are not set up yet. Use one of the built-in backgrounds.',
  limit: 'The AI is resting until tomorrow. Use a built-in background.',
  resting: 'The AI is resting until tomorrow. Use a built-in background.',
  busy: 'The AI is busy right now. Try again in a minute, or use a built-in background.',
  signed_out: 'Please sign in again to use the AI.',
  failed: 'The AI could not make a background. Use a built-in one.',
}

/** The background as a data URL, or the reason it is not available. */
export async function requestBackground(scene: SceneId): Promise<{ ok: true; url: string } | { ok: false; message: string }> {
  const fail = (code = 'failed') => ({ ok: false as const, message: BACKGROUND_MESSAGES[code] ?? BACKGROUND_MESSAGES.failed })
  try {
    const { data, error } = await supabase.functions.invoke('ai-advisor', { body: { action: 'background', scene } })
    if (error) return fail((error as { context?: { status?: number } }).context?.status === 404 ? 'not_set_up' : 'failed')
    const reply = backgroundReplySchema.parse(data)
    if (!reply.ok || !reply.image) return fail(reply.code)
    return { ok: true, url: `data:${reply.image.mime_type};base64,${reply.image.data}` }
  } catch {
    return fail()
  }
}
