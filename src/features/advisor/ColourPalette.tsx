import { Check as Tick } from 'lucide-react'
import { cn } from '@/lib/utils'
import { SectionTitle } from '@/features/designs/studio/controls'
import { colourName, toHex } from './colour'
import { matchingColours, type Suggestion } from './palette'
import type { FabricColours } from './pictures'

interface Props {
  colours: FabricColours
  buttonColour: string | null
  onButtonColour: (hex: string | null) => void
}

const Dot = ({ hex }: { hex: string }) => (
  <span className="h-7 w-7 shrink-0 rounded-full border border-border" style={{ backgroundColor: hex }} />
)

export default function ColourPalette({ colours, buttonColour, onButtonColour }: Props) {
  if (colours === 'loading') return <div className="h-40 animate-pulse rounded-xl bg-surface-muted" />
  if (colours === 'error') {
    return <p className="text-sm text-text-muted">The fabric picture could not be read, so there are no colours to show.</p>
  }
  const matches = matchingColours(colours)

  const list = (title: string, items: Suggestion[]) => (
    <div className="flex flex-col gap-2">
      <h3 className="font-sans text-sm font-semibold text-text">{title}</h3>
      {items.map(s => (
        <div key={s.name} className="flex items-center gap-3 text-sm">
          <Dot hex={s.hex} />
          <span><span className="font-medium text-text">{s.name}</span> <span className="text-text-muted">· {s.why}</span></span>
        </div>
      ))}
    </div>
  )

  return (
    <div className="flex flex-col gap-4">
      <SectionTitle>Fabric colours</SectionTitle>
      <div className="flex flex-wrap gap-3">
        {colours.map(c => (
          <div key={toHex(c.rgb)} className="flex flex-col items-center gap-1 text-xs text-text-muted">
            <span className="h-11 w-11 rounded-full border border-border" style={{ backgroundColor: toHex(c.rgb) }} />
            {colourName(c.rgb)}
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="font-sans text-sm font-semibold text-text">Buttons — tap to try on the shirt</h3>
        {matches.buttons.map(s => (
          <button
            key={s.name}
            type="button"
            aria-pressed={buttonColour === s.hex}
            onClick={() => onButtonColour(s.hex)}
            className={cn(
              'flex min-h-[44px] items-center gap-3 rounded-xl border px-3 text-left text-sm',
              buttonColour === s.hex ? 'border-accent bg-accent-soft' : 'border-border bg-surface',
            )}
          >
            <Dot hex={s.hex} />
            <span className="flex-1"><span className="font-medium text-text">{s.name}</span> <span className="text-text-muted">· {s.why}</span></span>
            {buttonColour === s.hex && <Tick size={16} className="text-accent" />}
          </button>
        ))}
        {buttonColour && (
          <button type="button" className="min-h-[44px] text-sm text-accent underline" onClick={() => onButtonColour(null)}>
            Back to the original buttons
          </button>
        )}
      </div>

      {list('Stitching thread', matches.thread)}
      {list('Logo colours', matches.logo)}
      <p className="text-xs text-text-muted">
        Screen colours from your photo, not thread, ink or button codes. Match them against real samples.
      </p>
    </div>
  )
}
