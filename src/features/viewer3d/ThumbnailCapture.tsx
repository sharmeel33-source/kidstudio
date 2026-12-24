import { useEffect, type RefObject } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import type { LogoUniforms } from '@/features/logos/effects/logoMaterial'

/** Takes a square front-view picture of the design, `size` pixels wide (default: the saved preview size). */
export type CaptureFn = (size?: number) => string | null

/** The picture saved with a design (also what Marketing pictures are made from). */
export const PREVIEW_SIZE = 1024
/** The "Save HD picture" size. Most phones can draw this; if not, the picture is smaller, never missing. */
export const HD_SIZE = 2048

/** Vertical field of view of the picture: the shirt (and both sleeves) sits inside the frame. */
const FOV = 46
const FRAME = 0.75 // fraction of the camera's full view height shown (keeps the sleeves in)

/** Lets the page take a front-view picture of the design, drawn fresh at the size asked for. */
export default function ThumbnailCapture({ captureRef }: { captureRef: RefObject<CaptureFn | null> }) {
  const { gl, scene, camera } = useThree()

  useEffect(() => {
    captureRef.current = (requested = PREVIEW_SIZE) => {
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

      // draw into a square the size asked for (not the small on-screen canvas), then put the screen back
      const gl2 = gl.getContext()
      const limit = Math.min(gl2.getParameter(gl2.MAX_RENDERBUFFER_SIZE) as number, gl2.getParameter(gl2.MAX_TEXTURE_SIZE) as number)
      const size = Math.max(256, Math.min(requested, limit))
      const before = gl.getSize(new THREE.Vector2())
      const ratio = gl.getPixelRatio()
      gl.setPixelRatio(1)
      gl.setSize(size, size, false)

      const front = new THREE.PerspectiveCamera(
        THREE.MathUtils.radToDeg(2 * Math.atan(FRAME * Math.tan(THREE.MathUtils.degToRad(FOV / 2)))), 1, 0.1, 100,
      )
      front.position.set(0, 0.15, 2.8)
      front.lookAt(0, 0, 0)
      gl.render(scene, front)

      // read the picture in the same moment, before the screen is refreshed
      const out = document.createElement('canvas')
      out.width = out.height = size
      const context = out.getContext('2d')!
      context.fillStyle = getComputedStyle(document.documentElement)
        .getPropertyValue('--color-surface-muted').trim() || '#F4EEE5'
      context.fillRect(0, 0, size, size)
      context.drawImage(gl.domElement, 0, 0, size, size)

      gl.setPixelRatio(ratio)
      gl.setSize(before.x, before.y, false)
      selected.forEach(u => { u.value = 1 })
      gl.render(scene, camera)
      return out.toDataURL('image/jpeg', size > PREVIEW_SIZE ? 0.93 : 0.9)
    }
    return () => { captureRef.current = null }
  }, [captureRef, gl, scene, camera])

  return null
}
