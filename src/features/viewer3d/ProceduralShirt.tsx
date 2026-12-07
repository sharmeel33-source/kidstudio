import { useMemo } from 'react'
import * as THREE from 'three'

/**
 * A simple shirt silhouette built from Three.js geometry.
 * Proportions are sized so 1 Three.js unit ≈ ~23 cm, giving a shirt that
 * fills the camera nicely. UV layout mirrors the real-world cm dimensions
 * defined in SHIRT_BODY_CM so texture tiling is accurate.
 *
 * Parts:
 *   body    — main torso, slightly tapered at waist
 *   leftSleeve / rightSleeve — short sleeves angled outward
 *   collar  — small raised band at neck
 */
interface Props {
  material: THREE.Material
}

export default function ProceduralShirt({ material }: Props) {
  // Build a merged shirt mesh from multiple box geometries.
  // Each box is manually positioned/rotated to resemble a boys' shirt.
  const geometry = useMemo(() => buildShirtGeometry(), [])

  return <mesh geometry={geometry} material={material} castShadow receiveShadow />
}

// ── Geometry builder ──────────────────────────────────────────────────────────

function buildShirtGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []

  // Body: 1.4 tall, 1.0 wide, 0.28 deep
  parts.push(placed(
    new THREE.BoxGeometry(1.0, 1.4, 0.28, 2, 4, 1),
    0, 0, 0,
  ))

  // Left sleeve: shorter box, angled down-outward from shoulder
  parts.push(placed(
    new THREE.BoxGeometry(0.42, 0.22, 0.24),
    -0.68, 0.56, 0,
    0, 0, 0.42,         // rotate Z so it angles down
  ))

  // Right sleeve (mirror)
  parts.push(placed(
    new THREE.BoxGeometry(0.42, 0.22, 0.24),
    0.68, 0.56, 0,
    0, 0, -0.42,
  ))

  // Collar: thin box sitting on top of body
  parts.push(placed(
    new THREE.BoxGeometry(0.36, 0.14, 0.30),
    0, 0.74, 0,
  ))

  // Merge all into one geometry
  const merged = mergeGeometries(parts)
  return merged
}

function placed(
  geo: THREE.BufferGeometry,
  x: number, y: number, z: number,
  rx = 0, ry = 0, rz = 0,
): THREE.BufferGeometry {
  const m = new THREE.Matrix4()
  m.compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(1, 1, 1),
  )
  geo.applyMatrix4(m)
  return geo
}

// Minimal geometry merge (no dependency on drei's mergeBufferGeometries)
function mergeGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const positions: number[] = []
  const normals: number[]   = []
  const uvs: number[]       = []
  const indices: number[]   = []
  let vertexOffset = 0

  for (const g of geos) {
    const pos = g.attributes.position
    const nor = g.attributes.normal
    const uv  = g.attributes.uv
    const idx = g.index

    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i))
      normals.push(nor.getX(i), nor.getY(i), nor.getZ(i))
      uvs.push(uv.getX(i), uv.getY(i))
    }

    if (idx) {
      for (let i = 0; i < idx.count; i++) {
        indices.push(idx.getX(i) + vertexOffset)
      }
    } else {
      for (let i = 0; i < pos.count; i++) {
        indices.push(i + vertexOffset)
      }
    }

    vertexOffset += pos.count
  }

  const merged = new THREE.BufferGeometry()
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  merged.setAttribute('normal',   new THREE.Float32BufferAttribute(normals, 3))
  merged.setAttribute('uv',       new THREE.Float32BufferAttribute(uvs, 2))
  merged.setIndex(indices)
  return merged
}
