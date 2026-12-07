import { Suspense, useRef, useEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, ContactShadows, Environment, Html } from '@react-three/drei'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import ShirtModel from './ShirtModel'
import type { ShirtSelection } from '@/features/garments/boys-shirt/config'
import { CAMERA_PRESETS, type PresetName } from './cameraPresets'

interface Props {
  texture: THREE.Texture | null
  selection: ShirtSelection
  activePreset: PresetName
  autoRotate: boolean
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

export default function ShirtScene({ texture, selection, activePreset, autoRotate }: Props) {
  const controlsRef = useRef<OrbitControlsImpl>(null)
  const { camera } = useThree()

  const targetPos  = useRef(new THREE.Vector3(0, 0.15, 2.8))
  const targetLook = useRef(new THREE.Vector3(0, 0, 0))
  const animating  = useRef(false)

  useEffect(() => {
    if (activePreset === 'auto') return
    const p = CAMERA_PRESETS[activePreset]
    targetPos.current.set(...p.position)
    targetLook.current.set(...p.target)
    animating.current = true
  }, [activePreset])

  useFrame(() => {
    if (!animating.current) return
    const cam = camera as THREE.PerspectiveCamera
    cam.position.lerp(targetPos.current, 0.1)
    controlsRef.current?.target.lerp(targetLook.current, 0.1)
    controlsRef.current?.update()
    if (cam.position.distanceTo(targetPos.current) < 0.004) {
      cam.position.copy(targetPos.current)
      controlsRef.current?.target.copy(targetLook.current)
      controlsRef.current?.update()
      animating.current = false
    }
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
        <ShirtModel texture={texture} selection={selection} />
      </Suspense>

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
        makeDefault
      />
    </>
  )
}
