import { AlertTriangle, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { POSITIONS, POSITION_LABELS, type Position } from '@/features/garments/boys-shirt/placement'
import type { LogoArt } from '@/features/logos/logoArt'
import { MIN_STITCH_MM } from '@/features/logos/effects/analyse'
import { fitChecks } from '@/features/advisor/rules'
import type { Box, Fit, Offsets } from '../placement/measure'
import MethodOptions from './MethodOptions'
import { MAX_WIDTH_MM, METHODS, METHOD_LABELS, MIN_WIDTH_MM, type Placement } from '../placement/schema'
import { Pill, SectionTitle, Slider } from './controls'

interface Props {
  placement: Placement
  heightMm: number
  outer: Box
  art: LogoArt | null
  fineDetail: boolean
  offsets: Offsets
  fit: Fit
  hasBackground: boolean
  onPosition: (position: Position) => void
  /** only for a chest position that has a pocket */
  onPocketSpot: ((where: 'on' | 'above') => void) | null
  onChange: (patch: Partial<Placement>) => void
  onRemove: () => void
}

const cm = (mm: number) => (mm / 10).toFixed(1)

export default function PlacementEditor({
  placement, heightMm, outer, art, fineDetail, offsets, fit, hasBackground, onPosition, onPocketSpot, onChange, onRemove,
}: Props) {
  const isPatch = placement.method === 'woven_patch'
  const what = isPatch ? 'patch' : 'logo'
  const warnings = [
    placement.method === 'embroidery' && fineDetail
      && `Fine details or thin text: some lines or gaps are under ${MIN_STITCH_MM} mm at this size and may not embroider cleanly. Make the logo bigger or ask your factory.`,
    ...fitChecks(fit, placement.area, what)
      .filter(check => check.level !== 'ok')
      .map(check => (check.detail ? `${check.title}. ${check.detail}` : `${check.title}.`)),
    hasBackground && 'This logo looks like it still has its background. Remove it on the Logos page if you do not want it printed.',
    !placement.method && 'Choose a production method.',
  ].filter((w): w is string => !!w)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <SectionTitle>Position</SectionTitle>
        <div className="flex flex-wrap gap-2">
          {POSITIONS.map(position => (
            <Pill key={position} active={placement.position === position} onClick={() => onPosition(position)}>
              {POSITION_LABELS[position]}
            </Pill>
          ))}
        </div>
        {onPocketSpot && (
          <div className="flex flex-wrap gap-2">
            <Pill active={fit.pocket === 'on'} onClick={() => onPocketSpot('on')}>On pocket</Pill>
            <Pill active={!fit.pocket} onClick={() => onPocketSpot('above')}>Above pocket</Pill>
          </div>
        )}
        <p className="text-xs text-text-muted">
          {placement.position === 'custom'
            ? 'Drag the logo on the shirt to move it.'
            : 'Starting position — not a standard. Drag the logo to fine-tune it.'}
        </p>
      </div>

      <div>
        <Slider
          label="Size"
          display={`${cm(placement.width_mm)} × ${cm(heightMm)} cm`}
          min={MIN_WIDTH_MM}
          max={MAX_WIDTH_MM}
          step={1}
          value={placement.width_mm}
          onChange={width_mm => onChange({ width_mm })}
        />
        <Slider
          label="Rotation"
          display={`${placement.rotation_deg}°`}
          min={-180}
          max={180}
          step={1}
          value={placement.rotation_deg}
          onChange={rotation_deg => onChange({ rotation_deg })}
        />
        {placement.rotation_deg !== 0 && (
          <button type="button" className="min-h-[44px] text-sm text-accent underline" onClick={() => onChange({ rotation_deg: 0 })}>
            Straighten
          </button>
        )}
      </div>

      <div className="rounded-[14px] border border-border bg-surface p-4">
        <p className="mb-3 w-fit rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-text">
          Preview only — not approved
        </p>
        <dl className="flex flex-col gap-2 text-sm">
          <Row label="Logo width × height" value={`${cm(placement.width_mm)} × ${cm(heightMm)} cm`} />
          {isPatch && (
            <Row label="Patch width × height" value={`${cm(outer.width_mm)} × ${cm(outer.height_mm)} cm`} />
          )}
          <Row
            label={`${offsets.downFrom} → top of ${what}`}
            value={`${Math.abs(offsets.downCm).toFixed(1)} cm ${offsets.downCm < 0 ? 'above' : 'down'}`}
          />
          <Row
            label={`${offsets.acrossFrom} → middle of ${what}`}
            value={offsets.acrossCm === null
              ? 'Not available here'
              : `${offsets.acrossCm.toFixed(1)} cm${offsets.acrossSide === 'centred' ? '' : `, ${offsets.acrossSide}`}`}
          />
        </dl>
        <p className="mt-3 text-xs text-text-muted">
          Taken from the preview shirt, which is still adult-sized. Do not send these to a factory.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <SectionTitle>Production method</SectionTitle>
        <div className="flex flex-wrap gap-2">
          {METHODS.map(method => (
            <Pill key={method} active={placement.method === method} onClick={() => onChange({ method })}>
              {METHOD_LABELS[method]}
            </Pill>
          ))}
        </div>
        <p className="text-xs text-text-muted">Visual preview only — final look depends on your factory.</p>
      </div>

      {art && <MethodOptions placement={placement} art={art} onChange={onChange} />}

      {placement.colour_swaps.length > 0 && (
        <Button variant="outline" type="button" onClick={() => onChange({ colour_swaps: [] })}>
          Use the logo’s original colours
        </Button>
      )}

      {warnings.length > 0 && (
        <ul className="flex flex-col gap-2">
          {warnings.map(warning => (
            <li key={warning} className="flex gap-2 rounded-xl bg-accent-soft px-3 py-2 text-sm text-text">
              <AlertTriangle size={16} className="mt-0.5 shrink-0 text-warning" />
              {warning}
            </li>
          ))}
        </ul>
      )}

      <Button variant="outline" type="button" onClick={onRemove}>
        <Trash2 size={16} /> Remove this logo
      </Button>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-text-muted">{label}</dt>
      <dd className="text-right font-semibold text-text">{value}</dd>
    </div>
  )
}
