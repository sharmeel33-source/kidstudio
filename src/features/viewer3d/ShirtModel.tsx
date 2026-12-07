import { useEffect, useLayoutEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useGLTF } from '@react-three/drei'
import { MODEL_URL, visibleParts, type ShirtSelection } from '@/features/garments/boys-shirt/config'

interface Props {
  texture: THREE.Texture | null
  selection: ShirtSelection
}

// Display size only: enlarges the real-size (metres) model to fill the scene.
const VIEW_SCALE = 1.8

export default function ShirtModel({ texture, selection }: Props) {
  // second argument off: the file is not Draco-compressed, so no decoder download
  const { scene } = useGLTF(MODEL_URL, false)
  const model = useMemo(() => scene.clone(true), [scene])
  const fabric = useFabricMaterial(texture)

  useLayoutEffect(() => {
    const visible = new Set(visibleParts(selection))
    model.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return
      node.visible = visible.has(node.name)
      // cloth meshes carry the "fabric" material; buttons keep their own
      if ((node.material as THREE.Material).name === 'fabric') node.material = fabric
    })
  }, [model, fabric, selection])

  return <primitive object={model} scale={VIEW_SCALE} />
}

function useFabricMaterial(texture: THREE.Texture | null): THREE.MeshStandardMaterial {
  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({
      roughness: 0.8,
      metalness: 0,
      side: THREE.DoubleSide, // single-layer cloth: the inside must show too
    })
    m.name = 'fabric'
    return m
  }, [])

  useEffect(() => {
    mat.map = texture
    mat.color.set(texture ? '#ffffff' : '#e8ddd0')
    mat.needsUpdate = true
  }, [mat, texture])

  return mat
}
