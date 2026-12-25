/** Pockets and buttons of the shirt being designed. */
import { useState } from 'react'
import { Sparkles, ZoomIn } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { colourNames, toHex } from '@/features/advisor/colour'
import { useFabricColours } from '@/features/advisor/pictures'
import {
  BUTTON_COUNT_LIMITS, BUTTON_SWATCHES, FINISH_LABELS, FINISHES, MODEL_BUTTON_HEX, POCKET_COUNT_LABELS, POCKET_COUNTS,
  POCKET_STYLE_LABELS, POCKET_STYLES, type Trims,
} from '@/features/garments/boys-shirt/trims'
import {
  EXAMPLE_POCKET, POCKET_LIMITS, POCKET_PRESETS, type PocketSpec,
} from '@/features/garments/boys-shirt/pocket'
import type { FabricWithUrl } from '@/types/database'
import { Pill, SectionTitle, Slider } from './controls'

interface Props {
  trims: Trims
  onTrims: (trims: Trims) => void
  fabric: FabricWithUrl | null
  onLook: (what: 'buttons' | 'pocket') => void
  onSuggestColours: () => void
}

interface Swatch { name: string; hex: string }

export default function TrimControls({ trims, onTrims, fabric, onLook, onSuggestColours }: Props) {
  const colours = useFabricColours(fabric?.storage_path ?? null, fabric?.imageUrl ?? null)
  const fromFabric: Swatch[] = Array.isArray(colours)
    ? colourNames(colours.map(c => c.rgb)).map((name, i) => ({ name, hex: toHex(colours[i].rgb) }))
    : []
  const set = (changes: Partial<Trims>) => onTrims({ ...trims, ...changes })

  return (
    <>
      <SectionTitle>Pockets</SectionTitle>
      <div className="flex flex-wrap gap-2">
        {POCKET_COUNTS.map(count => (
          <Pill key={count} active={trims.pockets === count} onClick={() => set({ pockets: count })}>
            {POCKET_COUNT_LABELS[count]}
          </Pill>
        ))}
      </div>
      {trims.pockets > 0 && (
        <>
          <div className="flex flex-wrap gap-2">
            {POCKET_STYLES.map(style => (
              <Pill key={style} active={trims.pocketStyle === style} onClick={() => set({ pocketStyle: style })}>
                {POCKET_STYLE_LABELS[style]}
              </Pill>
            ))}
          </div>
          {trims.pocketStyle === 'flap' && (
            <label className="flex min-h-[44px] items-center gap-3 text-sm text-text">
              <input
                type="checkbox"
                className="h-5 w-5 accent-accent"
                checked={trims.flapButton}
                onChange={e => set({ flapButton: e.target.checked })}
              />
              Button on the flap
            </label>
          )}
          <PocketSize size={trims.pocketSize} onSize={pocketSize => set({ pocketSize })} />
          <ColourChoice
            label="Topstitching thread"
            auto="Match fabric"
            value={trims.topstitch}
            swatches={fromFabric}
            onChange={topstitch => set({ topstitch })}
          />
          <Button variant="outline" type="button" onClick={() => onLook('pocket')}>
            <ZoomIn size={16} /> Look at the pocket
          </Button>
        </>
      )}

      <SectionTitle>Buttons</SectionTitle>
      {fabric && (
        <button
          type="button"
          onClick={onSuggestColours}
          className="flex min-h-[44px] items-center gap-2 self-start text-sm font-medium text-accent underline"
        >
          <Sparkles size={16} /> Suggest button colours
        </button>
      )}
      <ColourChoice
        label="Colour"
        auto="Original"
        value={trims.buttonColour}
        swatches={BUTTON_SWATCHES}
        onChange={buttonColour => set({ buttonColour })}
        initial={MODEL_BUTTON_HEX}
      />
      {fromFabric.length > 0 && (
        <ColourChoice
          label="Match fabric"
          value={trims.buttonColour}
          swatches={fromFabric}
          onChange={buttonColour => set({ buttonColour })}
          picker={false}
        />
      )}
      <p className="text-sm font-medium text-text">Finish</p>
      <div className="flex flex-wrap gap-2">
        {FINISHES.map(finish => (
          <Pill key={finish} active={trims.buttonFinish === finish} onClick={() => set({ buttonFinish: finish })}>
            {FINISH_LABELS[finish]}
          </Pill>
        ))}
      </div>
      <ColourChoice
        label="Button thread"
        auto="Auto"
        value={trims.buttonThread}
        swatches={BUTTON_SWATCHES}
        onChange={buttonThread => set({ buttonThread })}
      />
      <ButtonCount value={trims.buttonCount} onChange={buttonCount => set({ buttonCount })} />
      <Button variant="outline" type="button" onClick={() => onLook('buttons')}>
        <ZoomIn size={16} /> Look at the buttons
      </Button>
      <p className="text-xs text-text-muted">
        Screen colours and finishes, not supplier codes. Match them against real samples.
      </p>
    </>
  )
}

/** The number of buttons on the whole shirt, typed from what the factory agreed. Empty = to be confirmed. */
function ButtonCount({ value, onChange }: { value: number | null; onChange: (value: number | null) => void }) {
  const [text, setText] = useState(value === null ? '' : String(value))
  const { min, max } = BUTTON_COUNT_LIMITS
  function type(next: string) {
    const digits = next.replace(/\D/g, '').slice(0, 2)
    setText(digits)
    const n = Number(digits)
    onChange(digits !== '' && n >= min && n <= max ? n : null)
  }
  const outside = text !== '' && (Number(text) < min || Number(text) > max)
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor="button-count" className="text-sm font-medium text-text">Buttons on the whole shirt</label>
      <input
        id="button-count"
        inputMode="numeric"
        value={text}
        onChange={e => type(e.target.value)}
        placeholder="To be confirmed"
        className="h-11 w-40 rounded-xl border border-border bg-surface px-3 text-base text-text"
      />
      <p className={outside ? 'text-xs text-danger' : 'text-xs text-text-muted'}>
        {outside
          ? `Type a number from ${min} to ${max}, or leave it empty.`
          : 'Front, collar and cuffs together, as agreed with your factory. Empty prints "to be confirmed" in the tech pack.'}
      </p>
    </div>
  )
}

const cm = (mm: number) => (mm / 10).toFixed(1)

function PocketSize({ size, onSize }: { size: PocketSpec; onSize: (size: PocketSpec) => void }) {
  const changed = size.width !== EXAMPLE_POCKET.width || size.height !== EXAMPLE_POCKET.height
    || size.shift !== EXAMPLE_POCKET.shift
  return (
    <div className="flex flex-col gap-2 rounded-[14px] border border-border bg-surface p-4">
      <p className="w-fit rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-text">
        Preview only — not a factory spec
      </p>
      <div className="flex gap-2">
        {POCKET_PRESETS.map(preset => (
          <Pill
            key={preset.label}
            active={size.width === preset.width && size.height === preset.height}
            onClick={() => onSize({ ...size, width: preset.width, height: preset.height })}
          >
            {preset.label}
          </Pill>
        ))}
      </div>
      <Slider
        label="Width"
        display={`${cm(size.width)} cm`}
        {...POCKET_LIMITS.width}
        step={1}
        value={size.width}
        onChange={width => onSize({ ...size, width })}
      />
      <Slider
        label="Height"
        display={`${cm(size.height)} cm`}
        {...POCKET_LIMITS.height}
        step={1}
        value={size.height}
        onChange={height => onSize({ ...size, height })}
      />
      <Slider
        label="Higher ← → lower"
        display={size.shift === 0 ? 'Example position' : `${cm(Math.abs(size.shift))} cm ${size.shift < 0 ? 'higher' : 'lower'}`}
        {...POCKET_LIMITS.shift}
        step={1}
        value={size.shift}
        onChange={shift => onSize({ ...size, shift })}
      />
      {changed && (
        <button type="button" className="min-h-[44px] text-sm text-accent underline" onClick={() => onSize(EXAMPLE_POCKET)}>
          Reset size and position
        </button>
      )}
      <p className="text-xs text-text-muted">Measured on the preview shirt, which is still adult-sized.</p>
    </div>
  )
}

function ColourChoice({
  label, auto, value, swatches, onChange, picker = true, initial = '#808080',
}: {
  label: string
  /** name of the "no particular colour" choice, if there is one */
  auto?: string
  value: string | null
  swatches: Swatch[]
  onChange: (hex: string | null) => void
  picker?: boolean
  /** where the picker starts when no colour is chosen */
  initial?: string
}) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium text-text">{label}</p>
      <div className="flex flex-wrap items-center gap-2">
        {auto && <Pill active={value === null} onClick={() => onChange(null)}>{auto}</Pill>}
        {swatches.map(swatch => (
          <button
            key={swatch.hex}
            type="button"
            title={swatch.name}
            aria-label={`${label}: ${swatch.name}`}
            aria-pressed={value === swatch.hex}
            onClick={() => onChange(swatch.hex)}
            className={cn(
              'h-11 w-11 rounded-full border-2',
              value === swatch.hex ? 'border-accent ring-2 ring-accent-soft' : 'border-border',
            )}
            style={{ backgroundColor: swatch.hex }}
          />
        ))}
        {picker && (
          <label className="flex min-h-[44px] items-center gap-2 text-sm text-text-muted">
            <input
              type="color"
              aria-label={`${label}: choose any colour`}
              value={value ?? initial}
              onChange={e => onChange(e.target.value)}
              className="h-11 w-11 cursor-pointer rounded-xl border border-border bg-surface p-1"
            />
            Any
          </label>
        )}
      </div>
    </div>
  )
}
