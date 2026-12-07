import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'

// Real-world reference size of the shirt placeholder, in centimetres.
// When a proper .glb is used, its UVs should be calibrated to these same
// dimensions so texture scaling stays correct.
export const SHIRT_BODY_CM = { width: 32, height: 42 }

interface ShirtTextureResult {
  texture: THREE.Texture | null
  loading: boolean
}

/**
 * Loads a fabric image URL as a Three.js texture and sets the UV repeat so
 * the pattern tiles at real-world scale (cm), based on the shirt's reference
 * dimensions and the fabric's pattern repeat size.
 *
 * If repeat dimensions are null (no-repeat fabric), the texture covers the
 * shirt once (1×1 tile).
 */
export function useShirtTexture(
  imageUrl: string | null,
  repeatWidthCm: number | null,
  repeatHeightCm: number | null,
): ShirtTextureResult {
  const [texture, setTexture] = useState<THREE.Texture | null>(null)
  const [loading, setLoading] = useState(false)
  const loaderRef = useRef(new THREE.TextureLoader())

  useEffect(() => {
    if (!imageUrl) { setTexture(null); return }

    setLoading(true)
    loaderRef.current.load(
      imageUrl,
      (tex) => {
        tex.wrapS = THREE.RepeatWrapping
        tex.wrapT = THREE.RepeatWrapping
        tex.minFilter = THREE.LinearMipmapLinearFilter
        tex.magFilter = THREE.LinearFilter
        tex.generateMipmaps = true
        tex.colorSpace = THREE.SRGBColorSpace

        const repeatX = repeatWidthCm  ? SHIRT_BODY_CM.width  / repeatWidthCm  : 1
        const repeatY = repeatHeightCm ? SHIRT_BODY_CM.height / repeatHeightCm : 1
        tex.repeat.set(repeatX, repeatY)

        setTexture(tex)
        setLoading(false)
      },
      undefined,
      () => { setLoading(false) },
    )

    return () => { setTexture(null) }
  }, [imageUrl, repeatWidthCm, repeatHeightCm])

  return { texture, loading }
}
