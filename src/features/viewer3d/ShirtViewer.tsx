import { Suspense, useState, type RefObject } from 'react'
import { Canvas } from '@react-three/fiber'
import { Loader2 } from 'lucide-react'
import ShirtScene, { type LogoControls, type ViewFocus } from './ShirtScene'
import type { CaptureFn } from './ThumbnailCapture'
import ViewerOverlay from './ViewerOverlay'
import ViewerErrorBoundary from './ViewerErrorBoundary'
import { useShirtTexture } from './useShirtTexture'
import { EXAMPLE_PLAIN_CM, tileSizeCm } from '@/features/fabrics/processing/scale'
import { DEFAULT_PRESET, type PresetName } from './cameraPresets'
import type { FabricWithUrl } from '@/types/database'
import type { ShirtSelection } from '@/features/garments/boys-shirt/config'
import type { Trims } from '@/features/garments/boys-shirt/trims'
import { toHex } from '@/features/advisor/colour'
import { useFabricColours } from '@/features/advisor/pictures'

/** The model's own cloth colour, used when no fabric is chosen. */
const NO_FABRIC_HEX = '#e8ddd0'

interface Props {
  fabric: FabricWithUrl | null
  selection: ShirtSelection
  trims: Trims
  className?: string
  logos?: LogoControls
  focus?: ViewFocus | null
  captureRef?: RefObject<CaptureFn | null>
  /** the user picked one of the whole-shirt views */
  onFullView?: () => void
}

export default function ShirtViewer({ fabric, selection, trims, className = '', logos, focus, captureRef, onFullView }: Props) {
  const [activePreset, setActivePreset] = useState<PresetName | null>(DEFAULT_PRESET)

  // turning to a logo leaves the fixed views, so their buttons un-highlight
  const [seenFocus, setSeenFocus] = useState(focus?.key)
  if (focus?.key !== seenFocus) {
    setSeenFocus(focus?.key)
    setActivePreset(null)
  }

  const colours = useFabricColours(fabric?.storage_path ?? null, fabric?.imageUrl ?? null)
  const fabricHex = Array.isArray(colours) && colours[0] ? toHex(colours[0].rgb) : NO_FABRIC_HEX

  const tile = fabric ? tileSizeCm(fabric) : null
  const { texture, loading: textureLoading } = useShirtTexture(
    fabric?.imageUrl ?? null,
    tile?.widthCm ?? EXAMPLE_PLAIN_CM,
    tile?.heightCm ?? null,
  )

  return (
    // Warm studio-backdrop gradient — canvas is transparent so this shows through
    <div
      className={`relative rounded-2xl overflow-hidden ${className}`}
      style={{
        background: 'radial-gradient(ellipse at 50% 22%, #f5ede0 0%, #faf7f2 55%, #e9dfd0 100%)',
      }}
    >
      {/* Texture-loading overlay */}
      {textureLoading && (
        <div className="absolute inset-0 z-10 flex items-center justify-center gap-2">
          <Loader2 size={20} className="animate-spin" style={{ color: 'var(--color-accent)' }} />
          <span className="text-sm" style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}>
            Loading fabric…
          </span>
        </div>
      )}

      {tile?.isExample && (
        <p
          className="absolute top-3 left-3 right-3 z-10 mx-auto w-fit rounded-full px-3 py-1.5 text-xs text-center"
          style={{ fontFamily: 'var(--font-sans)', backgroundColor: 'var(--color-accent-soft)', color: 'var(--color-text)' }}
        >
          Scale is an example only. Edit the fabric to add its real size.
        </p>
      )}

      {/* R3F Canvas — alpha:true so CSS gradient shows as background */}
      <ViewerErrorBoundary>
        <Canvas
          shadows
          camera={{ position: [0, 0.15, 2.8], fov: 46 }}
          dpr={[1, 2]}
          gl={{
            antialias: true,
            alpha: true,
            powerPreference: 'default',
          }}
          style={{ width: '100%', height: '100%' }}
        >
          <Suspense fallback={null}>
            <ShirtScene
              texture={texture}
              selection={selection}
              trims={trims}
              fabricHex={fabricHex}
              activePreset={activePreset}
              autoRotate={activePreset === 'auto'}
              focus={focus}
              onUserMove={() => setActivePreset(current => (current === 'auto' ? current : null))}
              logos={logos && {
                ...logos,
                onSelect: id => { setActivePreset(null); logos.onSelect(id) },
              }}
              captureRef={captureRef}
            />
          </Suspense>
        </Canvas>
      </ViewerErrorBoundary>

      {/* Camera preset buttons */}
      <ViewerOverlay activePreset={activePreset} onPreset={p => { onFullView?.(); setActivePreset(p) }} />
    </div>
  )
}
