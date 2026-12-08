/** Screen looks for buttons, threads and pocket shading. Previews only. */
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import {
  buttonThreadFor, edgeLightFor, MODEL_BUTTON_HEX, topstitchFor, type Finish, type Trims,
} from '@/features/garments/boys-shirt/trims'

const FINISH: Record<Finish, THREE.MeshPhysicalMaterialParameters> = {
  matte: { roughness: 0.85, metalness: 0 },
  glossy: { roughness: 0.15, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05 },
  pearl: { roughness: 0.22, metalness: 0.2, clearcoat: 1, iridescence: 1, iridescenceIOR: 1.6 },
  wood: { roughness: 0.65, metalness: 0 },
  metal: { roughness: 0.28, metalness: 1 },
}

let grain: THREE.CanvasTexture | null = null

/** A drawn wood grain in light greys, so the chosen colour shows through. */
function woodGrain(): THREE.CanvasTexture {
  if (grain) return grain
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d')!
  const pixels = context.createImageData(size, size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const wave = y + 7 * Math.sin(x / 23) + 3 * Math.sin(x / 7 + y / 31)
      const value = 190 + 55 * Math.sin(wave / 3.2) * Math.sin(wave / 11 + 1) + ((x * 7 + y * 13) % 5) * 3
      pixels.data.set([value, value, value, 255], (y * size + x) * 4)
    }
  }
  context.putImageData(pixels, 0, 0)
  grain = new THREE.CanvasTexture(canvas)
  grain.colorSpace = THREE.SRGBColorSpace
  return grain
}

/** Drawn just in front of the cloth so it never flickers. */
const onTop = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }
const fading = { vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, ...onTop }

export function useTrimMaterials(trims: Trims, fabricHex: string) {
  const { buttonColour, buttonFinish, buttonThread, topstitch } = trims

  const materials = useMemo(() => {
    const colour = buttonColour ?? MODEL_BUTTON_HEX
    return {
      button: new THREE.MeshPhysicalMaterial({
        ...FINISH[buttonFinish], color: colour, map: buttonFinish === 'wood' ? woodGrain() : null,
      }),
      thread: new THREE.MeshStandardMaterial({ color: buttonThread ?? buttonThreadFor(colour), roughness: 0.75 }),
      stitching: new THREE.MeshStandardMaterial({
        color: topstitch ?? topstitchFor(fabricHex), roughness: 0.75, side: THREE.DoubleSide, ...onTop,
      }),
      shadow: new THREE.MeshBasicMaterial({ color: '#000000', side: THREE.DoubleSide, ...fading }),
      edge: new THREE.MeshBasicMaterial({
        color: '#ffffff', opacity: edgeLightFor(fabricHex), side: THREE.DoubleSide, ...fading,
      }),
    }
  }, [buttonColour, buttonFinish, buttonThread, topstitch, fabricHex])

  useEffect(() => () => Object.values(materials).forEach(m => m.dispose()), [materials])

  return materials
}
