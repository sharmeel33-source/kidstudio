import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import ProceduralShirt from './ProceduralShirt'

interface Props {
  texture: THREE.Texture | null
}

/**
 * Renders the shirt model.
 *
 * HOW TO SWAP IN A REAL GLB:
 *   1. Copy boys-shirt.glb into public/models/
 *   2. Replace <ProceduralShirt material={mat} /> below with:
 *        <GlbShirt texture={texture} />
 *   3. Implement GlbShirt using useGLTF('/models/boys-shirt.glb')
 *   No other files need to change.
 */
export default function ShirtModel({ texture }: Props) {
  const mat = useShirtMaterial(texture)
  return <ProceduralShirt material={mat} />
}

function useShirtMaterial(texture: THREE.Texture | null): THREE.MeshStandardMaterial {
  const mat = useMemo(() => new THREE.MeshStandardMaterial({
    roughness: 0.85,
    metalness: 0.0,
    side: THREE.FrontSide,
  }), [])

  useEffect(() => {
    mat.map = texture ?? null
    if (!texture) mat.color.set('#e8ddd0')
    else mat.color.set('#ffffff')
    mat.needsUpdate = true
  }, [mat, texture])

  return mat
}
