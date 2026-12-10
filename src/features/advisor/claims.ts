/**
 * Keeps AI-written shop text to what the design's data says. Pure functions.
 *
 * A sentence or hashtag is dropped if it makes a claim the data does not support:
 * numbers (sizes, ages, prices, percentages), measurements, prices, certifications,
 * fibres, or how the cloth feels or behaves. A word is allowed after all when it
 * appears in the facts we sent (the brand, the fabric's composition, its pattern).
 *
 * KEEP IN STEP with the copy in supabase/functions/ai-advisor/index.ts.
 */

/** Words (or word starts) that make a claim. */
const CLAIMS: RegExp[] = [
  // sizes, ages, prices, measurements
  /^sizes?$/, /^siz(?:ed|ing)$/, /^ages?$/, /^aged$/, /^years?$/, /^yrs?$/, /^months?$/, /^toddlers?$/,
  /^teens?$/, /^price/, /^cost/, /^cheap/, /^sale$/, /^discount/, /^offers?$/, /^rs$/, /^inr$/, /^usd$/,
  /^rupees?$/, /^dollars?$/, /^inch/, /^cm$/, /^mm$/, /^centimet/, /^millimet/, /^gsm$/,
  // certifications, origin and promises
  /^organic/, /^certif/, /^oeko/, /^gots$/, /^bci$/, /^eco/, /^sustainab/, /^ethical/, /^recycl/,
  /^natural/, /^vegan$/, /^toxic/, /^non-toxic/, /^chemical/, /^safe/, /^hypoallergenic/, /^award/,
  /^guarantee/, /^warrant/, /^handmade$/, /^hand-made$/, /^imported$/, /^genuine$/, /^authentic$/,
  // fibres and cloth names
  /^cotton/, /^linen/, /^polyester/, /^poly$/, /^viscose/, /^rayon/, /^silk/, /^wool/, /^bamboo/,
  /^modal$/, /^lyocell/, /^tencel/, /^denim/, /^chambray/, /^oxford/, /^poplin/, /^twill/, /^flannel/,
  /^seersucker/, /^elastane/, /^spandex/, /^lycra/, /^nylon/, /^blend/, /^jersey/, /^knit/, /^woven$/,
  // how the cloth feels or behaves
  /^soft/, /^breathab/, /^lightweight/, /^light-weight/, /^heavyweight/, /^airy$/, /^cool$/,
  /^cooling$/, /^warm/, /^stretch/, /^durab/, /^long-lasting/, /^wrinkle/, /^crease/, /^easy-care/,
  /^non-iron/, /^iron/, /^wash/, /^shrink/, /^fade/, /^colou?rfast/, /^absorb/, /^moisture/,
  /^sweat/, /^silky/, /^smooth/, /^crisp/, /^comfort/, /^gentle/, /^skin/, /^itch/, /^cosy$/,
  /^cozy$/, /^snug$/, /^stain/, /^quick-dry/, /^thermal/,
]

/** Phrases that make a claim even though each word is harmless. */
const CLAIM_PHRASES = [/\bmade in\b/i, /\beasy care\b/i, /\bfair trade\b/i, /\bquick dry/i, /\bhigh quality\b/i]

const MONEY = /[$€£₹¥%]/

const wordsOf = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []

/** Every word in the facts we sent: these may be repeated. */
export function allowedWords(facts: unknown): Set<string> {
  const found = new Set<string>()
  const walk = (value: unknown): void => {
    if (typeof value === 'string') wordsOf(value).forEach(word => found.add(word))
    else if (Array.isArray(value)) value.forEach(walk)
    else if (value && typeof value === 'object') Object.values(value).forEach(walk)
  }
  walk(facts)
  return found
}

function claimWord(word: string, allowed: Set<string>): boolean {
  if (allowed.has(word)) return false
  return /\d/.test(word) || CLAIMS.some(claim => claim.test(word))
}

/** True if the sentence says only what the facts support. */
export function supported(sentence: string, allowed: Set<string>): boolean {
  if (MONEY.test(sentence.replace(/\d+%/g, m => (allowed.has(m.slice(0, -1)) ? '' : m)))) return false
  if (CLAIM_PHRASES.some(phrase => phrase.test(sentence))) return false
  return !wordsOf(sentence).some(word => claimWord(word, allowed))
}

/** The text without any sentence that makes an unsupported claim. */
export function withoutClaims(text: string, allowed: Set<string>): string {
  return text
    .split(/(?<=[.!?])\s+/)
    .map(sentence => sentence.trim())
    .filter(sentence => sentence && supported(sentence, allowed))
    .join(' ')
}

/** Hashtag words run together, so claims are looked for inside them as well. */
const HASHTAG_CLAIMS = [
  'size', 'price', 'sale', 'discount', 'organic', 'certified', 'eco', 'sustainab', 'recycl', 'natural',
  'cotton', 'linen', 'polyester', 'viscose', 'rayon', 'silk', 'wool', 'bamboo', 'denim', 'oxford',
  'poplin', 'twill', 'flannel', 'soft', 'breathab', 'lightweight', 'stretch', 'durab', 'wrinkle',
  'easycare', 'noniron', 'comfort', 'handmade', 'madein', 'quality',
]

/** Clean hashtags: "#word", lower case, letters and numbers only, at most 8. */
export function cleanHashtags(tags: unknown, allowed: Set<string>): string[] {
  if (!Array.isArray(tags)) return []
  const kept = new Set<string>()
  const joined = [...allowed].join(' ')
  for (const tag of tags) {
    if (typeof tag !== 'string') continue
    const word = tag.trim().replace(/^#/, '').toLowerCase()
    if (!/^[a-z][a-z0-9]{1,29}$/.test(word)) continue
    if (/\d/.test(word) && !allowed.has(word)) continue
    if (HASHTAG_CLAIMS.some(claim => word.includes(claim) && !joined.includes(claim))) continue
    kept.add(`#${word}`)
  }
  return [...kept].slice(0, 8)
}

/**
 * A short pattern description for a fabric ("small navy-and-white gingham
 * check"), or null if it is unusable or claims anything beyond the look.
 */
export function cleanPattern(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const text = value.trim().replace(/[.!]+$/, '').replace(/\s+/g, ' ')
  if (!text || text.length > 80 || wordsOf(text).length > 10) return null
  return supported(text, new Set()) ? text.charAt(0).toLowerCase() + text.slice(1) : null
}
