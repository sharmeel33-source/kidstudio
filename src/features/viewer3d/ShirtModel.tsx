import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import ProceduralShirt from './ProceduralShirt'

interface Props {
  texture: THREE.Texture | null
}

/**
 * HOW TO SWAP IN A REAL GLB:
 *   1. Copy boys-shirt.glb into public/models/
 *   2. Add a GlbShirt component using useGLTF('/models/boys-shirt.glb')
 *   3. Replace <ProceduralShirt .../> below with <GlbShirt texture={texture} />
 *   No other files need to change — texture and camera settings are unaffected.
 */
export default function ShirtModel({ texture }: Props) {
  const mat = useShirtMaterial(texture)
  return <ProceduralShirt material={mat} />
}

function useShirtMaterial(texture: THREE.Texture | null): THREE.MeshStandardMaterial {
  const mat = useMemo(() => new THREE.MeshStandardMaterial({
    roughness: 0.80,
    metalness: 0.0,
    side: THREE.DoubleSide,   // ensures both faces render regardless of winding
  }), [])

  useEffect(() => {
    mat.map = texture ?? null
    mat.color.set(texture ? '#ffffff' : '#e8ddd0')
    mat.needsUpdate = true
  }, [mat, texture])

  return mat
}
