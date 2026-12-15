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

/** The saved words for this fabric picture, if any; the newest change wins. */
export const savedPattern = (fabric: FabricWithUrl): string | null =>
  known.get(fabric.storage_path) ?? fabric.pattern_description ?? null

async function store(fabric: FabricWithUrl, words: string): Promise<void> {
  await savePatternDescription(fabric.id, words)
  known.set(fabric.storage_path, words)
}

/**
 * Saves words typed by hand. They must describe only the look (colours, motif,
 * layout): fibre, feel and number words would let descriptions make claims.
 * Returns false if the words cannot be used.
 */
export async function setPatternByHand(fabric: FabricWithUrl, words: string): Promise<boolean> {
  const clean = cleanPattern(words)
  if (!clean) return false
  await store(fabric, clean)
  return true
}

/** Keeps words found by the fabric advisor, unless the fabric already has some. */
export async function rememberPattern(fabric: FabricWithUrl, words: string | null): Promise<void> {
  const clean = cleanPattern(words)
  if (fabric.is_plain || !clean || savedPattern(fabric)) return
  known.set(fabric.storage_path, clean)
  // the words are a nice extra: failing to save them changes nothing else
  await savePatternDescription(fabric.id, clean).catch(() => undefined)
}

const THUMBNAIL = 256

async function askPattern(fabric: FabricWithUrl, fresh: boolean) {
  const picture = await loadImage(fabric.imageUrl!)
  return askAdvisor(
    'pattern',
    // changes when the fabric picture does
    { picture: fabric.storage_path.split('/').pop()!.split('-')[0] },
    [aiImage(picture, picture.naturalWidth, picture.naturalHeight, THUMBNAIL)],
    z.object({ pattern: z.string() }),
    { fresh },
  )
}

/**
 * A fresh AI look at the fabric, replacing the saved words.
 * Returns the new words, or a message saying why there are none.
 */
export async function refreshPattern(fabric: FabricWithUrl): Promise<{ words: string } | { message: string }> {
  if (!fabric.imageUrl) return { message: 'The fabric picture could not be loaded.' }
  const reply = await askPattern(fabric, true)
  if (!reply.ok) {
    return {
      message: reply.code === 'limit' || reply.code === 'resting'
        ? 'The AI is resting until tomorrow. Type the words yourself for now.'
        : 'The AI could not look at the fabric right now. Try again later, or type the words yourself.',
    }
  }
  const clean = cleanPattern(reply.result.pattern)
  if (!clean) return { message: 'The AI’s words described more than the look. Try again, or type them yourself.' }
  await store(fabric, clean)
  return { words: clean }
}

/**
 * The saved words, or one AI look at a small thumbnail when there are none.
 * Null for plain fabrics, and when the AI cannot answer.
 */
export async function patternWords(fabric: FabricWithUrl): Promise<string | null> {
  if (fabric.is_plain) return null
  const saved = savedPattern(fabric)
  if (saved || !fabric.imageUrl) return saved
  const reply = await askPattern(fabric, false)
  if (!reply.ok) return null
  await rememberPattern(fabric, reply.result.pattern)
  return savedPattern(fabric)
}
