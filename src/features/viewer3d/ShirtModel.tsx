import { useEffect, useLayoutEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useGLTF } from '@react-three/drei'
import { MODEL_URL, type ShirtSelection } from '@/features/garments/boys-shirt/config'
import { shownParts, type Trims } from '@/features/garments/boys-shirt/trims'
import type { PocketLayers } from '@/features/garments/boys-shirt/placement'
import { useTrimMaterials } from './trimMaterials'

interface Props {
  texture: THREE.Texture | null
  selection: ShirtSelection
  trims: Trims
  /** the fabric's main colour, for stitching and pocket edges */
  fabricHex: string
  pockets?: PocketLayers[]
  pocketGeometries: Record<string, THREE.BufferGeometry>
}

// Display size only: enlarges the real-size (metres) model to fill the scene.
export const VIEW_SCALE = 1.8

export default function ShirtModel({ texture, selection, trims, fabricHex, pockets, pocketGeometries }: Props) {
  // second argument off: the file is not Draco-compressed, so no decoder download
  const { scene } = useGLTF(MODEL_URL, false)
  const model = useMemo(() => scene.clone(true), [scene])
  const fabric = useFabricMaterial(texture)
  const trim = useTrimMaterials(trims, fabricHex)

  const materialFor = (name: string): THREE.Material => {
    const kind = name.split('_')[0]
    return kind === 'buttons' ? trim.button
      : kind === 'thread' ? trim.thread
        : kind === 'stitching' ? trim.stitching
          : kind === 'shadow' ? trim.shadow
            : kind === 'edge' ? trim.edge
              : fabric
  }

  useLayoutEffect(() => {
    const visible = new Set(shownParts(selection, trims))
    model.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return
      node.visible = visible.has(node.name)
      node.material = materialFor(node.name)
    })
  }) // cheap, and every input above can change it

  // move the model's flap buttons (and their thread) with the pocket
  useLayoutEffect(() => {
    for (const { side, button } of pockets ?? []) {
      const turn = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(...button.from.normal), new THREE.Vector3(...button.to.normal),
      )
      const move = new THREE.Vector3(...button.to.position)
        .sub(new THREE.Vector3(...button.from.position).applyQuaternion(turn))
      for (const name of [`buttons_flap_${side}`, `thread_flap_${side}`]) {
        const node = model.getObjectByName(name)
        node?.quaternion.copy(turn)
        node?.position.copy(move)
      }
    }
  }, [model, pockets])

  return (
    <>
      <primitive object={model} />
      {Object.entries(pocketGeometries).map(([name, geometry]) => (
        <mesh key={name} name={name} geometry={geometry} material={materialFor(name)} />
      ))}
    </>
  )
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
