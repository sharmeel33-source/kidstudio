import { useMemo } from 'react'
import * as THREE from 'three'
import { useGLTF } from '@react-three/drei'
import { MODEL_URL, type SleeveOption } from '@/features/garments/boys-shirt/config'
import { buildShirtFrames, withPockets } from '@/features/garments/boys-shirt/placement'
import type { Trims } from '@/features/garments/boys-shirt/trims'
import type { MeshData } from '@/features/garments/surface'

function plain(attribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): Float32Array {
  const out = new Float32Array(attribute.count * attribute.itemSize)
  for (let i = 0; i < attribute.count; i++) {
    for (let c = 0; c < attribute.itemSize; c++) out[i * attribute.itemSize + c] = attribute.getComponent(i, c)
  }
  return out
}

/** The model's geometry, and the logo areas for the chosen shirt. Suspends while loading. */
export function useShirtMeshes(sleeve: SleeveOption, trims: Trims) {
  const { scene } = useGLTF(MODEL_URL, false)

  const { geometries, meshes } = useMemo(() => {
    const geometries: Record<string, THREE.BufferGeometry> = {}
    const meshes: Record<string, MeshData> = {}
    scene.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return
      const geometry = node.geometry as THREE.BufferGeometry
      const { position, normal, uv } = geometry.attributes
      if (!position || !normal || !uv || !geometry.index) return
      geometries[node.name] = geometry
      meshes[node.name] = {
        positions: plain(position),
        normals: plain(normal),
        uvs: plain(uv),
        indices: geometry.index.array,
      }
    })
    return { geometries, meshes }
  }, [scene])

  const shirt = useMemo(() => buildShirtFrames(meshes, sleeve), [meshes, sleeve])
  // colours and finishes do not change the pockets' shape, so they are not listed
  const { pockets, pocketStyle, pocketSize } = trims
  const frames = useMemo(
    () => withPockets(shirt, trims),
    [shirt, pockets, pocketStyle, pocketSize], // eslint-disable-line react-hooks/exhaustive-deps
  )

  return { geometries, frames }
}
