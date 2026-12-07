import { useMemo } from 'react'
import * as THREE from 'three'

interface Props {
  material: THREE.Material
}

/**
 * Boys' shirt silhouette built as a single ExtrudeGeometry:
 * body + collar + both short sleeves as one continuous outline.
 * Front/back faces are the shirt shape; sides are the extrusion thickness.
 *
 * Shape coordinates are in Three.js units.  The body spans ±0.44 in X and
 * -0.70 → +0.70 in Y; total shoulder-to-cuff width is ±0.90.
 * 1 Three.js unit ≈ ~20 cm at this scale.
 *
 * Replace this with a real GLB by editing ShirtModel.tsx — no other changes needed.
 */
export default function ProceduralShirt({ material }: Props) {
  const geometry = useMemo(() => buildShirtGeo(), [])
  return <mesh geometry={geometry} material={material} castShadow receiveShadow />
}

function buildShirtGeo(): THREE.BufferGeometry {
  const shape = new THREE.Shape()

  // ── outline, counter-clockwise (y-up) ───────────────────────────────────
  shape.moveTo(-0.44, -0.70)   // bottom-left hem
  shape.lineTo( 0.44, -0.70)   // bottom-right hem
  shape.lineTo( 0.44,  0.36)   // right side seam up to armhole

  // Right armhole step → sleeve
  shape.lineTo( 0.52,  0.36)   // step out to sleeve base
  shape.lineTo( 0.90,  0.26)   // right sleeve outer bottom
  shape.lineTo( 0.90,  0.46)   // right sleeve outer top
  shape.lineTo( 0.52,  0.56)   // right shoulder

  // Collar / neck
  shape.lineTo( 0.18,  0.59)   // neck slope right
  shape.lineTo( 0.12,  0.70)   // collar right
  shape.lineTo(-0.12,  0.70)   // collar top
  shape.lineTo(-0.18,  0.59)   // neck slope left
  shape.lineTo(-0.52,  0.56)   // left shoulder

  // Left sleeve
  shape.lineTo(-0.90,  0.46)   // left sleeve outer top
  shape.lineTo(-0.90,  0.26)   // left sleeve outer bottom
  shape.lineTo(-0.52,  0.36)   // left armhole

  shape.lineTo(-0.44,  0.36)   // back to body
  shape.lineTo(-0.44, -0.70)   // left side seam

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.22,
    bevelEnabled: false,
  })

  // Centre depth so shirt sits at z=0
  geo.translate(0, 0, -0.11)

  return geo
}
