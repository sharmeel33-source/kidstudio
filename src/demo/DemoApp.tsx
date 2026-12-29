/**
 * The public demo at /demo: three made-up shirts in 3D, read only. No sign-in, no
 * database, no storage and no AI (tests/demo.test.ts keeps it that way).
 */
import { Suspense, useMemo, useState } from 'react'
import ShirtViewer from '@/features/viewer3d/ShirtViewer'
import ViewerErrorBoundary from '@/features/viewer3d/ViewerErrorBoundary'
import { useShirtMeshes } from '@/features/viewer3d/useShirtMeshes'
import type { ViewerLogo } from '@/features/viewer3d/LogoLayer'
import { startingPlace } from '@/features/garments/boys-shirt/placement'
import { DEFAULT_PATCH } from '@/features/logos/effects/patch'
import { DEMO_DESIGNS, demoFabric, type DemoDesign } from './designs'

const nothing = () => {}

function Shirt({ design }: { design: DemoDesign }) {
  const fabric = useMemo(() => demoFabric(design), [design])
  const { frames } = useShirtMeshes(design.shirt.sleeve, design.trims)
  const logos = useMemo<ViewerLogo[]>(() => {
    const art = design.logo()
    const place = startingPlace(design.position, frames)
    const box = { x_mm: place.x, y_mm: place.y, width_mm: place.sizeMm, height_mm: place.sizeMm, rotation_deg: 0 }
    return [{ id: design.id, area: place.area, box, outer: box, art, method: null, colourCount: 3, patch: DEFAULT_PATCH }]
  }, [design, frames])

  return (
    <ShirtViewer className="h-full" fabric={fabric} selection={design.shirt} trims={design.trims}
      logos={{ items: logos, selectedId: null, onSelect: nothing, onMove: nothing }} />
  )
}

export default function DemoApp() {
  const [design, setDesign] = useState(DEMO_DESIGNS[0])

  return (
    <div className="min-h-dvh bg-background text-text">
      <header className="flex items-center justify-between gap-3 px-4 md:px-8 py-4 border-b border-border">
        <div>
          <p className="text-lg font-semibold" style={{ fontFamily: 'var(--font-heading)' }}>KIDSTUDIO AI</p>
          <p className="text-xs text-text-muted">From fabric to finished fashion</p>
        </div>
        <a href="/login" className="min-h-11 flex items-center rounded-xl border border-border px-4 text-sm font-medium">Sign in</a>
      </header>

      <main className="max-w-5xl mx-auto px-4 md:px-8 py-5">
        <h1 className="text-xl font-semibold" style={{ fontFamily: 'var(--font-heading)' }}>Demo</h1>
        <p className="text-sm text-text-muted mb-4">
          Three made-up designs to turn around in 3D. It is read only: nothing is saved and no AI is used.
          Accounts need approval.
        </p>

        <div className="grid gap-4 md:grid-cols-[1fr_16rem]">
          <div className="h-[60dvh] md:h-[70dvh] rounded-[14px] border border-border bg-surface overflow-hidden">
            <ViewerErrorBoundary key={design.id}>
              <Suspense fallback={<p className="h-full flex items-center justify-center text-sm text-text-muted" role="status">Loading the shirt…</p>}>
                <Shirt design={design} />
              </Suspense>
            </ViewerErrorBoundary>
          </div>
          <ul className="flex flex-col gap-2" aria-label="Demo designs">
            {DEMO_DESIGNS.map(d => (
              <li key={d.id}>
                <button type="button" aria-pressed={d.id === design.id} onClick={() => setDesign(d)}
                  className="w-full min-h-14 text-left rounded-[14px] border p-3 cursor-pointer"
                  style={{
                    borderColor: d.id === design.id ? 'var(--color-accent)' : 'var(--color-border)',
                    backgroundColor: d.id === design.id ? 'var(--color-accent-soft)' : 'var(--color-surface)',
                  }}>
                  <span className="block text-sm font-medium">{d.name}</span>
                  <span className="block text-xs text-text-muted">{d.note}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <p className="mt-6 text-xs text-text-muted">
          FICTIONAL demo designs, drawn in code.{' '}
          <a className="underline" href="https://sketchfab.com/3d-models/mens-caro-flannel-shirt-0af9b1465e8e46fa92e93f8bcad0a705" target="_blank" rel="noreferrer">3D shirt model</a>{' '}
          by funlab117 (Sketchfab), <a className="underline" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>, modified.
        </p>
      </main>
    </div>
  )
}
