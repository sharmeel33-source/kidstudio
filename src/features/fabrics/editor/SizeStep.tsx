import { useState } from 'react'
import { Button } from '@/components/ui/button'
import type { SizeForm } from '../schema'
import { EXAMPLE_REPEAT_CM, sizeWarnings, type RepeatCm } from '../processing/scale'
import PhotoStage from './PhotoStage'
import DragHandle from './DragHandle'
import { Check, Field, Hint, StepButtons, inputClass, inputStyle } from './controls'

interface Props {
  /** the original photo, where the ruler is */
  image: HTMLCanvasElement
  form: SizeForm
  onChange: (form: SizeForm) => void
  repeat: RepeatCm | null
  onBack: () => void
  onNext: () => void
}

const METHODS: { key: SizeForm['method']; label: string }[] = [
  { key: 'ruler', label: 'Ruler in photo' },
  { key: 'typed', label: 'Type size' },
  { key: 'skip', label: 'Skip' },
]

export default function SizeStep({ image, form, onChange, repeat, onBack, onNext }: Props) {
  const [active, setActive] = useState<number | null>(null)
  const set = (change: Partial<SizeForm>) => onChange({ ...form, ...change })

  return (
    <>
      <Hint>How big is one repeat (one box of the grid) on the real fabric?</Hint>
      <div className="grid grid-cols-3 gap-2">
        {METHODS.map(m => (
          <Button key={m.key} type="button" size="sm" className="h-11 px-2"
            variant={form.method === m.key ? 'default' : 'outline'}
            aria-pressed={form.method === m.key}
            onClick={() => set({ method: m.key })}>
            {m.label}
          </Button>
        ))}
      </div>

      {form.method === 'ruler' && (
        <>
          <Hint>
            {form.marks.length < 2
              ? `Tap the ${form.marks.length === 0 ? 'first' : 'second'} mark on the ruler.`
              : 'Drag the dots exactly onto the two marks. The ruler must lie flat on the fabric.'}
          </Hint>
          <PhotoStage image={image} loupe={active === null ? null : form.marks[active]}
            onTap={p => { if (form.marks.length < 2) set({ marks: [...form.marks, p] }) }}>
            {size => (
              <>
                {form.marks.length === 2 && (
                  <line stroke="var(--color-accent)" strokeWidth={2}
                    x1={form.marks[0].x * size.width} y1={form.marks[0].y * size.height}
                    x2={form.marks[1].x * size.width} y2={form.marks[1].y * size.height} />
                )}
                {form.marks.map((mark, i) => (
                  <DragHandle key={i} at={mark} size={size} label={`Ruler mark ${i + 1}`}
                    onActive={on => setActive(on ? i : null)}
                    onMove={p => set({ marks: form.marks.map((m, j) => (j === i ? p : m)) })} />
                ))}
              </>
            )}
          </PhotoStage>
          <div className="flex items-end gap-3">
            <Field label="Distance between the marks (cm)">
              <input type="text" inputMode="decimal" className={inputClass} style={inputStyle}
                placeholder="Type it, e.g. 10"
                value={form.rulerCm} onChange={e => set({ rulerCm: e.target.value })} />
            </Field>
            <Button type="button" variant="outline" onClick={() => set({ marks: [] })}>Clear</Button>
          </div>
        </>
      )}

      {form.method === 'typed' && (
        <>
          <div className="flex gap-3">
            <Field label={form.differentHeight ? 'Repeat width (cm)' : 'Repeat size (cm)'}>
              <input type="text" inputMode="decimal" className={inputClass} style={inputStyle}
                value={form.widthCm} onChange={e => set({ widthCm: e.target.value })} />
            </Field>
            {form.differentHeight && (
              <Field label="Repeat height (cm)">
                <input type="text" inputMode="decimal" className={inputClass} style={inputStyle}
                  value={form.heightCm} onChange={e => set({ heightCm: e.target.value })} />
              </Field>
            )}
          </div>
          <Check label="Height is different from width" checked={form.differentHeight}
            onChange={differentHeight => set({ differentHeight })} />
        </>
      )}

      {form.method === 'ruler' && form.marks.length === 2 && !form.rulerCm.trim() && (
        <Hint>Type the real distance between the two marks, in cm. No size is used until you do.</Hint>
      )}
      {sizeWarnings(repeat, null, form.method === 'ruler').map(text => (
        <p key={text} role="alert" className="rounded-xl bg-accent-soft px-3 py-2 text-sm text-text">⚠️ {text}</p>
      ))}
      <Hint>
        {repeat
          ? `One repeat = ${repeat.width.toFixed(2)} × ${repeat.height.toFixed(2)} cm.`
          : `No size yet: the fabric can still be saved. The shirt will show ${EXAMPLE_REPEAT_CM} cm per repeat, marked as an example only.`}
      </Hint>
      <StepButtons onBack={onBack} onNext={onNext} nextLabel={repeat ? 'Next' : 'Skip for now'} />
    </>
  )
}
