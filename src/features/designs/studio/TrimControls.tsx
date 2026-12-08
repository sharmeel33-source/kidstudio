/** Pockets and buttons of the shirt being designed. */
import { ZoomIn } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { colourName, toHex } from '@/features/advisor/colour'
import { useFabricColours } from '@/features/advisor/pictures'
import {
  BUTTON_SWATCHES, FINISH_LABELS, FINISHES, MODEL_BUTTON_HEX, POCKET_COUNT_LABELS, POCKET_COUNTS,
  POCKET_STYLE_LABELS, POCKET_STYLES, type Trims,
} from '@/features/garments/boys-shirt/trims'
import type { FabricWithUrl } from '@/types/database'
import { Pill, SectionTitle } from './controls'

interface Props {
  trims: Trims
  onTrims: (trims: Trims) => void
  fabric: FabricWithUrl | null
  onLook: (what: 'buttons' | 'pocket') => void
}

interface Swatch { name: string; hex: string }

export default function TrimControls({ trims, onTrims, fabric, onLook }: Props) {
  const colours = useFabricColours(fabric?.storage_path ?? null, fabric?.imageUrl ?? null)
  const fromFabric: Swatch[] = Array.isArray(colours)
    ? colours.map(c => ({ name: colourName(c.rgb), hex: toHex(c.rgb) }))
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
          <p className="w-fit rounded-xl bg-accent-soft px-3 py-2 text-xs text-text">
            Pocket size and position: preview only — not a factory spec.
          </p>
        </>
      )}

      <SectionTitle>Buttons</SectionTitle>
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
      <Button variant="outline" type="button" onClick={() => onLook('buttons')}>
        <ZoomIn size={16} /> Look at the buttons
      </Button>
      <p className="text-xs text-text-muted">
        Screen colours and finishes, not supplier codes. Match them against real samples.
      </p>
    </>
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
