import { CheckCircle2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { describeScale } from '@/features/fabrics/describeScale'
import { COLLAR_OPTIONS, SLEEVE_OPTIONS, type ShirtSelection } from '@/features/garments/boys-shirt/config'
import type { Trims } from '@/features/garments/boys-shirt/trims'
import type { FabricWithUrl } from '@/types/database'
import { Pill, SectionTitle } from './controls'
import TrimControls from './TrimControls'

interface Props {
  shirt: ShirtSelection
  onShirt: (shirt: ShirtSelection) => void
  fabrics: FabricWithUrl[]
  fabricsLoading: boolean
  fabricId: string | null
  onFabric: (id: string) => void
  trims: Trims
  onTrims: (trims: Trims) => void
  /** turn the 3D view to look closely */
  onLook: (what: 'buttons' | 'pocket') => void
  /** opens the button and colour advisor */
  onSuggestColours: () => void
}

export default function ShirtTab({
  shirt, onShirt, fabrics, fabricsLoading, fabricId, onFabric, trims, onTrims, onLook, onSuggestColours,
}: Props) {
  return (
    <div className="flex flex-col gap-3">
      <SectionTitle>Sleeves</SectionTitle>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(SLEEVE_OPTIONS) as ShirtSelection['sleeve'][]).map(key => (
          <Pill key={key} active={shirt.sleeve === key} onClick={() => onShirt({ ...shirt, sleeve: key })}>
            {SLEEVE_OPTIONS[key].label}
          </Pill>
        ))}
      </div>

      <SectionTitle>Collar</SectionTitle>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(COLLAR_OPTIONS) as ShirtSelection['collar'][]).map(key => (
          <Pill key={key} active={shirt.collar === key} onClick={() => onShirt({ ...shirt, collar: key })}>
            {COLLAR_OPTIONS[key].label}
          </Pill>
        ))}
      </div>

      <SectionTitle>Fabric</SectionTitle>
      {fabricsLoading ? (
        [1, 2, 3].map(i => <div key={i} className="h-14 animate-pulse rounded-xl bg-surface-muted" />)
      ) : fabrics.length === 0 ? (
        <p className="text-sm text-text-muted">
          No fabrics yet. <Link to="/fabrics" className="text-accent underline">Upload one</Link>.
        </p>
      ) : (
        <>
          {!fabrics.some(f => f.id === fabricId) && (
            <p className="rounded-xl bg-accent-soft px-3 py-2 text-sm text-text">
              This design has no fabric (it may have been deleted). Choose one.
            </p>
          )}
          <div className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-x-visible">
            {fabrics.map(f => (
              <button
                key={f.id}
                type="button"
                aria-pressed={fabricId === f.id}
                onClick={() => onFabric(f.id)}
                className={cn(
                  'flex min-w-[10rem] shrink-0 items-center gap-2.5 rounded-xl border p-2 text-left',
                  fabricId === f.id ? 'border-accent bg-accent-soft' : 'border-border bg-surface',
                )}
              >
                <span className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-surface-muted">
                  {f.imageUrl && <img src={f.imageUrl} alt="" className="h-full w-full object-cover" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold text-text">{f.name}</span>
                  <span className="block truncate text-xs text-text-muted">{describeScale(f)}</span>
                </span>
                {fabricId === f.id && <CheckCircle2 size={14} className="shrink-0 text-accent" />}
              </button>
            ))}
          </div>
        </>
      )}

      <TrimControls
        trims={trims}
        onTrims={onTrims}
        fabric={fabrics.find(f => f.id === fabricId) ?? null}
        onLook={onLook}
        onSuggestColours={onSuggestColours}
      />
    </div>
  )
}
