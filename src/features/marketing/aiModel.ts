/**
 * AI model picture (client side): a child wearing the design, drawn by Google's Gemini image model through the
 * ai-advisor function. It is an AI picture, not a photo of the real shirt, so it is always labelled and the person
 * must look at it before using it. Who is shown comes from a fixed list.
 *
 * The function tries Google Gemini's image model first, then Cloudflare's FLUX.2 [klein] (free allowance), so one
 * running out does not stop the picture. The design picture AND a close-up of its fabric are sent, so the cloth is copied.
 * NEEDS the function redeployed with `action: 'model'`; shown only when VITE_ENABLE_AI_MODEL=yes.
 */
import { z } from 'zod'
import { supabase } from '@/lib/supabase'
import { aiImage, type AiImage } from '@/features/advisor/ai'
import { loadImage } from '@/features/advisor/pictures'

/** The ages offered for boys (the same list is in the function). */
export const MODEL_AGES = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14] as const
export const MODELS = Object.fromEntries(MODEL_AGES.map(age => [`boy${age}`, { label: `${age} years` }])) as Record<`boy${typeof MODEL_AGES[number]}`, { label: string }>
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
  resting: 'The free AI picture allowance is used up for now (both Google and Cloudflare). Try again tomorrow or use your own photo.',
  busy: 'The AI is busy right now. Try again in a minute.',
  signed_out: 'Please sign in again to use the AI.',
  failed: 'The AI could not make the picture. Try again, or use your own photo.',
}

/** Both pictures are shrunk to 504 px: the Cloudflare model only takes pictures smaller than 512 px. */
const SIDE = 504

/** The saved design preview and (when there is one) the fabric's picture, as small JPEGs for the function. */
export async function modelInputs(design: string, fabricUrl: string | null): Promise<AiImage[]> {
  const shirt = await loadImage(design)
  const pictures = [aiImage(shirt, shirt.naturalWidth, shirt.naturalHeight, SIDE)]
  if (fabricUrl) {
    try {
      const cloth = await loadImage(fabricUrl)
      pictures.push(aiImage(cloth, cloth.naturalWidth, cloth.naturalHeight, SIDE))
    } catch { /* without the fabric picture the AI only has the design picture */ }
  }
  return pictures
}

/** The model picture as a data URL, or the reason there is none. */
export async function requestModelPicture(pictures: AiImage[], who: ModelId): Promise<{ ok: true; url: string } | { ok: false; message: string }> {
  const fail = (code = 'failed') => ({ ok: false as const, message: MODEL_MESSAGES[code] ?? MODEL_MESSAGES.failed })
  if (!pictures.length) return fail()
  try {
    const { data, error } = await supabase.functions.invoke('ai-advisor', { body: { action: 'model', who, images: pictures } })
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
