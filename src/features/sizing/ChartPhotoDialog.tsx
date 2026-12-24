/** Read a size chart from a photo: pick, crop, (ask permission), read, CHECK, then fill. */
import { useRef, useState } from 'react'
import { Camera, Loader2, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { aiImage, askAdvisor, giveChartConsent, hasChartConsent } from '@/features/advisor/ai'
import CropStage from '@/features/fabrics/label/CropStage'
import { copyOf } from '@/features/fabrics/label/useLabelReader'
import type { Area } from '@/features/fabrics/label/label'
import { loadPhoto } from '@/features/fabrics/imageIO'
import { formatLength, type Unit } from '@/lib/units'
import {
  cellCm, chartAnswerSchema, FLAG_TEXT, flagCells, structureNotes, toPastedRows, toReading, type Reading,
} from './chartPhoto'
import type { PastedRow } from './paste'
import type { ChartContent } from './schema'

const MESSAGES: Record<string, string> = {
  not_set_up: 'The AI is not set up yet. Use “Paste from spreadsheet” or type the values.',
  limit: 'Today’s free AI limit is used up. Type the values, or try again tomorrow.',
  resting: 'The AI is resting until tomorrow. Type the values, or try again then.',
  busy: 'The AI is busy right now. Try again in a minute, or type the values.',
  signed_out: 'Please sign in again to use the AI.',
  failed: 'The chart could not be read. Try a straighter, sharper, closer photo, or type the values.',
}

/** Longest side sent: big enough for small print in a table. */
const SEND_SIDE = 2000
const WHOLE: Area = { left: 0, top: 0, right: 1, bottom: 1 }
const FIELD = 'h-11 rounded-xl border border-border bg-surface px-3 text-base text-text'

interface Props {
  chart: ChartContent
  onApply: (rows: PastedRow[], replace: boolean) => void
  onClose: () => void
}

type Step = 'pick' | 'crop' | 'consent' | 'reading' | 'check'

export default function ChartPhotoDialog({ chart, onApply, onClose }: Props) {
  const [step, setStep] = useState<Step>('pick')
  const [image, setImage] = useState<HTMLCanvasElement | null>(null)
  const [area, setArea] = useState<Area>(WHOLE)
  const [message, setMessage] = useState<string | null>(null)
  const [reading, setReading] = useState<Reading | null>(null)
  const [unit, setUnit] = useState<Unit | null>(null)
  const [seen, setSeen] = useState(false)
  const [replace, setReplace] = useState(false)
  const [picture, setPicture] = useState<string | null>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  async function choose(file: File | undefined) {
    if (!file) return
    setMessage(null)
    try {
      setImage((await loadPhoto(file, true)).canvas)
      setArea(WHOLE)
      setStep('crop')
    } catch (error) {
      setMessage((error as Error).message)
    }
  }

  async function read() {
    if (!image) return
    setStep('reading')
    setMessage(null)
    const cropped = copyOf(
      image,
      area.left * image.width, area.top * image.height,
      (area.right - area.left) * image.width, (area.bottom - area.top) * image.height,
      SEND_SIDE,
    )
    const sent = aiImage(cropped, cropped.width, cropped.height, SEND_SIDE)
    const reply = await askAdvisor('chart', { read: 'size chart' }, [sent], chartAnswerSchema)
    if (!reply.ok) {
      setMessage(MESSAGES[reply.code] ?? MESSAGES.failed)
      setStep('crop')
      return
    }
    const next = toReading(reply.result, chart)
    if (!next.rows.length) {
      setMessage('No measurements could be read from this photo. Try a closer, sharper picture of the table.')
      setStep('crop')
      return
    }
    setPicture(`data:${sent.mime_type};base64,${sent.data}`)
    setReading(next)
    setUnit(next.unit)
    setSeen(false)
    setStep('check')
  }

  const setCell = (row: number, column: number, text: string) => {
    setSeen(false)
    setReading(r => r && {
      ...r,
      rows: r.rows.map((x, i) => {
        if (i !== row) return x
        const cells = [...x.cells]
        while (cells.length <= column) cells.push('')
        cells[column] = text
        return { ...x, cells }
      }),
    })
  }
  const setPoint = (row: number, pointId: string | null) => {
    setSeen(false)
    setReading(r => r && { ...r, rows: r.rows.map((x, i) => (i === row ? { ...x, pointId } : x)) })
  }

  const flags = reading && unit ? flagCells(reading, chart, unit) : []
  const flagFor = (row: number, column: number) => flags.find(f => f.row === row && f.column === column)
  const columns = reading ? Math.max(reading.sizeNames.length, ...reading.rows.map(r => r.cells.length)) : 0
  const rows = reading && unit ? toPastedRows(reading, chart, unit) : []
  const canFill = !!unit && rows.length > 0 && (flags.length === 0 || seen)

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose() }}>
      <DialogContent className="flex max-h-[92dvh] w-[calc(100%-1rem)] flex-col gap-3 overflow-y-auto p-4 sm:max-w-3xl">
        <DialogHeader className="mb-0">
          <DialogTitle>Read a size chart from a photo</DialogTitle>
          <DialogDescription>
            The AI only copies what is printed. You check every number before anything goes into the chart,
            and the chart stays a draft.
          </DialogDescription>
        </DialogHeader>

        {message && <p className="rounded-xl bg-accent-soft px-3 py-2 text-sm text-text">{message}</p>}

        {step === 'pick' && (
          <div className="flex flex-col gap-2">
            <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="sr-only" onChange={e => choose(e.target.files?.[0])} />
            <input ref={fileRef} type="file" accept="image/*" className="sr-only" onChange={e => choose(e.target.files?.[0])} />
            <Button type="button" onClick={() => cameraRef.current?.click()}><Camera size={16} /> Take a photo</Button>
            <Button type="button" variant="outline" onClick={() => fileRef.current?.click()}><Upload size={16} /> Choose a picture</Button>
            <p className="text-sm text-text-muted">
              Lay the chart flat, in good light, and fill the photo with the table. Straight on works best.
            </p>
          </div>
        )}

        {step === 'crop' && image && (
          <>
            <p className="text-sm text-text-muted">Drag the corners so the box holds only the table. Leave out prices and phone numbers.</p>
            <CropStage image={image} area={area} onChange={setArea} />
            <Button type="button" onClick={() => (hasChartConsent() ? read() : setStep('consent'))}>Read this area</Button>
            <Button type="button" variant="outline" onClick={() => setStep('pick')}>Choose another photo</Button>
          </>
        )}

        {step === 'consent' && (
          <>
            <p className="text-sm text-text">
              Everything inside your crop is sent to Google’s AI (Gemini), or to Cloudflare’s AI if Google’s is busy.
              That can include a supplier’s name, prices or phone numbers. On the free service Google may use it to
              improve its products, and people there may see it. Cloudflare says it does not use it to train AI.
            </p>
            <Button type="button" onClick={() => { giveChartConsent(); read() }}>OK, read the chart</Button>
            <Button type="button" variant="outline" onClick={() => setStep('crop')}>Back to the crop</Button>
          </>
        )}

        {step === 'reading' && (
          <p className="flex items-center gap-2 py-6 text-sm text-text-muted"><Loader2 className="animate-spin" size={16} /> Reading the chart…</p>
        )}

        {step === 'check' && reading && (
          <>
            {picture && <img src={picture} alt="The part of your photo that was read" className="max-h-48 w-full rounded-xl border border-border object-contain" />}

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-text">The chart’s measurements are in</span>
              {(['cm', 'inch'] as const).map(u => (
                <button
                  key={u}
                  type="button"
                  className={`min-h-[44px] rounded-full border px-4 text-sm ${unit === u ? 'border-accent bg-accent-soft' : 'border-border bg-surface'}`}
                  onClick={() => { setUnit(u); setSeen(false) }}
                >
                  {u === 'cm' ? 'cm' : 'inches'}
                </button>
              ))}
              {!unit && <span className="text-sm text-danger">The photo does not say. Choose one: nothing is filled until you do.</span>}
            </div>

            {structureNotes(reading, chart).map(note => (
              <p key={note} className="rounded-xl bg-surface-muted px-3 py-2 text-sm text-text">{note}</p>
            ))}

            <p className="text-sm text-text-muted">
              Compare each row with your photo. Tap a value to correct it. Highlighted values are doubtful.
              Rows set to “Skip” are left out.
            </p>

            <div className="flex flex-col gap-3">
              {reading.rows.map((row, r) => (
                <div key={r} className="flex flex-col gap-2 rounded-xl border border-border p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-text">“{row.label || 'no name'}”</span>
                    <span className="text-sm text-text-muted">→</span>
                    <select
                      className={`${FIELD} sm:w-64`}
                      value={row.pointId ?? ''}
                      onChange={e => setPoint(r, e.target.value || null)}
                      aria-label={`Measurement for row ${row.label}`}
                    >
                      <option value="">Skip</option>
                      {chart.points.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
                    </select>
                  </div>
                  {row.pointId && (
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                      {Array.from({ length: columns }, (_, c) => {
                        const flag = flagFor(r, c)
                        const size = chart.sizes[c]
                        const name = reading.sizeNames[c] || `Column ${c + 1}`
                        const cm = unit ? cellCm(row.cells[c] ?? '', unit) : null
                        return (
                          <label key={c} className="flex flex-col gap-1 text-xs text-text-muted">
                            <span className="truncate">{name}{size ? ` → ${size.label}` : ' → none'}</span>
                            <input
                              className={`${FIELD} px-2 ${flag ? 'border-danger bg-accent-soft' : ''}`}
                              inputMode="decimal"
                              value={row.cells[c] ?? ''}
                              placeholder="—"
                              aria-label={`${row.label}, ${name}`}
                              onChange={e => setCell(r, c, e.target.value)}
                            />
                            {flag && <span className="text-danger">{FLAG_TEXT[flag.reason]}</span>}
                            {!flag && unit === 'inch' && typeof cm === 'number' && <span>{formatLength(cm, 'cm')}</span>}
                          </label>
                        )
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {flags.length > 0 && (
              <label className="flex min-h-[44px] items-center gap-2 text-sm text-text">
                <input type="checkbox" className="h-5 w-5 accent-[var(--color-accent)]" checked={seen} onChange={e => setSeen(e.target.checked)} />
                I compared the {flags.length} highlighted value(s) with my photo
              </label>
            )}
            <label className="flex min-h-[44px] items-center gap-2 text-sm text-text">
              <input type="checkbox" className="h-5 w-5 accent-[var(--color-accent)]" checked={replace} onChange={e => setReplace(e.target.checked)} />
              Replace values already in the chart (otherwise they are kept)
            </label>

            <div className="flex flex-wrap gap-2">
              <Button type="button" disabled={!canFill} onClick={() => onApply(rows, replace)}>Fill the chart (draft)</Button>
              <Button type="button" variant="outline" onClick={() => setStep('crop')}>Read again</Button>
              <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
