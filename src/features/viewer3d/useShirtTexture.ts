import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { UV_UNIT_CM } from '@/features/garments/boys-shirt/config'

/**
 * Preview width of one photo tile when a fabric has no repeat size saved.
 * An example value only — the viewer tells the user the scale is not real.
 */
export const EXAMPLE_REPEAT_CM = 10

interface ShirtTextureResult {
  texture: THREE.Texture | null
  loading: boolean
}

/**
 * Loads a fabric image as a texture that tiles at real-world scale: the model's
 * UVs are measured in the sewing pattern, so one tile = the fabric's repeat (cm).
 * A missing side is taken from the photo's own proportions.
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

    let cancelled = false
    setLoading(true)
    loaderRef.current.load(
      imageUrl,
      (tex) => {
        if (cancelled) { tex.dispose(); return }
        const image = tex.image as HTMLImageElement
        const aspect = image.height / image.width
        const widthCm = repeatWidthCm
          ?? (repeatHeightCm ? repeatHeightCm / aspect : EXAMPLE_REPEAT_CM)
        const heightCm = repeatHeightCm ?? widthCm * aspect

        tex.flipY = false // glTF UV convention
        tex.wrapS = THREE.RepeatWrapping
        tex.wrapT = THREE.RepeatWrapping
        tex.colorSpace = THREE.SRGBColorSpace
        tex.anisotropy = 8
        tex.repeat.set(UV_UNIT_CM / widthCm, UV_UNIT_CM / heightCm)

        setTexture(tex)
        setLoading(false)
      },
      undefined,
      () => { if (!cancelled) setLoading(false) },
    )

    return () => { cancelled = true; setTexture(null) }
  }, [imageUrl, repeatWidthCm, repeatHeightCm])

  return { texture, loading }
}
