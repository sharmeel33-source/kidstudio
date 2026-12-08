import { useEffect, useLayoutEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useGLTF } from '@react-three/drei'
import { MODEL_URL, type ShirtSelection } from '@/features/garments/boys-shirt/config'
import { shownParts, type Trims } from '@/features/garments/boys-shirt/trims'
import { useTrimMaterials } from './trimMaterials'

interface Props {
  texture: THREE.Texture | null
  selection: ShirtSelection
  trims: Trims
  /** the fabric's main colour, for stitching and pocket edges */
  fabricHex: string
}

// Display size only: enlarges the real-size (metres) model to fill the scene.
export const VIEW_SCALE = 1.8

/** Shadow and edge-light strength is stored in the model's UVs; turn it into vertex colour. */
function addFade(geometry: THREE.BufferGeometry) {
  if (geometry.attributes.color) return
  const uv = geometry.attributes.uv
  const colour = new Float32Array(uv.count * 4).fill(1)
  for (let i = 0; i < uv.count; i++) colour[i * 4 + 3] = uv.getX(i)
  geometry.setAttribute('color', new THREE.BufferAttribute(colour, 4))
}

export default function ShirtModel({ texture, selection, trims, fabricHex }: Props) {
  // second argument off: the file is not Draco-compressed, so no decoder download
  const { scene } = useGLTF(MODEL_URL, false)
  const model = useMemo(() => scene.clone(true), [scene])
  const fabric = useFabricMaterial(texture)
  const trim = useTrimMaterials(trims, fabricHex)

  useLayoutEffect(() => {
    const visible = new Set(shownParts(selection, trims))
    model.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return
      node.visible = visible.has(node.name)
      const kind = node.name.split('_')[0]
      if (kind === 'shadow' || kind === 'edge') addFade(node.geometry)
      node.material = kind === 'buttons' ? trim.button
        : kind === 'thread' ? trim.thread
          : kind === 'stitching' ? trim.stitching
            : kind === 'shadow' ? trim.shadow
              : kind === 'edge' ? trim.edge
                : fabric
    })
  }, [model, fabric, trim, selection, trims])

  return <primitive object={model} />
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
