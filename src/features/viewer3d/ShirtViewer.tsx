import { Suspense, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { Loader2 } from 'lucide-react'
import ShirtScene from './ShirtScene'
import ViewerOverlay from './ViewerOverlay'
import { useShirtTexture } from './useShirtTexture'
import { DEFAULT_PRESET, type PresetName } from './cameraPresets'
import type { FabricWithUrl } from '@/types/database'

interface Props {
  fabric: FabricWithUrl | null
  className?: string
}

export default function ShirtViewer({ fabric, className = '' }: Props) {
  const [activePreset, setActivePreset] = useState<PresetName>(DEFAULT_PRESET)

  const { texture, loading: textureLoading } = useShirtTexture(
    fabric?.imageUrl ?? null,
    fabric?.repeat_width_cm ?? null,
    fabric?.repeat_height_cm ?? null,
  )

  function handlePreset(p: PresetName) {
    setActivePreset(p)
  }

  return (
    <div className={`relative rounded-2xl overflow-hidden ${className}`}
      style={{ backgroundColor: 'var(--color-background)' }}>

      {/* Loading overlay — shown while texture is loading */}
      {textureLoading && (
        <div className="absolute inset-0 z-10 flex items-center justify-center gap-2 rounded-2xl"
          style={{ backgroundColor: 'rgba(250,247,242,0.80)' }}>
          <Loader2 size={20} className="animate-spin" style={{ color: 'var(--color-accent)' }} />
          <span className="text-sm" style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}>
            Loading fabric…
          </span>
        </div>
      )}

      {/* R3F Canvas */}
      <Canvas
        shadows
        camera={{ position: [0, 0.5, 3.2], fov: 42 }}
        dpr={[1, 2]}           // cap at 2× to protect mid-range phones
        gl={{ antialias: true, alpha: false }}
        style={{ background: 'var(--color-background)' }}
      >
        <Suspense fallback={null}>
          <ShirtScene
            texture={texture}
            activePreset={activePreset}
            autoRotate={activePreset === 'auto'}
          />
        </Suspense>
      </Canvas>

      {/* Camera preset buttons */}
      <ViewerOverlay activePreset={activePreset} onPreset={handlePreset} />
    </div>
  )
}
