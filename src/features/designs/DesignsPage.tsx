import { useState } from 'react'
import { CheckCircle2 } from 'lucide-react'
import ShirtViewer from '@/features/viewer3d/ShirtViewer'
import { useFabrics } from '@/features/fabrics/useFabrics'
import type { FabricWithUrl } from '@/types/database'
import {
  COLLAR_OPTIONS, DEFAULT_SELECTION, SLEEVE_OPTIONS, type ShirtSelection,
} from '@/features/garments/boys-shirt/config'

export default function DesignsPage() {
  const { fabrics, loading } = useFabrics()
  const [selected, setSelected] = useState<FabricWithUrl | null>(null)

  const [shirt, setShirt] = useState<ShirtSelection>(DEFAULT_SELECTION)

  const activeFabric = selected ?? (fabrics.length > 0 ? fabrics[0] : null)

  return (
    // Negative margin to escape the shell's px-4/px-8 padding so the viewer
    // can fill the full column width; re-add padding only for the fabric panel.
    <div className="flex flex-col md:flex-row gap-4 -mx-4 sm:-mx-8 -mt-8">

      {/* ── 3D Viewer — hero element ─────────────────────────────────── */}
      <ShirtViewer
        fabric={activeFabric}
        selection={shirt}
        className="
          w-full h-[58vh]
          md:flex-1 md:h-[calc(100vh-7rem)]
          md:rounded-none md:rounded-r-2xl
          rounded-none
        "
      />

      {/* ── Fabric picker panel ──────────────────────────────────────── */}
      <div
        className="px-4 sm:px-8 md:px-4 pb-6 md:pb-0 md:pt-6 md:w-56 md:min-w-[13rem] flex flex-col gap-3"
      >
        <OptionRow
          title="Sleeves"
          options={SLEEVE_OPTIONS}
          value={shirt.sleeve}
          onChange={sleeve => setShirt(s => ({ ...s, sleeve }))}
        />
        <OptionRow
          title="Collar"
          options={COLLAR_OPTIONS}
          value={shirt.collar}
          onChange={collar => setShirt(s => ({ ...s, collar }))}
        />

        <h2
          className="text-sm font-semibold tracking-wide uppercase"
          style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)', letterSpacing: '0.08em' }}
        >
          Fabric
        </h2>

        {/* Skeleton while loading */}
        {loading && (
          <div className="flex flex-col gap-2">
            {[1, 2, 3].map(i => (
              <div
                key={i}
                className="h-14 rounded-xl animate-pulse"
                style={{ backgroundColor: 'var(--color-surface-muted)' }}
              />
            ))}
          </div>
        )}

        {!loading && fabrics.length === 0 && (
          <p className="text-sm" style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}>
            No fabrics yet. Upload one in the <strong>Fabrics</strong> tab.
          </p>
        )}

        {/* Mobile: horizontal scroll row; desktop: vertical list */}
        {!loading && fabrics.length > 0 && (
          <div className="flex flex-row md:flex-col gap-2 overflow-x-auto md:overflow-x-visible pb-1 md:pb-0 -mx-1 px-1">
            {fabrics.map(f => (
              <FabricChip
                key={f.id}
                fabric={f}
                active={activeFabric?.id === f.id}
                onSelect={() => setSelected(f)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// ── Shirt option pills ────────────────────────────────────────────────────────

function OptionRow<K extends string>({
  title, options, value, onChange,
}: {
  title: string
  options: Record<K, { label: string }>
  value: K
  onChange: (key: K) => void
}) {
  return (
    <div className="flex flex-col gap-2">
      <h2
        className="text-sm font-semibold tracking-wide uppercase"
        style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)', letterSpacing: '0.08em' }}
      >
        {title}
      </h2>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(options) as K[]).map(key => (
          <button
            key={key}
            type="button"
            aria-pressed={value === key}
            onClick={() => onChange(key)}
            className="min-h-[44px] min-w-[44px] px-4 rounded-full border text-sm font-medium transition-colors"
            style={{
              fontFamily: 'var(--font-sans)',
              borderColor: value === key ? 'var(--color-accent)' : 'var(--color-border)',
              backgroundColor: value === key ? 'var(--color-accent-soft)' : 'var(--color-surface)',
              color: 'var(--color-text)',
            }}
          >
            {options[key].label}
          </button>
        ))}
      </div>
    </div>
  )
}

// ── Fabric chip ───────────────────────────────────────────────────────────────

function FabricChip({
  fabric, active, onSelect,
}: { fabric: FabricWithUrl; active: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className="flex items-center gap-2.5 p-2 rounded-xl border transition-all text-left shrink-0 md:shrink"
      style={{
        borderColor: active ? 'var(--color-accent)' : 'var(--color-border)',
        backgroundColor: active ? 'var(--color-accent-soft)' : 'var(--color-surface)',
        fontFamily: 'var(--font-sans)',
        minWidth: '10rem',
        boxShadow: active ? '0 0 0 1px var(--color-accent)' : 'none',
      }}
    >
      {/* Thumbnail */}
      <div
        className="w-10 h-10 rounded-lg overflow-hidden shrink-0"
        style={{ backgroundColor: 'var(--color-surface-muted)' }}
      >
        {fabric.imageUrl && (
          <img src={fabric.imageUrl} alt={fabric.name} className="w-full h-full object-cover" />
        )}
      </div>

      {/* Name + repeat */}
      <div className="flex-1 min-w-0">
        <p className="text-xs font-semibold truncate" style={{ color: 'var(--color-text)' }}>
          {fabric.name}
        </p>
        <p className="text-xs truncate" style={{ color: 'var(--color-text-muted)' }}>
          {fabric.repeat_width_cm && fabric.repeat_height_cm
            ? `${fabric.repeat_width_cm} × ${fabric.repeat_height_cm} cm`
            : 'No repeat set'}
        </p>
      </div>

      {active && <CheckCircle2 size={14} style={{ color: 'var(--color-accent)', flexShrink: 0 }} />}
    </button>
  )
}
