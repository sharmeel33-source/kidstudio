/**
 * AI model picture (client side): a child wearing the design, drawn by Google's Gemini image model through the
 * ai-advisor function. It is an AI picture, not a photo of the real shirt, so it is always labelled and the person
 * must look at it before using it. Who is shown comes from a fixed list.
 *
 * NEEDS the function redeployed with `action: 'model'` and a Gemini key whose project has image quota;
 * shown only when VITE_ENABLE_AI_MODEL=yes. Without quota Google answers 429 and the app says the AI is resting.
 */
import { z } from 'zod'
import { supabase } from '@/lib/supabase'

export const MODELS = {
  boy4: { label: 'Boy, about 4' },
  boy7: { label: 'Boy, about 7' },
  boy10: { label: 'Boy, about 10' },
} as const
export type ModelId = keyof typeof MODELS

export const AI_MODEL_ENABLED = import.meta.env.VITE_ENABLE_AI_MODEL === 'yes'

export const modelReplySchema = z.object({
  ok: z.boolean(),
  code: z.string().optional(),
  image: z.object({ mime_type: z.enum(['image/png', 'image/jpeg']), data: z.string().min(100) }).optional(),
})

export const MODEL_MESSAGES: Record<string, string> = {
  not_set_up: 'The AI model picture is not set up yet. Use your own photo or the design picture.',
  limit: 'The AI is resting until tomorrow. Try again then.',
  resting: 'The AI picture allowance is used up for now (or not included in the free plan). Try again later or use your own photo.',
  busy: 'The AI is busy right now. Try again in a minute.',
  signed_out: 'Please sign in again to use the AI.',
  failed: 'The AI could not make the picture. Try again, or use your own photo.',
}

/** The model picture as a data URL, or the reason there is none. `design` is the saved preview (a JPEG data URL). */
export async function requestModelPicture(design: string, who: ModelId): Promise<{ ok: true; url: string } | { ok: false; message: string }> {
  const fail = (code = 'failed') => ({ ok: false as const, message: MODEL_MESSAGES[code] ?? MODEL_MESSAGES.failed })
  const match = /^data:(image\/(?:jpeg|png));base64,(.+)$/.exec(design)
  if (!match) return fail()
  try {
    const { data, error } = await supabase.functions.invoke('ai-advisor', {
      body: { action: 'model', who, images: [{ mime_type: match[1], data: match[2] }] },
    })
    if (error) return fail((error as { context?: { status?: number } }).context?.status === 404 ? 'not_set_up' : 'failed')
    const reply = modelReplySchema.parse(data)
    if (!reply.ok || !reply.image) return fail(reply.code)
    return { ok: true, url: `data:${reply.image.mime_type};base64,${reply.image.data}` }
  } catch {
    return fail()
  }
}

/** Opens Instagram after the picture is saved and the caption copied (phones with no share sheet for pictures). */
export const INSTAGRAM_APP = 'instagram://app'
export const INSTAGRAM_WEB = 'https://www.instagram.com/'
