import { useEffect, type RefObject } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import type { LogoUniforms } from '@/features/logos/effects/logoMaterial'

export type CaptureFn = () => string | null

const SIZE = 768

/** Lets the page take a small front-view picture of the design when it is saved. */
export default function ThumbnailCapture({ captureRef }: { captureRef: RefObject<CaptureFn | null> }) {
  const { gl, scene, camera } = useThree()

  useEffect(() => {
    captureRef.current = () => {
      // hide the selection outline for the picture
      const selected: LogoUniforms['uSelected'][] = []
      scene.traverse(node => {
        const uniforms = (node as THREE.Mesh).material
          && ((node as THREE.Mesh).material as THREE.Material).userData.uniforms as LogoUniforms | undefined
        if (uniforms && uniforms.uSelected.value) {
          selected.push(uniforms.uSelected)
          uniforms.uSelected.value = 0
        }
      })

      const source = gl.domElement
      const front = new THREE.PerspectiveCamera(46, source.width / source.height, 0.1, 100)
      front.position.set(0, 0.15, 2.8)
      front.lookAt(0, 0, 0)
      // step back on narrow screens so the sleeves are not cut off
      front.zoom = Math.min(1, front.aspect / 0.75)
      front.updateProjectionMatrix()
      gl.render(scene, front)

      // read the picture in the same moment, before the screen is refreshed
      const out = document.createElement('canvas')
      out.width = out.height = SIZE
      const context = out.getContext('2d')!
      context.fillStyle = getComputedStyle(document.documentElement)
        .getPropertyValue('--color-surface-muted').trim()
      context.fillRect(0, 0, SIZE, SIZE)
      const crop = Math.min(source.width, source.height * 0.7 * front.zoom)
      context.drawImage(source, (source.width - crop) / 2, (source.height - crop) / 2, crop, crop, 0, 0, SIZE, SIZE)

      selected.forEach(u => { u.value = 1 })
      gl.render(scene, camera)
      return out.toDataURL('image/jpeg', 0.88)
    }
    return () => { captureRef.current = null }
  }, [captureRef, gl, scene, camera])

  return null
}
