import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { Camera, Loader2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/app/AuthProvider'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { Fabric } from '@/types/database'
import { editSettingsSchema, type FabricDetails, type SizeForm, type TileMode } from '../schema'
import { encodeUnder, loadPhoto, MAX_TILE_BYTES, nextPaint, rasterToCanvas, type Photo } from '../imageIO'
import { downloadFabricFile, saveErrorMessage, saveFabric } from '../fabricStore'
import { makePlane, type Quad } from '../processing/geometry'
import { clampPattern, detectPattern, plainCrop, renderOverview, type Pattern } from '../processing/pattern'
import { repeatAspect, resolveRepeatCm, sizeWarnings } from '../processing/scale'
import { buildTile, snapToRepeats } from '../processing/tile'
import { analyseStructure, applyColours, cleanRepeats, renderClean, type Structure } from '../processing/structure'
import CornersStep from './CornersStep'
import RepeatStep from './RepeatStep'
import SizeStep from './SizeStep'
import PreviewStep from './PreviewStep'
import DetailsStep from './DetailsStep'
import QualityNotice from './QualityNotice'
import { checkPhoto, checkRepeats } from '../processing/quality'
import { EMPTY_SIZE, toSizeInput } from './size'
import { Hint } from './controls'

type Step = 'pick' | 'loading' | 'corners' | 'repeat' | 'size' | 'preview' | 'details'

const TITLES: Record<Step, string> = {
  pick: 'Add a fabric',
  loading: 'Opening photo',
  corners: 'Straighten',
  repeat: 'Pattern repeat',
  size: 'Real size',
  preview: 'Preview',
  details: 'Details',
}

const START_CORNERS: Quad = [{ x: 0.12, y: 0.12 }, { x: 0.88, y: 0.12 }, { x: 0.88, y: 0.88 }, { x: 0.12, y: 0.88 }]
const FULL_CORNERS: Quad = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }]

interface Props {
  /** null = add a new fabric */
  fabric: Fabric | null
  onClose: () => void
  onSaved: () => void
}

/** Mount only while open: every opening starts fresh. */
export default function FabricEditor({ fabric, onClose, onSaved }: Props) {
  const { user } = useAuth()
  const [saved] = useState(() => {
    const parsed = editSettingsSchema.safeParse(fabric?.edit_settings)
    return parsed.success ? parsed.data : null
  })
  const [step, setStep] = useState<Step>(fabric ? 'loading' : 'pick')
  const [photo, setPhoto] = useState<Photo | null>(null)
  const [newPhoto, setNewPhoto] = useState(false)
  const [corners, setCorners] = useState<Quad>(saved?.corners ?? (fabric ? FULL_CORNERS : START_CORNERS))
  const [pattern, setPattern] = useState<Pattern | null>(saved?.pattern ?? null)
  /** corners the current pattern was found with */
  const [patternFor, setPatternFor] = useState(saved ? JSON.stringify(saved.corners) : '')
  const [size, setSize] = useState<SizeForm>(saved?.size ?? EMPTY_SIZE)
  const [evenLight, setEvenLight] = useState(saved?.evenLight ?? true)
  const [pickedMode, setPickedMode] = useState<TileMode | null>(saved?.mode ?? null)
  const [colours, setColours] = useState<(string | null)[]>(saved?.colours ?? [])
  /** what the pattern analysis found, and for which crop */
  const [analysis, setAnalysis] = useState<{ key: string; structure: Structure; snapped: Pattern } | null>(null)
  /** colour picks belong to one crop; a different crop finds different colours */
  const [coloursFor, setColoursFor] = useState(saved ? JSON.stringify([saved.corners, saved.pattern]) : '')
  const [details, setDetails] = useState<FabricDetails>({
    name: fabric?.name ?? '',
    sort_ref_no: fabric?.sort_ref_no ?? '',
    fabric_width: fabric?.fabric_width ?? '',
    gsm: fabric?.gsm ?? '',
    yarn_count: fabric?.yarn_count ?? '',
    composition: fabric?.composition ?? '',
    supplier: fabric?.supplier ?? '',
  })
  const [label, setLabel] = useState<File | null>(null)
  const [removeLabel, setRemoveLabel] = useState(false)
  const [busy, setBusy] = useState(false)
  /** photo-check notices the user chose to carry on past */
  const [carryOn, setCarryOn] = useState({ photo: false, repeats: false })

  // re-editing: fetch the kept original (older fabrics only have the cropped image)
  useEffect(() => {
    if (!fabric) return
    let cancelled = false
    downloadFabricFile(fabric.original_path ?? fabric.storage_path)
      .then(blob => loadPhoto(blob, true))
      .then(loaded => { if (!cancelled) { setPhoto(loaded); setStep('corners') } })
      .catch(() => {
        if (cancelled) return
        toast.error('Could not open the saved photo.')
        onClose()
      })
    return () => { cancelled = true }
    // run once per opening
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const plane = useMemo(() => {
    if (!photo) return null
    const { width, height } = photo.canvas
    const inPixels = corners.map(c => ({ x: c.x * width, y: c.y * height })) as Quad
    try { return makePlane(inPixels, width, height) } catch { return null }
  }, [photo, corners])

  const slowCorners = useDeferredValue(corners)
  const photoNotes = useMemo(
    () => (step === 'corners' && photo && !carryOn.photo ? checkPhoto(photo.raster, slowCorners) : []),
    [step, photo, slowCorners, carryOn.photo],
  )
  const repeatNotes = useMemo(
    () => (step === 'repeat' && pattern && !carryOn.repeats ? checkRepeats(pattern) : []),
    [step, pattern, carryOn.repeats],
  )

  const overview = useMemo(
    () => (step === 'repeat' && photo && plane ? rasterToCanvas(renderOverview(photo.raster, plane, 1000)) : null),
    [step, photo, plane],
  )

  const repeatCm = photo && plane && pattern
    ? resolveRepeatCm(toSizeInput(size), pattern, plane, photo.canvas.width, photo.canvas.height)
    : null
  const aspect = repeatCm ? repeatCm.height / repeatCm.width
    : plane && pattern ? repeatAspect(pattern, plane) : 1

  const cropKey = JSON.stringify([corners, pattern])
  const ready = analysis?.key === cropKey ? analysis : null
  const suggested: TileMode = ready?.structure.regular ? 'clean' : 'photo'
  const mode = pickedMode ?? suggested

  useEffect(() => {
    if (step !== 'preview' || ready || !photo || !plane || !pattern) return
    let cancelled = false
    nextPaint().then(() => {
      if (cancelled) return
      try {
        setAnalysis({
          key: cropKey,
          structure: analyseStructure(photo.raster, plane, pattern),
          snapped: snapToRepeats(photo.raster, plane, pattern),
        })
        if (coloursFor !== cropKey) { setColours([]); setColoursFor(cropKey) }
      } catch {
        toast.error('Could not prepare the preview. Try adjusting the crop.')
        setStep('repeat')
      }
    })
    return () => { cancelled = true }
  }, [step, ready, photo, plane, pattern, cropKey, coloursFor])

  /** repeats in the saved tile, which depends on the mode */
  const tileRepeats = ready && pattern
    ? mode === 'clean' ? cleanRepeats(ready.structure, aspect) : { x: pattern.nx, y: pattern.ny }
    : null

  async function onFile(file: File | undefined) {
    if (!file) return
    setStep('loading')
    try {
      setPhoto(await loadPhoto(file))
      setNewPhoto(true)
      setCarryOn({ photo: false, repeats: false })
      setCorners(START_CORNERS)
      setPattern(null)
      setPatternFor('')
      setPickedMode(null)
      setAnalysis(null)
      setColoursFor('')
      setStep('corners')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not open that photo.')
      setStep('pick')
    }
  }

  async function detect() {
    if (!photo || !plane) return
    setBusy(true)
    await nextPaint()
    try {
      setPattern(detectPattern(photo.raster, plane))
      setPatternFor(JSON.stringify(corners))
      // ruler marks stay valid (they are on the photo); only the pattern changes
      setStep('repeat')
    } catch {
      toast.error('Could not read the pattern. Try adjusting the corners.')
    } finally {
      setBusy(false)
    }
  }

  function leaveCorners() {
    if (pattern && patternFor === JSON.stringify(corners)) setStep('repeat')
    else detect()
  }

  function setPlain(plain: boolean) {
    if (!plane || !photo) return
    if (plain) { setPattern(plainCrop(plane)); return }
    const found = detectPattern(photo.raster, plane)
    // nothing detected: start with a grid the user can adjust by hand
    setPattern(found.plain
      ? clampPattern({ plain: false, x0: 0.05, y0: 0.05, periodX: 0.15, periodY: 0.15 * (plane.width / plane.height), nx: 4, ny: 4 })
      : found)
  }

  async function save(values: FabricDetails) {
    if (!user || !photo || !plane || !pattern || !ready || !tileRepeats) return
    setDetails(values)
    setBusy(true)
    await nextPaint()
    try {
      const raster = mode === 'clean'
        ? renderClean(ready.structure, applyColours(ready.structure, colours), aspect)
        : buildTile(photo.raster, plane, ready.snapped, aspect, { evenLight })
      const tile = await encodeUnder(rasterToCanvas(raster), MAX_TILE_BYTES)
      const round = (v: number) => Math.round(v * 100) / 100
      await saveFabric({
        userId: user.id,
        existing: fabric,
        details: values,
        settings: { version: 1, corners, pattern, size, evenLight, mode, colours },
        measurements: {
          is_plain: pattern.plain,
          repeats_x: pattern.plain ? null : tileRepeats.x,
          repeats_y: pattern.plain ? null : tileRepeats.y,
          repeat_width_cm: repeatCm ? round(repeatCm.width) : null,
          repeat_height_cm: repeatCm ? round(repeatCm.height) : null,
          crop_width_cm: repeatCm ? round(tileRepeats.x * repeatCm.width) : null,
          crop_height_cm: repeatCm ? round(tileRepeats.y * repeatCm.height) : null,
        },
        tile,
        original: newPhoto ? photo.blob : null,
        label,
        removeLabel,
      })
      toast.success('Fabric saved!')
      onSaved()
      onClose()
    } catch (error) {
      toast.error(saveErrorMessage(error))
      setBusy(false)
    }
  }

  const sizeText = pattern?.plain ? ''
    : repeatCm && tileRepeats
      ? `Real size of one tile: ${(tileRepeats.x * repeatCm.width).toFixed(1)} × ${(tileRepeats.y * repeatCm.height).toFixed(1)} cm.`
      : 'Scale is an example only until you add a size.'

  const sizeNotes = pattern?.plain ? [] : sizeWarnings(
    repeatCm,
    repeatCm && tileRepeats
      ? { widthCm: tileRepeats.x * repeatCm.width, heightCm: tileRepeats.y * repeatCm.height }
      : null,
    size.method === 'ruler',
  )

  return (
    <Dialog open onOpenChange={open => { if (!open && !busy) onClose() }}>
      <DialogContent
        className="flex flex-col gap-4 p-4 sm:p-6 max-w-full sm:max-w-md h-dvh max-h-dvh sm:h-auto sm:max-h-[94dvh] rounded-none sm:rounded-[16px]"
        // a stray tap beside the dialog must not throw away the work
        onInteractOutside={e => e.preventDefault()}
        aria-describedby={undefined}
      >
        <DialogHeader className="mb-0">
          <DialogTitle>{TITLES[step]}</DialogTitle>
        </DialogHeader>

        {step === 'pick' && (
          <>
            <Hint>Lay the fabric flat in even light. If you have a ruler or tape measure, put it flat on the fabric.</Hint>
            <PickButton icon={<Camera size={22} />} title="Take a photo" capture onFile={onFile} />
            <PickButton icon={<Upload size={22} />} title="Choose from files" onFile={onFile} />
          </>
        )}

        {(step === 'loading' || (busy && step === 'corners')) && (
          <div className="flex items-center justify-center gap-2 py-6">
            <Loader2 size={20} className="animate-spin" style={{ color: 'var(--color-accent)' }} />
            <Hint>{step === 'loading' ? 'Opening…' : 'Straightening and looking for the pattern…'}</Hint>
          </div>
        )}

        {step === 'corners' && photo && (
          <>
            {fabric && !fabric.original_path && (
              <Hint>This older fabric has no original photo saved. For best results, delete it and upload it again.</Hint>
            )}
            <QualityNotice notes={photoNotes} onRetake={() => setStep('pick')}
              onCarryOn={() => setCarryOn(c => ({ ...c, photo: true }))} />
            <CornersStep image={photo.canvas} corners={corners} onChange={setCorners}
              onBack={() => (fabric ? onClose() : setStep('pick'))}
              onNext={() => { if (!busy) leaveCorners() }} />
          </>
        )}

        {step === 'repeat' && overview && pattern && (
          <>
          <QualityNotice notes={repeatNotes} onRetake={() => setStep('pick')}
            onCarryOn={() => setCarryOn(c => ({ ...c, repeats: true }))} />
          <RepeatStep image={overview} pattern={pattern} onChange={setPattern} onPlain={setPlain}
            onRedetect={detect} onBack={() => setStep('corners')}
            onNext={() => setStep(pattern.plain ? 'preview' : 'size')} />
          </>
        )}

        {step === 'size' && photo && (
          <SizeStep image={photo.canvas} form={size} onChange={setSize} repeat={repeatCm}
            onBack={() => setStep('repeat')} onNext={() => setStep('preview')} />
        )}

        {step === 'preview' && !ready && (
          <div className="flex items-center justify-center gap-2 py-6">
            <Loader2 size={20} className="animate-spin" style={{ color: 'var(--color-accent)' }} />
            <Hint>Reading the pattern and preparing both previews…</Hint>
          </div>
        )}

        {step === 'preview' && ready && photo && plane && pattern && (
          <PreviewStep photo={photo.raster} plane={plane} structure={ready.structure}
            snapped={ready.snapped} aspect={aspect} mode={mode} suggested={suggested}
            onMode={setPickedMode} colours={colours} onColours={setColours}
            sizeText={sizeText} sizeNotes={sizeNotes} evenLight={evenLight} onEvenLight={setEvenLight}
            onBack={() => setStep(pattern.plain ? 'repeat' : 'size')}
            onNext={() => setStep('details')} />
        )}

        {step === 'details' && (
          <DetailsStep defaults={details} label={label} savedLabelPath={fabric?.label_path ?? null}
            removeLabel={removeLabel}
            onLabel={(file, remove) => { setLabel(file); setRemoveLabel(remove) }}
            saving={busy}
            onBack={values => { setDetails(values); setStep('preview') }}
            onSave={save} />
        )}
      </DialogContent>
    </Dialog>
  )
}

function PickButton({ icon, title, capture, onFile }: {
  icon: React.ReactNode; title: string; capture?: boolean; onFile: (file: File | undefined) => void
}) {
  return (
    <label className="flex items-center gap-3 p-4 rounded-xl border cursor-pointer text-sm font-medium"
      style={{ borderColor: 'var(--color-border)', color: 'var(--color-text)', fontFamily: 'var(--font-sans)' }}>
      <span style={{ color: 'var(--color-accent)' }}>{icon}</span>
      {title}
      <input type="file" accept="image/*" capture={capture ? 'environment' : undefined} className="sr-only"
        onChange={e => onFile(e.target.files?.[0])} />
    </label>
  )
}
