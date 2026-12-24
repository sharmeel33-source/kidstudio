/**
 * Lengths in cm and inches. Everything is stored in cm; inches are only for
 * showing and typing. Pure functions.
 */
export const UNITS = ['cm', 'inch'] as const
export type Unit = (typeof UNITS)[number]

/** Exact, by definition. */
export const CM_PER_INCH = 2.54

const FRACTIONS: Record<string, number> = {
  '⅛': 1 / 8, '¼': 1 / 4, '⅜': 3 / 8, '½': 1 / 2, '⅝': 5 / 8, '¾': 3 / 4, '⅞': 7 / 8,
}
const FRACTION_SIGNS = Object.entries(FRACTIONS)

/**
 * A typed length, in cm. Empty → null (never 0). Inches may have fractions:
 * "12 1/2", "12½", "12.5", '12½"'. A comma works as a decimal point.
 * Returns 'invalid' for anything that is not a plain positive length.
 */
export function parseLength(text: string, unit: Unit): number | null | 'invalid' {
  let rest = text.trim().replace(/(?:cm|inch(?:es)?|in|["″])$/i, '').trim().replace(',', '.')
  if (!rest) return null

  let value = 0
  const sign = FRACTION_SIGNS.find(([symbol]) => rest.endsWith(symbol))
  if (sign) {
    value += sign[1]
    rest = rest.slice(0, -sign[0].length).trim()
  }
  const slash = rest.match(/^(?:(\d+(?:\.\d+)?)[\s-]+)?(\d+)\/(\d+)$/)
  if (slash) {
    if (sign || Number(slash[3]) === 0) return 'invalid'
    value += Number(slash[1] ?? 0) + Number(slash[2]) / Number(slash[3])
  } else if (rest) {
    if (!/^\d+(?:\.\d+)?$/.test(rest)) return 'invalid'
    value += Number(rest)
  } else if (!sign) {
    return 'invalid'
  }
  if (!(value > 0)) return 'invalid'
  return unit === 'inch' ? value * CM_PER_INCH : value
}

/** Rounds a stored cm value so tiny float errors never show (0.01 mm). */
export const tidyCm = (cm: number) => Math.round(cm * 10000) / 10000

/** A cm value for showing: 0.1 cm, or the nearest ⅛ inch ("12½"). */
export function formatLength(cm: number, unit: Unit): string {
  if (unit === 'cm') return String(Math.round(cm * 10) / 10)
  const eighths = Math.round((cm / CM_PER_INCH) * 8)
  const whole = Math.floor(eighths / 8)
  const part = eighths % 8
  const symbol = part ? FRACTION_SIGNS.find(([, v]) => Math.abs(v - part / 8) < 1e-9)![0] : ''
  return whole ? `${whole}${symbol}` : symbol || '0'
}

/**
 * Text for a PDF. The PDF's built-in fonts have no ⅛ ⅜ ⅝ ⅞ or minus sign (they print as
 * "[" "\\" "]" "^", which would be WRONG numbers), so these become plain "1/8" and "-".
 */
export function pdfSafe(text: string): string {
  return text
    .replace(/(\d)([⅛⅜⅝⅞])/g, (_, whole: string, sign: string) => `${whole} ${EIGHTHS[sign]}`)
    .replace(/[⅛⅜⅝⅞]/g, sign => EIGHTHS[sign])
    .replace(/−/g, '-')
}
const EIGHTHS: Record<string, string> = { '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8' }

/** "+1.5" / "−⅝" for a step between sizes. */
export function formatStep(cm: number, unit: Unit): string {
  const text = formatLength(Math.abs(cm), unit)
  return cm < 0 ? `−${text}` : `+${text}`
}

/**
 * A typed step between sizes, in cm: may be 0 or negative ("+1", "-½", "0").
 * Empty → null.
 */
export function parseStep(text: string, unit: Unit): number | null | 'invalid' {
  const trimmed = text.trim().replace(/^−/, '-')
  if (!trimmed) return null
  const negative = trimmed.startsWith('-')
  const rest = trimmed.replace(/^[+-]\s*/, '')
  if (/^0+(?:[.,]0*)?$/.test(rest)) return 0
  const value = parseLength(rest, unit)
  if (value === null) return 'invalid'
  return value === 'invalid' ? value : negative ? -value : value
}
