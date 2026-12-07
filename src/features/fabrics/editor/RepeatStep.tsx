import { useRef } from 'react'
import { Button } from '@/components/ui/button'
import { clampPattern, type Pattern } from '../processing/pattern'
import PhotoStage from './PhotoStage'
import { Check, Hint, StepButtons, Stepper } from './controls'

interface Props {
  /** the straightened fabric */
  image: HTMLCanvasElement
  pattern: Pattern
  onChange: (pattern: Pattern) => void
  onPlain: (plain: boolean) => void
  onRedetect: () => void
  onBack: () => void
  onNext: () => void
}

const NUDGE = 1.01

/** Grid line positions across the whole picture, so alignment is easy to check. */
function lines(start: number, period: number): number[] {
  const out: number[] = []
  for (let v = start % period; v <= 1.0001; v += period) out.push(v)
  return out
}

export default function RepeatStep(props: Props) {
  const { image, pattern, onChange, onPlain, onRedetect, onBack, onNext } = props
  const drag = useRef<{ x: number; y: number; from: Pattern } | null>(null)
  const set = (change: Partial<Pattern>) => onChange(clampPattern({ ...pattern, ...change }))

  return (
    <>
      <Hint>
        {pattern.plain
          ? 'No repeating pattern: this will be saved as a plain fabric.'
          : `Found ${pattern.nx} × ${pattern.ny} repeats. The lines should fall on the same spot in every box. Drag the orange area to move it.`}
      </Hint>

      <PhotoStage image={image}>
        {size => {
          const w = pattern.nx * pattern.periodX * size.width
          const h = pattern.ny * pattern.periodY * size.height
          return (
            <>
              {!pattern.plain && lines(pattern.x0, pattern.periodX).map(x => (
                <line key={`x${x}`} x1={x * size.width} x2={x * size.width} y1={0} y2={size.height}
                  stroke="rgba(255,255,255,0.8)" strokeWidth={1} />
              ))}
              {!pattern.plain && lines(pattern.y0, pattern.periodY).map(y => (
                <line key={`y${y}`} y1={y * size.height} y2={y * size.height} x1={0} x2={size.width}
                  stroke="rgba(255,255,255,0.8)" strokeWidth={1} />
              ))}
              <rect
                x={pattern.x0 * size.width} y={pattern.y0 * size.height} width={w} height={h}
                fill="transparent" stroke="var(--color-accent)" strokeWidth={3}
                className="pointer-events-auto cursor-move" style={{ touchAction: 'none' }}
                onPointerDown={e => {
                  e.currentTarget.setPointerCapture(e.pointerId)
                  drag.current = { x: e.clientX, y: e.clientY, from: pattern }
                }}
                onPointerMove={e => {
                  const d = drag.current
                  if (!d) return
                  set({
                    x0: d.from.x0 + (e.clientX - d.x) / size.width,
                    y0: d.from.y0 + (e.clientY - d.y) / size.height,
                  })
                }}
                onPointerUp={() => { drag.current = null }}
                onPointerCancel={() => { drag.current = null }}
              />
            </>
          )
        }}
      </PhotoStage>

      {!pattern.plain && (
        <div className="flex flex-col gap-2">
          <Stepper label="Repeats across" value={pattern.nx}
            onLess={() => set({ nx: pattern.nx - 1 })} onMore={() => set({ nx: pattern.nx + 1 })} />
          <Stepper label="Repeats down" value={pattern.ny}
            onLess={() => set({ ny: pattern.ny - 1 })} onMore={() => set({ ny: pattern.ny + 1 })} />
          <Stepper label="Box width"
            onLess={() => set({ periodX: pattern.periodX / NUDGE })}
            onMore={() => set({ periodX: pattern.periodX * NUDGE })} />
          <Stepper label="Box height"
            onLess={() => set({ periodY: pattern.periodY / NUDGE })}
            onMore={() => set({ periodY: pattern.periodY * NUDGE })} />
          <div className="grid grid-cols-3 gap-2">
            <Button type="button" variant="outline" size="sm"
              onClick={() => set({
                periodX: pattern.periodX / 2, periodY: pattern.periodY / 2,
                nx: pattern.nx * 2, ny: pattern.ny * 2,
              })}>
              Boxes ÷ 2
            </Button>
            <Button type="button" variant="outline" size="sm"
              onClick={() => set({
                periodX: pattern.periodX * 2, periodY: pattern.periodY * 2,
                nx: Math.ceil(pattern.nx / 2), ny: Math.ceil(pattern.ny / 2),
              })}>
              Boxes × 2
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={onRedetect}>Detect again</Button>
          </div>
        </div>
      )}

      <Check label="This is a plain fabric (no pattern)" checked={pattern.plain} onChange={onPlain} />
      <StepButtons onBack={onBack} onNext={onNext} />
    </>
  )
}
