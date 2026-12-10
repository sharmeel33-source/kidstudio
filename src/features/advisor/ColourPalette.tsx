/** The fabric's main colours, read from its picture. */
import { SectionTitle } from '@/features/designs/studio/controls'
import { colourNames, toHex } from './colour'
import type { FabricColours } from './pictures'

export default function ColourPalette({ colours }: { colours: FabricColours }) {
  if (colours === 'loading') return <div className="h-24 animate-pulse rounded-xl bg-surface-muted" />
  if (colours === 'error') {
    return <p className="text-sm text-text-muted">The fabric picture could not be read, so there are no colours to show.</p>
  }
  const names = colourNames(colours.map(c => c.rgb))
  return (
    <div className="flex flex-col gap-3">
      <SectionTitle>Fabric colours</SectionTitle>
      <div className="flex flex-wrap gap-3">
        {colours.map((c, i) => (
          <div key={toHex(c.rgb)} className="flex flex-col items-center gap-1 text-xs text-text-muted">
            <span className="h-11 w-11 rounded-full border border-border" style={{ backgroundColor: toHex(c.rgb) }} />
            {names[i]}
          </div>
        ))}
      </div>
      <p className="text-xs text-text-muted">Screen colours from your photo. Match them against real samples.</p>
    </div>
  )
}
