/**
 * How a fabric's pattern looks, in a few words ("small navy gingham check").
 * Saved with the fabric, so the AI looks at each fabric picture only once.
 */
import { z } from 'zod'
import { savePatternDescription } from '@/features/fabrics/fabricStore'
import type { FabricWithUrl } from '@/types/database'
import { aiImage, askAdvisor } from './ai'
import { cleanPattern } from './claims'
import { loadImage } from './pictures'

// keyed by picture: a new picture means a new look
const known = new Map<string, string>()

/** The saved words for this fabric picture, if any. */
export const savedPattern = (fabric: FabricWithUrl): string | null =>
  fabric.pattern_description ?? known.get(fabric.storage_path) ?? null

/** Keeps words found by the fabric advisor, unless the fabric already has some. */
export async function rememberPattern(fabric: FabricWithUrl, words: string | null): Promise<void> {
  const clean = cleanPattern(words)
  if (fabric.is_plain || !clean || savedPattern(fabric)) return
  known.set(fabric.storage_path, clean)
  // the words are a nice extra: failing to save them changes nothing else
  await savePatternDescription(fabric.id, clean).catch(() => undefined)
}

const THUMBNAIL = 256

/**
 * The saved words, or one AI look at a small thumbnail when there are none.
 * Null for plain fabrics, and when the AI cannot answer.
 */
export async function patternWords(fabric: FabricWithUrl): Promise<string | null> {
  if (fabric.is_plain) return null
  const saved = savedPattern(fabric)
  if (saved || !fabric.imageUrl) return saved
  const picture = await loadImage(fabric.imageUrl)
  const reply = await askAdvisor(
    'pattern',
    // changes when the fabric picture does
    { picture: fabric.storage_path.split('/').pop()!.split('-')[0] },
    [aiImage(picture, picture.naturalWidth, picture.naturalHeight, THUMBNAIL)],
    z.object({ pattern: z.string() }),
  )
  if (!reply.ok) return null
  await rememberPattern(fabric, reply.result.pattern)
  return savedPattern(fabric)
}
