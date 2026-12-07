import { Suspense, useRef, useEffect, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, ContactShadows, Environment, Html } from '@react-three/drei'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import ShirtModel, { VIEW_SCALE } from './ShirtModel'
import LogoLayer, { type ViewerLogo } from './LogoLayer'
import ThumbnailCapture, { type CaptureFn } from './ThumbnailCapture'
import { useShirtMeshes } from './useShirtMeshes'
import type { ShirtSelection } from '@/features/garments/boys-shirt/config'
import type { Area } from '@/features/garments/boys-shirt/placement'
import { CAMERA_PRESETS, type PresetName } from './cameraPresets'

interface Props {
  texture: THREE.Texture | null
  selection: ShirtSelection
  activePreset: PresetName | null
  autoRotate: boolean
  /** turn the camera to look at a spot on the shirt; a new key repeats the move */
  focus?: ViewFocus | null
  /** the user rotated or zoomed by hand */
  onUserMove?: () => void
  logos?: LogoControls
  captureRef?: RefObject<CaptureFn | null>
}

export interface ViewFocus {
  /** horizontal direction to look from */
  x: number
  z: number
  key: number
}

export interface LogoControls {
  items: ViewerLogo[]
  selectedId: string | null
  onSelect: (id: string) => void
  onMove: (id: string, area: Area, x: number, y: number) => void
}

function Shirt({ texture, selection, logos }: Pick<Props, 'texture' | 'selection' | 'logos'>) {
  const { geometries, frames } = useShirtMeshes(selection.sleeve)
  const model = <ShirtModel texture={texture} selection={selection} />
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
  texture, selection, activePreset, autoRotate, focus, onUserMove, logos, captureRef,
}: Props) {
  const controlsRef = useRef<OrbitControlsImpl>(null)
  const { camera } = useThree()

  // the camera travels around the shirt, never through it
  const goal = useRef<THREE.Spherical | null>(null)

  useEffect(() => {
    if (!activePreset || activePreset === 'auto') return
    const p = CAMERA_PRESETS[activePreset]
    goal.current = new THREE.Spherical().setFromVector3(new THREE.Vector3(...p.position))
  }, [activePreset])

  useEffect(() => {
    if (!focus) return
    const side = new THREE.Vector2(focus.x, focus.z).normalize().multiplyScalar(2.5)
    goal.current = new THREE.Spherical().setFromVector3(new THREE.Vector3(side.x, 0.15, side.y))
  }, [focus])

  useFrame((_, delta) => {
    const to = goal.current
    if (!to) return
    const now = new THREE.Spherical().setFromVector3(camera.position)
    const step = 1 - Math.exp(-delta * 9)
    const turn = Math.atan2(Math.sin(to.theta - now.theta), Math.cos(to.theta - now.theta))
    now.theta += turn * step
    now.phi += (to.phi - now.phi) * step
    now.radius += (to.radius - now.radius) * step
    if (Math.abs(turn) + Math.abs(to.phi - now.phi) + Math.abs(to.radius - now.radius) < 0.004) {
      now.copy(to)
      goal.current = null
    }
    camera.position.setFromSpherical(now)
    controlsRef.current?.update()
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
          <Shirt texture={texture} selection={selection} logos={logos} />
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
      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        minDistance={1.6}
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
