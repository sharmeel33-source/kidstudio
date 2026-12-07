import { Suspense, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { Loader2 } from 'lucide-react'
import ShirtScene from './ShirtScene'
import ViewerOverlay from './ViewerOverlay'
import ViewerErrorBoundary from './ViewerErrorBoundary'
import { useShirtTexture } from './useShirtTexture'
import { EXAMPLE_PLAIN_CM, tileSizeCm } from '@/features/fabrics/processing/scale'
import { DEFAULT_PRESET, type PresetName } from './cameraPresets'
import type { FabricWithUrl } from '@/types/database'
import type { ShirtSelection } from '@/features/garments/boys-shirt/config'

interface Props {
  fabric: FabricWithUrl | null
  selection: ShirtSelection
  className?: string
}

export default function ShirtViewer({ fabric, selection, className = '' }: Props) {
  const [activePreset, setActivePreset] = useState<PresetName>(DEFAULT_PRESET)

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
              activePreset={activePreset}
              autoRotate={activePreset === 'auto'}
            />
          </Suspense>
        </Canvas>
      </ViewerErrorBoundary>

      {/* Camera preset buttons */}
      <ViewerOverlay activePreset={activePreset} onPreset={setActivePreset} />
    </div>
  )
}
