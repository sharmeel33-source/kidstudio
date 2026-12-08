import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { ShirtFrames } from '@/features/garments/boys-shirt/placement'
import type { PocketPart } from '@/features/garments/boys-shirt/pocket'

function toGeometry({ data, fade }: PocketPart): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry()
  const set = (name: string, values: ArrayLike<number>, size: number) =>
    geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(values), size))
  set('position', data.positions, 3)
  set('normal', data.normals, 3)
  set('uv', data.uvs, 2)
  if (fade) set('color', fade, 4)
  geometry.setIndex(Array.from(data.indices))
  return geometry
}

/** The drawn pockets as 3D shapes, freed again when they change. */
export function usePocketGeometries(frames: ShirtFrames): Record<string, THREE.BufferGeometry> {
  const pockets = frames.front.pockets
  const geometries = useMemo(
    () => Object.fromEntries((pockets ?? []).flatMap(p => Object.entries(p.parts))
      .map(([name, part]) => [name, toGeometry(part)])),
    [pockets],
  )
  useEffect(() => () => Object.values(geometries).forEach(g => g.dispose()), [geometries])
  return geometries
}
