import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { UV_UNIT_CM } from '@/features/garments/boys-shirt/config'

interface ShirtTextureResult {
  texture: THREE.Texture | null
  loading: boolean
}

/**
 * Loads a fabric image as a texture that tiles at real-world scale: the model's
 * UVs are measured in the sewing pattern, so the image is drawn at exactly the
 * given centimetres. A null height follows the picture's own proportions.
 */
export function useShirtTexture(
  imageUrl: string | null,
  tileWidthCm: number,
  tileHeightCm: number | null,
): ShirtTextureResult {
  const [texture, setTexture] = useState<THREE.Texture | null>(null)
  const [loading, setLoading] = useState(false)
  const loaderRef = useRef(new THREE.TextureLoader())

  useEffect(() => {
    if (!imageUrl) { setTexture(null); return }

    let cancelled = false
    setLoading(true)
    loaderRef.current.load(
      imageUrl,
      (tex) => {
        if (cancelled) { tex.dispose(); return }
        const image = tex.image as HTMLImageElement
        const heightCm = tileHeightCm ?? tileWidthCm * (image.height / image.width)

        tex.flipY = false // glTF UV convention
        tex.wrapS = THREE.RepeatWrapping
        tex.wrapT = THREE.RepeatWrapping
        tex.colorSpace = THREE.SRGBColorSpace
        // mipmaps + anisotropic filtering keep fine checks crisp at an angle
        tex.generateMipmaps = true
        tex.minFilter = THREE.LinearMipmapLinearFilter
        tex.magFilter = THREE.LinearFilter
        tex.anisotropy = 16 // three.js caps this to what the device supports
        tex.repeat.set(UV_UNIT_CM / tileWidthCm, UV_UNIT_CM / heightCm)

        setTexture(tex)
        setLoading(false)
      },
      undefined,
      () => { if (!cancelled) setLoading(false) },
    )

    return () => { cancelled = true; setTexture(null) }
  }, [imageUrl, tileWidthCm, tileHeightCm])

  return { texture, loading }
}
