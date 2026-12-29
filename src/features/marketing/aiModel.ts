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
import { tightShirtPicture } from './cutout'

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
  flagged: 'The AI\'s safety check blocked that picture (it sometimes does this by mistake). Try again, or pick a different age.',
  busy: 'The AI is busy right now. Try again in a minute.',
  signed_out: 'Please sign in again to use the AI.',
  person: 'That picture may show a person, so no AI picture was made. Use the design picture of the shirt only.',
  check_failed: 'The picture could not be checked for people, so no AI picture was made. Try again in a minute.',
  failed: 'The AI could not make the picture. Try again, or use your own photo.',
}

/** Both pictures are shrunk to 504 px: the Cloudflare model only takes pictures smaller than 512 px. */
const SIDE = 504

/** The fabric picture repeated twice across and down on one square, so the AI sees the pattern repeat and its size. */
function tiledFabric(cloth: HTMLImageElement): HTMLCanvasElement {
  const scale = Math.min(SIDE / 2 / cloth.naturalWidth, SIDE / 2 / cloth.naturalHeight)
  const [tw, th] = [Math.round(cloth.naturalWidth * scale), Math.round(cloth.naturalHeight * scale)]
  const canvas = document.createElement('canvas')
  canvas.width = tw * 2
  canvas.height = th * 2
  const ctx = canvas.getContext('2d')!
  for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) ctx.drawImage(cloth, x * tw, y * th, tw, th)
  return canvas
}

/**
 * What the AI is given, to copy the shirt as exactly as it can: the saved design picture cropped close around the shirt,
 * and (when there is one) the fabric's picture repeated 2 x 2.
 */
export async function modelInputs(design: string, fabricUrl: string | null): Promise<AiImage[]> {
  const shirt = await tightShirtPicture(design)
  const [sw, sh] = shirt instanceof HTMLCanvasElement ? [shirt.width, shirt.height] : [shirt.naturalWidth, shirt.naturalHeight]
  const pictures = [aiImage(shirt, sw, sh, SIDE)]
  if (fabricUrl) {
    try {
      const cloth = tiledFabric(await loadImage(fabricUrl))
      pictures.push(aiImage(cloth, cloth.width, cloth.height, SIDE))
    } catch { /* without the fabric picture the AI only has the design picture */ }
  }
  return pictures
}

/** The model picture as a data URL, or the reason there is none. */
/** The backdrop of the AI picture. The AI draws it, so a new choice means a new picture. */
export const MODEL_BACKDROPS = {
  studio: { label: 'Studio white' },
  warm: { label: 'Warm beige' },
  dark: { label: 'Dark charcoal' },
} as const
export type ModelBackdrop = keyof typeof MODEL_BACKDROPS

/** `pattern` is the fabric's saved few words about how it looks (for example "small navy-and-white gingham check"). */
export async function requestModelPicture(pictures: AiImage[], who: ModelId, pattern: string | null = null, backdrop: ModelBackdrop = 'studio'): Promise<{ ok: true; url: string } | { ok: false; message: string }> {
  const fail = (code = 'failed') => ({ ok: false as const, message: MODEL_MESSAGES[code] ?? MODEL_MESSAGES.failed })
  if (!pictures.length) return fail()
  try {
    const { data, error } = await supabase.functions.invoke('ai-advisor', { body: { action: 'model', who, backdrop, images: pictures, ...(pattern && { pattern }) } })
    if (error) return fail((error as { context?: { status?: number } }).context?.status === 404 ? 'not_set_up' : 'failed')
    const reply = modelReplySchema.parse(data)
    if (!reply.ok || !reply.image) return fail(reply.code)
    return { ok: true, url: `data:${reply.image.mime_type};base64,${reply.image.data}` }
  } catch {
    return fail()
  }
}
