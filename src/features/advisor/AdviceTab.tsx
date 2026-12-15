/** "Ready for factory?" checklist and fabric colours for the open design. */
import AiLeft from './AiLeft'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { POSITION_LABELS, type ShirtFrames } from '@/features/garments/boys-shirt/placement'
import { fit, offsets, type Box } from '@/features/designs/placement/measure'
import type { Placement } from '@/features/designs/placement/schema'
import { Pill, SectionTitle } from '@/features/designs/studio/controls'
import { hasFineDetail } from '@/features/logos/effects/analyse'
import { getEffectMaps } from '@/features/logos/effects/maps'
import type { LogoArtState } from '@/features/logos/logoArt'
import { sizeLabels, type Standard } from '@/features/logos/standards/schema'
import type { ChartLink } from '@/features/sizing/link'
import { useStandards } from '@/features/logos/standards/useStandards'
import type { Trims } from '@/features/garments/boys-shirt/trims'
import type { FabricWithUrl, LogoWithUrl } from '@/types/database'
import ColourPalette from './ColourPalette'
import { fromHex } from './colour'
import { logoColours, useFabricColours, type FabricColours } from './pictures'
import {
  contrastCheck, fabricChecks, fitChecks, isBusy, methodChecks, sizeChartCheck, standardCheck, trimChecks, verdict,
  type Check, type PocketChart,
} from './rules'

interface Props {
  designName: string
  fabric: FabricWithUrl | null
  placements: Placement[]
  trims: Trims
  /** null while the charts load */
  chartLink: ChartLink | null
  /** what the linked chart says about pockets (null while loading) */
  pocketChart: PocketChart | null
  onChooseChart: () => void
  onSwitchChart: () => void
  logos: LogoWithUrl[]
  /** the logo as it will be made, with any colour changes */
  artOf: (placement: Placement) => LogoArtState | undefined
  frames: ShirtFrames
  /** what is actually on the shirt: the patch, or the logo */
  outerOf: (placement: Placement) => Box
  onWidth: (placementId: string, width_mm: number) => void
}

interface Group {
  key: string
  title: string
  placementId?: string
  checks: Check[]
}

function logoChecks(
  p: Placement,
  { logos, artOf, frames, outerOf }: Props,
  fabricColours: FabricColours,
  standards: Standard[] | null,
  size: string | null,
): Check[] {
  const loaded = artOf(p)
  if (!logos.some(l => l.id === p.logo_id)) {
    return [{ id: 'logo', level: 'fail', title: 'This logo is no longer in your library' }]
  }
  if (loaded === 'error') return [{ id: 'logo', level: 'fail', title: 'The logo picture could not be loaded' }]
  if (!loaded) return [{ id: 'logo', level: 'warn', title: 'Still loading the logo…' }]

  const outer = outerOf(p)
  const what = p.method === 'woven_patch' ? 'patch' : 'logo'
  const { colours, shaded } = logoColours(loaded)
  const knownFabric = Array.isArray(fabricColours) ? fabricColours : null

  let fine = false
  if (p.method === 'embroidery') {
    const maps = getEffectMaps(loaded, p.colour_count)
    fine = hasFineDetail(maps.labels, maps.width, p.width_mm / maps.artPx[0])
  }

  const checks = fitChecks(fit(frames[p.area], outer), p.area, what)
  checks.push(...methodChecks({
    method: p.method, shaded, fineDetail: fine, busyFabric: !!knownFabric && isBusy(knownFabric),
  }))
  if (p.method === 'woven_patch') {
    checks.push(contrastCheck(colours, [{ rgb: fromHex(p.patch.background), share: 1 }], 'patch'))
  } else if (knownFabric) {
    checks.push(contrastCheck(colours, knownFabric, 'fabric'))
  } else {
    checks.push({ id: 'contrast', level: 'warn', title: 'Contrast could not be checked yet' })
  }
  if (loaded.opaque) {
    checks.push({
      id: 'background', level: 'warn', title: 'The logo may still have its background',
      detail: 'Remove it on the Logos page if you do not want it printed.',
    })
  }
  checks.push(standards
    ? standardCheck({
      position: p.position, size, standards, method: p.method, width_mm: p.width_mm,
      offsetsFrom: refs => offsets(frames[p.area], outer, refs),
    })
    : { id: 'standard', level: 'warn', title: 'Your standards could not be loaded' })
  return checks
}

const ICONS = {
  ok: <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-success" aria-label="OK" />,
  warn: <AlertTriangle size={18} className="mt-0.5 shrink-0 text-warning" aria-label="Check" />,
  fail: <XCircle size={18} className="mt-0.5 shrink-0 text-danger" aria-label="Fix" />,
}

/** The default "Untitled design" name counts as no name. */
export function hasRealName(name: string): boolean {
  const n = name.trim().toLowerCase()
  return n !== '' && n !== 'untitled design' && n !== 'untitled'
}

export default function AdviceTab(props: Props) {
  const { designName, fabric, placements, trims, logos, onWidth, chartLink, pocketChart, onChooseChart, onSwitchChart } = props
  const { standards, loading, error } = useStandards()
  const [chosenSize, setChosenSize] = useState<string | null>(null)
  const fabricColours = useFabricColours(fabric?.storage_path ?? null, fabric?.imageUrl ?? null)

  const sizes = sizeLabels(standards)
  const size = chosenSize && sizes.includes(chosenSize) ? chosenSize : sizes[0] ?? null

  const groups: Group[] = [
    {
      key: 'design',
      title: 'Design and fabric',
      checks: [
        hasRealName(designName)
          ? { id: 'name', level: 'ok', title: 'Design has a name' }
          : { id: 'name', level: 'warn', title: 'Name this design' },
        ...fabricChecks(fabric),
        ...(placements.length
          ? []
          : [{ id: 'no-logo', level: 'warn', title: 'No logo on this design' } as const]),
        sizeChartCheck(chartLink),
      ],
    },
    {
      key: 'trims',
      title: 'Buttons and pockets',
      checks: trimChecks(trims, fabric, Array.isArray(fabricColours) ? fabricColours : null, pocketChart ?? undefined),
    },
    ...(loading ? [] : placements.map(p => ({
      key: p.id,
      placementId: p.id,
      title: `${logos.find(l => l.id === p.logo_id)?.name ?? 'Logo'} · ${POSITION_LABELS[p.position]}`,
      checks: logoChecks(p, props, fabricColours, error ? null : standards, size),
    }))),
  ]
  const overall = verdict(groups.flatMap(g => g.checks))

  return (
    <div className="flex flex-col gap-4">
      <SectionTitle>Ready for factory?</SectionTitle>
      <div><AiLeft /></div>
      {loading ? (
        <div className="h-32 animate-pulse rounded-xl bg-surface-muted" />
      ) : (
        <div className="flex items-start gap-2 rounded-xl bg-accent-soft p-3 text-sm font-semibold text-text">
          {ICONS[overall.level]} {overall.title}
        </div>
      )}

      {placements.length > 0 && !loading && !error && (
        sizes.length ? (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-text-muted">Compare logos with your standard for size:</p>
            <div className="flex flex-wrap gap-2">
              {sizes.map(label => (
                <Pill key={label} active={label === size} onClick={() => setChosenSize(label)}>{label}</Pill>
              ))}
            </div>
          </div>
        ) : (
          <p className="text-sm text-text-muted">
            No placement standards set. <Link to="/standards" className="text-accent underline">Add yours</Link>.
          </p>
        )
      )}

      {groups.map(group => (
        <section key={group.key} className="rounded-[14px] border border-border bg-surface p-4">
          <h3 className="mb-3 font-sans text-sm font-semibold text-text">{group.title}</h3>
          <ul className="flex flex-col gap-3">
            {group.checks.map(check => (
              <li key={check.id} className="flex gap-2 text-sm text-text">
                {ICONS[check.level]}
                <div className="min-w-0">
                  <p>{check.title}</p>
                  {check.detail && <p className="text-xs text-text-muted">{check.detail}</p>}
                  {check.action && (
                    <Button
                      variant="outline"
                      type="button"
                      className="mt-2"
                      onClick={check.action === 'switch-chart' ? onSwitchChart : onChooseChart}
                    >
                      {check.action === 'switch-chart' ? 'Switch' : 'Choose a size chart'}
                    </Button>
                  )}
                  {check.fix && group.placementId && (
                    <Button
                      variant="outline"
                      type="button"
                      className="mt-2"
                      onClick={() => onWidth(group.placementId!, check.fix!.width_mm)}
                    >
                      {check.fix.label}
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="text-xs text-text-muted">
        Automatic checks using rules of thumb. Your factory has the final say.
      </p>

      {fabric && <ColourPalette colours={fabricColours} />}
    </div>
  )
}
