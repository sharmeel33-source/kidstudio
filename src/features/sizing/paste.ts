/**
 * Cells pasted from a spreadsheet (Excel, Google Sheets, Numbers) turned into
 * suggestions for the chart. Pure functions. Nothing fills the chart until the
 * user confirms; a cell that cannot be read stays empty.
 */
import { parseLength, type Unit } from '@/lib/units'
import type { Point, Size } from './schema'

/** Rows of cells. Spreadsheets copy as tab-separated text; commas and semicolons also work. */
export function pastedGrid(text: string): string[][] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n').filter(line => line.trim())
  const separator = lines.some(line => line.includes('\t')) ? '\t'
    : lines.some(line => line.includes(';')) ? ';' : ','
  return lines.map(line => line.split(separator).map(cell => cell.trim()))
}

const normal = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}½¾]+/gu, ' ').trim()

export interface PastedRow {
  /** the row's name as pasted */
  label: string
  /** the point it seems to be; null = the user must choose */
  pointId: string | null
  /** sizeId → cm, null for an empty cell, 'invalid' for one that is not a length */
  values: Record<string, number | null | 'invalid'>
}

export interface PasteResult {
  rows: PastedRow[]
  /** column → sizeId it was matched to (by name, or else by position) */
  columns: (string | null)[]
  /** true if the first row named the sizes */
  hadHeader: boolean
  /** columns that did not fit any size */
  extraColumns: number
}

/** The point whose name best matches a pasted row name, or null. */
export function matchPoint(label: string, points: Point[]): string | null {
  const name = normal(label)
  if (!name) return null
  const exact = points.find(p => normal(p.label) === name)
  if (exact) return exact.id
  const close = points.filter(p => normal(p.label).startsWith(name) || name.startsWith(normal(p.label)))
  return close.length === 1 ? close[0].id : null
}

/**
 * Reads a pasted block: an optional first row of size names, then one row per
 * measurement point with its name first. Sizes are matched by name, or else in order.
 */
export function readPaste(text: string, points: Point[], sizes: Size[], unit: Unit): PasteResult {
  const grid = pastedGrid(text)
  if (!grid.length) return { rows: [], columns: [], hadHeader: false, extraColumns: 0 }

  const sizeNames = sizes.map(s => normal(s.label))
  const first = grid[0].slice(1)
  const hadHeader = first.some(cell => cell && sizeNames.includes(normal(cell)))
    || (first.length > 0 && first.every(cell => parseLength(cell, unit) === 'invalid' || !cell))

  const width = Math.max(...grid.map(row => row.length - 1), 0)
  const used = new Set<string>()
  const columns: (string | null)[] = Array.from({ length: width }, (_, c) => {
    const byName = hadHeader ? sizes.find(s => normal(s.label) === normal(first[c] ?? '') && !used.has(s.id)) : undefined
    const size = byName ?? (hadHeader && first[c] ? undefined : sizes[c])
    if (!size || used.has(size.id)) return null
    used.add(size.id)
    return size.id
  })

  const rows = grid.slice(hadHeader ? 1 : 0).map(row => {
    const values: PastedRow['values'] = {}
    row.slice(1).forEach((cell, c) => {
      const sizeId = columns[c]
      if (sizeId) values[sizeId] = parseLength(cell, unit)
    })
    return { label: row[0], pointId: matchPoint(row[0], points), values }
  })
  return { rows, columns, hadHeader, extraColumns: columns.filter(c => c === null).length }
}
