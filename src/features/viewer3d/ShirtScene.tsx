import { Suspense, useMemo, useRef, useEffect, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, ContactShadows, Environment, Html } from '@react-three/drei'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import ShirtModel, { VIEW_SCALE } from './ShirtModel'
import LogoLayer, { type ViewerLogo } from './LogoLayer'
import ThumbnailCapture, { type CaptureFn } from './ThumbnailCapture'
import { useShirtMeshes } from './useShirtMeshes'
import { usePocketGeometries } from './usePocketGeometries'
import type { ShirtSelection } from '@/features/garments/boys-shirt/config'
import type { Trims } from '@/features/garments/boys-shirt/trims'
import type { Area } from '@/features/garments/boys-shirt/placement'
import { CAMERA_PRESETS, fitDistance, type PresetName } from './cameraPresets'

interface Props {
  texture: THREE.Texture | null
  selection: ShirtSelection
  trims: Trims
  /** the fabric's main colour */
  fabricHex: string
  activePreset: PresetName | null
  autoRotate: boolean
  /** turn the camera to look at a spot on the shirt; a new key repeats the move */
  focus?: ViewFocus | null
  /** the user rotated or zoomed by hand */
  onUserMove?: () => void
  logos?: LogoControls
  captureRef?: RefObject<CaptureFn | null>
  /** height in px of the strip at the bottom covered by the view buttons */
  bottomReserve?: number
  /** lets the page remember the camera before full screen and bring it back afterwards */
  viewRef?: RefObject<ViewMemory | null>
}

export interface ViewMemory {
  save: () => void
  restore: () => void
}

export interface ViewFocus {
  /** horizontal direction to look from */
  x: number
  z: number
  key: number
  /** zoom in on one spot: world position, direction to look from, and size */
  close?: { target: [number, number, number]; normal: [number, number, number]; size: number }
}

export interface LogoControls {
  items: ViewerLogo[]
  selectedId: string | null
  onSelect: (id: string) => void
  onMove: (id: string, area: Area, x: number, y: number) => void
}

function Shirt({
  texture, selection, trims, fabricHex, logos,
}: Pick<Props, 'texture' | 'selection' | 'trims' | 'fabricHex' | 'logos'>) {
  const { geometries: modelGeometries, frames } = useShirtMeshes(selection.sleeve, trims)
  const pockets = usePocketGeometries(frames)
  const geometries = useMemo(() => ({ ...modelGeometries, ...pockets }), [modelGeometries, pockets])
  const model = (
    <ShirtModel
      texture={texture}
      selection={selection}
      trims={trims}
      fabricHex={fabricHex}
      pockets={frames.front.pockets}
      pocketGeometries={pockets}
    />
  )
  if (!logos) return model

  return (
    <LogoLayer
      logos={logos.items}
      selectedId={logos.selectedId}
      onSelect={logos.onSelect}
      onMove={logos.onMove}
      frames={frames}
      geometries={geometries}
    >
      {model}
    </LogoLayer>
  )
}

/** Sets tone-mapping once on mount — keeps colours accurate and punchy. */
function RendererSetup() {
  const { gl } = useThree()
  useEffect(() => {
    gl.toneMapping = THREE.NeutralToneMapping // keeps fabric colours true
    gl.toneMappingExposure = 1
    gl.outputColorSpace = THREE.SRGBColorSpace
  }, [gl])
  return null
}

export default function ShirtScene({
  texture, selection, trims, fabricHex, activePreset, autoRotate, focus, onUserMove, logos, captureRef, bottomReserve = 0, viewRef,
}: Props) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null)
  const { camera, size: viewport } = useThree()

  // the camera travels around the shirt, never through it
  const goal = useRef<{ view: THREE.Spherical; target: THREE.Vector3 } | null>(null)
  const fullView = (position: THREE.Vector3) =>
    ({ view: new THREE.Spherical().setFromVector3(position), target: new THREE.Vector3() })

  useEffect(() => {
    if (controlsRef.current) controlsRef.current.minDistance = 1.6
  }, [])

  // remember / bring back the camera (used around full screen, so it never stays at an odd angle)
  const remembered = useRef<{ offset: THREE.Vector3; target: THREE.Vector3 } | null>(null)
  useEffect(() => {
    if (!viewRef) return
    viewRef.current = {
      save: () => {
        const controls = controlsRef.current
        if (controls) remembered.current = { offset: camera.position.clone().sub(controls.target), target: controls.target.clone() }
      },
      restore: () => {
        const was = remembered.current
        if (was) goal.current = { view: new THREE.Spherical().setFromVector3(was.offset), target: was.target.clone() }
      },
    }
    return () => { viewRef.current = null }
  }, [viewRef, camera])

  // The whole shirt must sit above the view buttons: step back if the screen is small, and
  // slide the picture up by half the strip the buttons cover (a view offset moves only what
  // is drawn, never the camera, so rotating and logo dragging are unaffected).
  const distance = fitDistance(viewport.width, viewport.height, bottomReserve + 8)
  useEffect(() => {
    const view = camera as THREE.PerspectiveCamera
    if (!view.isPerspectiveCamera) return
    view.setViewOffset(viewport.width, viewport.height, 0, bottomReserve / 2, viewport.width, viewport.height)
    return () => { view.clearViewOffset() }
  }, [camera, viewport.width, viewport.height, bottomReserve])

  useEffect(() => {
    if (!activePreset) return
    // 360° carries on from where you are, unless that is zoomed in on a logo
    const zoomed = (controlsRef.current?.target.lengthSq() ?? 0) > 0.001
    if (activePreset === 'auto' && !zoomed) return
    const p = CAMERA_PRESETS[activePreset === 'auto' ? 'front' : activePreset]
    goal.current = fullView(new THREE.Vector3(...p.position).setLength(distance))
  }, [activePreset, distance]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!focus) return
    if (focus.close) {
      const { target, normal, size } = focus.close
      // far enough back for the logo to fill most of a narrow or wide screen
      const fit = size / (2 * Math.tan(THREE.MathUtils.degToRad(23))) * 1.25
      const distance = THREE.MathUtils.clamp(fit / Math.min(1, viewport.width / viewport.height), 0.22, 1.8)
      goal.current = {
        view: new THREE.Spherical().setFromVector3(new THREE.Vector3(...normal).setLength(distance)),
        target: new THREE.Vector3(...target),
      }
      return
    }
    const side = new THREE.Vector2(focus.x, focus.z).normalize().multiplyScalar(Math.max(2.5, distance - 0.3))
    goal.current = fullView(new THREE.Vector3(side.x, 0.15, side.y))
    // only a new request moves the camera, not a resized window
  }, [focus]) // eslint-disable-line react-hooks/exhaustive-deps

  useFrame((_, delta) => {
    const controls = controlsRef.current
    const to = goal.current
    if (!to || !controls) return
    const step = 1 - Math.exp(-delta * 9)
    const now = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target))
    const turn = Math.atan2(Math.sin(to.view.theta - now.theta), Math.cos(to.view.theta - now.theta))
    now.theta += turn * step
    now.phi += (to.view.phi - now.phi) * step
    now.radius += (to.view.radius - now.radius) * step
    controls.target.lerp(to.target, step)

    const left = Math.abs(turn) + Math.abs(to.view.phi - now.phi) + Math.abs(to.view.radius - now.radius)
      + controls.target.distanceTo(to.target)
    if (left < 0.004) {
      now.copy(to.view)
      controls.target.copy(to.target)
      goal.current = null
    }
    // allow coming close only while looking at a spot on the surface
    const limit = to.target.lengthSq() > 0.001 ? 0.18 : 1.6
    controls.minDistance = goal.current ? Math.min(now.radius, limit) : limit
    camera.position.setFromSpherical(now).add(controls.target)
    controls.update()
  })

  return (
    <>
      <RendererSetup />

      {/* ── Environment (soft studio reflections on fabric) ──────────── */}
      <Environment preset="studio" environmentIntensity={0.5} />

      {/* ── Lighting ───────────────────────────────────────────────────── */}

      {/* Sky + ground hemisphere — warm overhead, warm bounce */}
      <hemisphereLight args={['#fff4e8', '#d4b896', 0.7]} />

      {/* Key light — large softbox, top-left front */}
      <directionalLight
        position={[-2.5, 4.5, 3]}
        intensity={2.2}
        color="#fff8ee"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={0.5}
        shadow-camera-far={20}
        shadow-camera-left={-2}
        shadow-camera-right={2}
        shadow-camera-top={2.5}
        shadow-camera-bottom={-2.5}
      />

      {/* Fill light — right side, cool-neutral, lower intensity */}
      <directionalLight position={[3.5, 1.5, -1]} intensity={0.7} color="#eaf2ff" />

      {/* Rim light — behind and below, lifts shirt off background */}
      <directionalLight position={[0.5, -1, -4]} intensity={0.5} color="#fff4ec" />

      {/* ── Shirt ──────────────────────────────────────────────────────── */}
      <Suspense
        fallback={
          <Html center>
            <span className="text-sm whitespace-nowrap" style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}>
              Loading shirt…
            </span>
          </Html>
        }
      >
        <group scale={VIEW_SCALE}>
          <Shirt texture={texture} selection={selection} trims={trims} fabricHex={fabricHex} logos={logos} />
        </group>
      </Suspense>
      {captureRef && <ThumbnailCapture captureRef={captureRef} />}

      {/* ── Soft ground shadow ─────────────────────────────────────────── */}
      <ContactShadows
        position={[0, -0.73, 0]}
        opacity={0.18}
        scale={3.5}
        blur={3}
        far={1.6}
        color="#b89870"
      />

      {/* ── Controls ───────────────────────────────────────────────────── */}
      {/* minDistance is not a prop: the camera moves above change it for close-ups */}
      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        maxDistance={6.5}
        minPolarAngle={Math.PI * 0.12}
        maxPolarAngle={Math.PI * 0.88}
        autoRotate={autoRotate}
        autoRotateSpeed={1.2}
        onStart={() => { goal.current = null; onUserMove?.() }}
        makeDefault
      />
    </>
  )
}
