import { useEffect, useMemo, useRef } from 'react'
import { Button } from '@/components/ui/button'
import type { Plane, Raster } from '../processing/geometry'
import type { Pattern } from '../processing/pattern'
import { buildTile } from '../processing/tile'
import { applyColours, renderClean, toHex, type Structure } from '../processing/structure'
import { rasterToCanvas } from '../imageIO'
import type { TileMode } from '../schema'
import { Check, Hint, StepButtons } from './controls'

interface Props {
  photo: Raster
  plane: Plane
  structure: Structure
  /** the crop snapped to whole repeats, used by the photo mode */
  snapped: Pattern
  aspect: number
  mode: TileMode
  suggested: TileMode
  onMode: (mode: TileMode) => void
  /** user's colour picks, in the order of the detected colours */
  colours: (string | null)[]
  onColours: (colours: (string | null)[]) => void
  evenLight: boolean
  onEvenLight: (v: boolean) => void
  sizeText: string
  /** warnings about the real size (never changes it) */
  sizeNotes: string[]
  onBack: () => void
  onNext: () => void
}

const MODES: { key: TileMode; label: string; about: string }[] = [
  { key: 'clean', label: 'Clean pattern', about: 'Checks, gingham, stripes, plaids' },
  { key: 'photo', label: 'Photo pattern', about: 'Dots, florals, characters' },
]

export default function PreviewStep(props: Props) {
  const {
    photo, plane, structure, snapped, aspect, mode, suggested, onMode,
    colours, onColours, evenLight, onEvenLight, sizeText, sizeNotes, onBack, onNext,
  } = props

  const photoTile = useMemo(
    () => rasterToCanvas(buildTile(photo, plane, snapped, aspect, { evenLight, maxSide: 600 })),
    [photo, plane, snapped, aspect, evenLight],
  )
  // for the before / after view: the same tile with the lighting left alone
  const unlitTile = useMemo(
    () => (mode === 'photo' && evenLight
      ? rasterToCanvas(buildTile(photo, plane, snapped, aspect, { evenLight: false, maxSide: 600 }))
      : null),
    [mode, photo, plane, snapped, aspect, evenLight],
  )
  const cleanTile = useMemo(
    () => rasterToCanvas(renderClean(structure, applyColours(structure, colours), aspect, 512)),
    [structure, colours, aspect],
  )
  const tiles = { clean: cleanTile, photo: photoTile }
  const changed = colours.some(Boolean)

  return (
    <>
      <Hint>Each tile repeated 3 × 3. Tap the one that looks like your fabric.</Hint>
      <div className="grid grid-cols-2 gap-3">
        {MODES.map(m => (
          <button key={m.key} type="button" aria-pressed={mode === m.key} onClick={() => onMode(m.key)}
            className="flex flex-col gap-1.5 p-2 rounded-xl border-2 text-left cursor-pointer"
            style={{
              borderColor: mode === m.key ? 'var(--color-accent)' : 'var(--color-border)',
              fontFamily: 'var(--font-sans)',
            }}>
            <Tiled tile={tiles[m.key]} className="w-full aspect-square object-cover rounded-lg" />
            <span className="text-sm font-semibold" style={{ color: 'var(--color-text)' }}>{m.label}</span>
            <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
              {suggested === m.key ? 'Suggested' : m.about}
            </span>
          </button>
        ))}
      </div>

      <div className="flex justify-center">
        <Tiled tile={tiles[mode]} className="rounded-lg max-w-full max-h-[45vh]" />
      </div>

      {mode === 'clean' && (
        <div className="flex flex-col gap-2">
          <Hint>Colours found. Tap one to adjust it.</Hint>
          <div className="flex flex-wrap items-center gap-2">
            {structure.palette.map((colour, i) => (
              <input key={i} type="color" aria-label={`Colour ${i + 1}`}
                className="w-12 h-12 rounded-xl cursor-pointer bg-transparent border-0 p-0"
                value={colours[i] ?? toHex(colour)}
                onChange={e => onColours(structure.palette.map((_, j) => (j === i ? e.target.value : colours[j] ?? null)))} />
            ))}
            {changed && (
              <Button type="button" variant="outline" size="sm" onClick={() => onColours([])}>Reset colours</Button>
            )}
          </div>
          {!structure.regular && (
            <Hint>This does not look like a simple check or stripe, so the clean version may not match.</Hint>
          )}
        </div>
      )}

      {mode === 'photo' && (
        <Check label="Even out lighting and shadows" checked={evenLight} onChange={onEvenLight} />
      )}
      {unlitTile && (
        <div className="grid grid-cols-2 gap-3">
          {([['Before', unlitTile], ['After', photoTile]] as const).map(([label, tile]) => (
            <div key={label} className="flex flex-col items-center gap-1">
              <Tiled tile={tile} className="w-full aspect-square object-cover rounded-lg" />
              <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>{label}</span>
            </div>
          ))}
          <p className="col-span-2 text-xs" style={{ color: 'var(--color-text-muted)' }}>
            Only brightness is evened out. Colours and whites are kept.
          </p>
        </div>
      )}

      {sizeNotes.map(text => (
        <p key={text} role="alert" className="rounded-xl bg-accent-soft px-3 py-2 text-sm text-text">⚠️ {text}</p>
      ))}
      {sizeText && <Hint>{sizeText}</Hint>}
      <StepButtons onBack={onBack} onNext={onNext} nextLabel="Looks good" />
    </>
  )
}

/** The tile drawn 3 × 3. */
function Tiled({ tile, className }: { tile: HTMLCanvasElement; className: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const target = canvas.current
    if (!target) return
    const scale = 900 / (3 * Math.max(tile.width, tile.height))
    const w = tile.width * scale
    const h = tile.height * scale
    target.width = Math.round(w * 3)
    target.height = Math.round(h * 3)
    const ctx = target.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    for (let i = 0; i < 3; i++) {
      // overlap by half a pixel so the browser draws no hairline of its own
      for (let j = 0; j < 3; j++) ctx.drawImage(tile, i * w, j * h, w + 0.5, h + 0.5)
    }
  }, [tile])

  return <canvas ref={canvas} className={className} />
}
