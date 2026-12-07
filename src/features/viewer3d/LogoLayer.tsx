/**
 * Draws logos on the cloth and lets them be dragged.
 *
 * Each logo is a second skin over the garment piece it sits on: the picture is
 * placed in the piece's pattern coordinates, so it bends with the cloth, keeps
 * its true size, and moving it only changes one small matrix.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { useThree, type ThreeEvent } from '@react-three/fiber'
import type { Piece } from '@/features/garments/surface'
import { AREAS, type Area, type ShirtFrames } from '@/features/garments/boys-shirt/placement'
import { insideBox, logoUvMatrix, type Box } from '@/features/designs/placement/measure'
import type { LogoArt } from '@/features/logos/logoArt'

export interface ViewerLogo {
  id: string
  area: Area
  box: Box
  art: LogoArt
}

interface Props {
  logos: ViewerLogo[]
  selectedId: string | null
  frames: ShirtFrames
  geometries: Record<string, THREE.BufferGeometry>
  onSelect: (id: string) => void
  onMove: (id: string, area: Area, x: number, y: number) => void
  /** the shirt itself */
  children: ReactNode
}

const OUTLINE_MM = 1.2
const FINGER_SLOP_MM = 8

interface SurfaceHit {
  area: Area
  x: number
  y: number
}

function pieceUnder(frames: ShirtFrames, hit: THREE.Intersection): SurfaceHit | null {
  if (!hit.uv || !hit.face || hit.faceIndex === undefined) return null
  for (const area of AREAS) {
    const piece = frames[area].pieces.find(p => p.name === hit.object.name)
    if (!piece) continue
    // sleeves are made of several pieces; only the outer one takes logos
    if (area.startsWith('sleeve') && !piece.triangles.includes(hit.faceIndex! * 3)) return null
    return { area, x: hit.uv.x + piece.dx, y: hit.uv.y + piece.dy }
  }
  return null
}

/** The nearest cloth facing the viewer (never the inside of the shirt). */
function firstSurface(frames: ShirtFrames, hits: THREE.Intersection[], direction: THREE.Vector3) {
  for (const hit of hits) {
    // buttons sit on top of the cloth: look through them
    if (!hit.object.visible || !hit.face || hit.object.name.startsWith('buttons')) continue
    const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
    if (normal.dot(direction) >= 0) continue
    return pieceUnder(frames, hit)
  }
  return null
}

export default function LogoLayer(props: Props) {
  const { logos, selectedId, frames, geometries, children } = props
  const root = useRef<THREE.Group>(null)
  const { gl, camera, raycaster } = useThree()
  const controls = useThree(s => s.controls) as unknown as { enabled: boolean } | null
  const latest = useRef(props)
  useLayoutEffect(() => { latest.current = props })
  const stopDrag = useRef<(() => void) | null>(null)
  useEffect(() => () => stopDrag.current?.(), [])

  function handlePointerDown(event: ThreeEvent<PointerEvent>) {
    if (event.button !== 0 || stopDrag.current) return
    const hit = firstSurface(frames, event.intersections, event.ray.direction)
    if (!hit) return

    const under = logos.filter(l => l.area === hit.area && insideBox(l.box, hit.x, hit.y, FINGER_SLOP_MM))
    const logo = under.find(l => l.id === selectedId) ?? under.at(-1)
    if (!logo) return // not on a logo: let the shirt rotate

    event.stopPropagation()
    if (controls) controls.enabled = false
    latest.current.onSelect(logo.id)

    // keep the grabbed point under the finger instead of jumping to the centre
    let grab = { area: hit.area, x: logo.box.x_mm - hit.x, y: logo.box.y_mm - hit.y }
    const pointerId = event.pointerId
    const start = { x: event.clientX, y: event.clientY }
    let moved = false
    const pointer = new THREE.Vector2()

    const move = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return
      if (!moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 4) return // a tap
      moved = true
      const rect = gl.domElement.getBoundingClientRect()
      pointer.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1,
      )
      raycaster.setFromCamera(pointer, camera)
      const next = firstSurface(
        latest.current.frames,
        raycaster.intersectObject(root.current!, true),
        raycaster.ray.direction,
      )
      if (!next) return
      if (next.area !== grab.area) grab = { area: next.area, x: 0, y: 0 }
      latest.current.onMove(logo.id, next.area, next.x + grab.x, next.y + grab.y)
    }

    const end = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      window.removeEventListener('pointerdown', end)
      if (controls) controls.enabled = true
      stopDrag.current = null
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
    // a second finger means pinch-zoom, so let go of the logo
    setTimeout(() => { if (stopDrag.current === end) window.addEventListener('pointerdown', end) })
    stopDrag.current = end
  }

  return (
    <group ref={root} onPointerDown={handlePointerDown}>
      {children}
      {logos.map((logo, order) =>
        frames[logo.area].pieces.map(piece => (
          <LogoSkin
            key={`${logo.id}-${piece.name}`}
            logo={logo}
            piece={piece}
            geometry={geometries[piece.name]}
            selected={logo.id === selectedId}
            order={order}
          />
        )),
      )}
    </group>
  )
}

function LogoSkin({
  logo, piece, geometry, selected, order,
}: {
  logo: ViewerLogo
  piece: Piece
  geometry: THREE.BufferGeometry
  selected: boolean
  order: number
}) {
  const invalidate = useThree(s => s.invalidate)

  // the same vertices, limited to the triangles of this piece
  const skin = useMemo(() => {
    const out = new THREE.BufferGeometry()
    for (const name of ['position', 'normal', 'uv']) out.setAttribute(name, geometry.attributes[name])
    const index = geometry.index!.array
    out.setIndex(piece.triangles.flatMap(t => [index[t], index[t + 1], index[t + 2]]))
    return out
  }, [geometry, piece])

  const material = useMemo(() => createLogoMaterial(logo.art.canvas), [logo.art])

  useEffect(() => () => skin.dispose(), [skin])
  useEffect(() => () => { material.map?.dispose(); material.dispose() }, [material])

  useLayoutEffect(() => {
    const m = logoUvMatrix(logo.box, piece.dx, piece.dy)
    material.map!.matrix.set(m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8])
    const uniforms = material.userData.uniforms as LogoUniforms
    uniforms.uSelected.value = selected ? 1 : 0
    uniforms.uMargin.value.set(OUTLINE_MM / logo.box.width_mm, OUTLINE_MM / logo.box.height_mm)
    invalidate()
  }, [material, logo.box, piece, selected, invalidate])

  return (
    <mesh
      geometry={skin}
      material={material}
      renderOrder={order + 1}
      userData={{ logo: true }}
      raycast={() => null}
    />
  )
}

export interface LogoUniforms {
  uSelected: { value: number }
  uMargin: { value: THREE.Vector2 }
  uOutline: { value: THREE.Color }
}

function createLogoMaterial(canvas: HTMLCanvasElement): THREE.MeshStandardMaterial {
  const map = new THREE.CanvasTexture(canvas)
  map.flipY = false // pattern UVs count downwards, like the picture
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  map.matrixAutoUpdate = false

  const accent = getComputedStyle(document.documentElement).getPropertyValue('--color-accent').trim()
  const uniforms: LogoUniforms = {
    uSelected: { value: 0 },
    uMargin: { value: new THREE.Vector2() },
    uOutline: { value: new THREE.Color(accent) },
  }

  const material = new THREE.MeshStandardMaterial({
    map,
    roughness: 0.75,
    metalness: 0,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  })
  material.userData.uniforms = uniforms
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.fragmentShader = 'uniform float uSelected;\nuniform vec2 uMargin;\nuniform vec3 uOutline;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', `
        vec2 outside = max(-vMapUv, vMapUv - 1.0);
        if (outside.x > uMargin.x * uSelected || outside.y > uMargin.y * uSelected) discard;
        #include <map_fragment>
        if (max(outside.x, outside.y) > 0.0) diffuseColor = vec4(uOutline, 1.0);
      `)
  }
  material.customProgramCacheKey = () => 'kidstudio-logo'
  return material
}
