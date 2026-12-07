import { useEffect, useRef, useState } from 'react'
import type { Plane, Raster } from '../processing/geometry'
import type { Pattern } from '../processing/pattern'
import { buildTile } from '../processing/tile'
import { nextPaint, rasterToCanvas } from '../imageIO'
import { Check, Hint, StepButtons } from './controls'

interface Props {
  photo: Raster
  plane: Plane
  pattern: Pattern
  aspect: number
  sizeText: string
  evenLight: boolean
  onEvenLight: (v: boolean) => void
  onBack: () => void
  onNext: () => void
}

const PREVIEW_TILE = 600
const SHOWN = 900

export default function PreviewStep(props: Props) {
  const { photo, plane, pattern, aspect, sizeText, evenLight, onEvenLight, onBack, onNext } = props
  const canvas = useRef<HTMLCanvasElement>(null)
  const [state, setState] = useState<'working' | 'ready' | 'failed'>('working')

  useEffect(() => {
    let cancelled = false
    setState('working')
    nextPaint().then(() => {
      const target = canvas.current
      if (cancelled || !target) return
      try {
        const tile = rasterToCanvas(
          buildTile(photo, plane, pattern, aspect, { evenLight, maxSide: PREVIEW_TILE }),
        )
        const scale = SHOWN / (3 * Math.max(tile.width, tile.height))
        const w = tile.width * scale
        const h = tile.height * scale
        target.width = Math.round(w * 3)
        target.height = Math.round(h * 3)
        const ctx = target.getContext('2d')!
        for (let i = 0; i < 3; i++) {
          // overlap by half a pixel so the browser draws no hairline of its own
          for (let j = 0; j < 3; j++) ctx.drawImage(tile, i * w, j * h, w + 0.5, h + 0.5)
        }
        setState('ready')
      } catch {
        setState('failed')
      }
    })
    return () => { cancelled = true }
  }, [photo, plane, pattern, aspect, evenLight])

  return (
    <>
      <Hint>The tile repeated 3 × 3, as it will cover the shirt. Look for seams or bands. {sizeText}</Hint>
      <div className="flex justify-center">
        <canvas ref={canvas} className="rounded-lg max-w-full"
          style={{ maxHeight: '50vh', opacity: state === 'ready' ? 1 : 0.3 }} />
      </div>
      {state === 'working' && <Hint>Preparing preview…</Hint>}
      {state === 'failed' && <Hint>The preview could not be made. Go back and adjust the crop.</Hint>}
      <Check label="Even out lighting and shadows" checked={evenLight} onChange={onEvenLight} />
      <StepButtons onBack={onBack} onNext={onNext} nextLabel="Looks good" disabled={state !== 'ready'} />
    </>
  )
}
