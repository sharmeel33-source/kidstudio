/** Extra choices that depend on the production method. */
import { cn } from '@/lib/utils'
import type { LogoArt } from '@/features/logos/logoArt'
import { getEffectMaps } from '@/features/logos/effects/maps'
import { PATCH_SHAPES, PATCH_SHAPE_LABELS, type Patch } from '@/features/logos/effects/patch'
import { MAX_COLOURS, MIN_COLOURS, type Placement } from '../placement/schema'
import { Pill, SectionTitle, Slider } from './controls'

interface Props {
  placement: Placement
  art: LogoArt
  onChange: (changes: Partial<Placement>) => void
}

const toHex = (rgb: number[]) => `#${rgb.map(v => v.toString(16).padStart(2, '0')).join('')}`

export default function MethodOptions({ placement, art, onChange }: Props) {
  const { method, patch, colour_count } = placement
  if (!method || method === 'heat_transfer') return null

  const palette = getEffectMaps(art, colour_count).palette.map(toHex)
  const choices = [...new Set(['#ffffff', '#2b2a28', ...palette])]
  const setPatch = (changes: Partial<Patch>) => onChange({ patch: { ...patch, ...changes } })

  return (
    <div className="flex flex-col gap-3">
      <div>
        <Slider
          label="Solid colours"
          display={`up to ${colour_count}`}
          min={MIN_COLOURS}
          max={MAX_COLOURS}
          step={1}
          value={colour_count}
          onChange={value => onChange({ colour_count: value })}
        />
        <div className="flex flex-wrap items-center gap-1.5">
          {palette.map((colour, i) => (
            <span key={i} className="h-6 w-6 rounded-full border border-border" style={{ backgroundColor: colour }} />
          ))}
          <span className="text-xs text-text-muted">Taken from your logo, not thread or ink codes.</span>
        </div>
      </div>

      {method === 'woven_patch' && (
        <>
          <SectionTitle>Patch shape</SectionTitle>
          <div className="flex flex-wrap gap-2">
            {PATCH_SHAPES.map(shape => (
              <Pill key={shape} active={patch.shape === shape} onClick={() => setPatch({ shape })}>
                {PATCH_SHAPE_LABELS[shape]}
              </Pill>
            ))}
          </div>
          <ColourChoice title="Patch colour" value={patch.background} choices={choices}
            onChange={background => setPatch({ background })} />
          <ColourChoice title="Border colour" value={patch.border} choices={choices}
            onChange={border => setPatch({ border })} />
          <Slider
            label="Space around logo"
            display={`${patch.margin_mm} mm`}
            min={2}
            max={15}
            step={0.5}
            value={patch.margin_mm}
            onChange={margin_mm => setPatch({ margin_mm })}
          />
          {patch.shape === 'outline' && (
            <p className="text-xs text-text-muted">
              When following the logo, small logos limit how wide this space can be.
            </p>
          )}
        </>
      )}
    </div>
  )
}

function ColourChoice({
  title, value, choices, onChange,
}: { title: string; value: string; choices: string[]; onChange: (colour: string) => void }) {
  return (
    <div className="flex flex-col gap-2">
      <SectionTitle>{title}</SectionTitle>
      <div className="flex flex-wrap items-center gap-2">
        {choices.map(colour => (
          <button
            key={colour}
            type="button"
            aria-label={`${title} ${colour}`}
            aria-pressed={value === colour}
            onClick={() => onChange(colour)}
            className={cn('h-11 w-11 rounded-full border-2', value === colour ? 'border-accent' : 'border-border')}
            style={{ backgroundColor: colour }}
          />
        ))}
        <label className="flex min-h-[44px] items-center gap-2 text-sm text-text-muted">
          <input
            type="color"
            value={value}
            onChange={e => onChange(e.target.value)}
            className="h-11 w-11 cursor-pointer rounded-lg border border-border bg-surface p-1"
          />
          Other
        </label>
      </div>
    </div>
  )
}
