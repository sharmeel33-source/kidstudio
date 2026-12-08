/** The button, the picture that was read, and one suggestion. */
import { useState } from 'react'
import { Check, ScanText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { WIDTH_UNITS, compare } from './label'

export function ReadButton({ busy, again, onClick }: {
  busy: 'opening' | 'reading' | null
  again: boolean
  onClick: () => void
}) {
  return (
    <Button variant="outline" type="button" disabled={!!busy} onClick={onClick}>
      <ScanText size={16} />
      {busy === 'opening' ? 'Opening the photo…' : busy === 'reading' ? 'Reading the label…'
        : again ? 'Read the label again' : 'Read details from label'}
    </Button>
  )
}

export function ReadPicture({ src, found }: { src: string; found: number }) {
  const [large, setLarge] = useState(false)
  return (
    <div className="flex flex-col gap-1">
      <p className="text-sm text-text">
        {found} {found === 1 ? 'detail' : 'details'} read. Check each against the label: the AI can misread.
      </p>
      <button type="button" onClick={() => setLarge(!large)} aria-label={large ? 'Make the label smaller' : 'Enlarge the label'}>
        <img src={src} alt="The part of the label that was read" className={cn('mx-auto rounded-lg', !large && 'max-h-32')} />
      </button>
    </div>
  )
}

interface Props {
  current: string
  suggested: string
  needsUnit: boolean
  onUse: (value: string) => void
  /** lets the suggestion be corrected before it is used */
  editable?: boolean
}

const choice = 'min-h-[44px] rounded-full border border-accent px-4 text-sm font-medium text-text disabled:opacity-50'

export function Suggestion({ current, suggested, needsUnit, onUse, editable }: Props) {
  const [value, setValue] = useState(suggested)
  const state = compare(current, value, needsUnit)

  if (state === 'same') {
    return (
      <p className="flex items-center gap-1 text-xs text-text-muted">
        <Check size={14} className="text-success" /> Matches the label
      </p>
    )
  }
  return (
    <div className="flex flex-col gap-1 rounded-xl bg-accent-soft p-2">
      <p className="break-words text-xs text-text">
        {state === 'differs' ? 'Label says' : 'On the label'}
        {!editable && <>: <span className="font-semibold">{value}</span></>}
        {needsUnit && '. No unit printed: choose one.'}
      </p>
      {editable && (
        <input
          value={value}
          onChange={e => setValue(e.target.value)}
          maxLength={120}
          aria-label="Value from the label"
          className="h-11 w-full min-w-0 rounded-xl border border-border bg-surface px-3 text-base text-text outline-none focus:border-accent"
        />
      )}
      <div className="flex flex-wrap gap-2">
        {needsUnit ? WIDTH_UNITS.map(unit => (
          <button key={unit} type="button" className={choice} disabled={!value.trim()} onClick={() => onUse(`${value.trim()} ${unit}`)}>
            {unit}
          </button>
        )) : (
          <button type="button" className={choice} disabled={!value.trim()} onClick={() => onUse(value.trim())}>
            {state === 'differs' ? 'Replace' : 'Use'}
          </button>
        )}
      </div>
    </div>
  )
}
