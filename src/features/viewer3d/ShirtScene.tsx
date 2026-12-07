import { useRef, useEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, ContactShadows } from '@react-three/drei'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import ShirtModel from './ShirtModel'
import { CAMERA_PRESETS, type PresetName } from './cameraPresets'

interface Props {
  texture: THREE.Texture | null
  activePreset: PresetName
  autoRotate: boolean
}

export default function ShirtScene({ texture, activePreset, autoRotate }: Props) {
  const controlsRef = useRef<OrbitControlsImpl>(null)
  const { camera } = useThree()

  // Animate camera to preset position
  const targetPos = useRef(new THREE.Vector3(0, 0.5, 3.2))
  const targetLook = useRef(new THREE.Vector3(0, 0.5, 0))
  const animating = useRef(false)

  useEffect(() => {
    if (activePreset === 'auto') return
    const preset = CAMERA_PRESETS[activePreset]
    targetPos.current.set(...preset.position)
    targetLook.current.set(...preset.target)
    animating.current = true
  }, [activePreset])

  useFrame(() => {
    if (!animating.current) return
    const controls = controlsRef.current
    const cam = camera as THREE.PerspectiveCamera

    // Lerp camera position
    cam.position.lerp(targetPos.current, 0.1)

    // Lerp orbit target
    if (controls) {
      controls.target.lerp(targetLook.current, 0.1)
      controls.update()
    }

    // Stop animating when close enough
    if (cam.position.distanceTo(targetPos.current) < 0.005) {
      cam.position.copy(targetPos.current)
      if (controls) { controls.target.copy(targetLook.current); controls.update() }
      animating.current = false
    }
  })

  return (
    <>
      {/* ── Lighting ───────────────────────────────────────────────────── */}
      <ambientLight intensity={0.6} color="#fff8f0" />

      {/* Key light — top left, warm */}
      <directionalLight
        position={[-2.5, 4, 3]}
        intensity={1.4}
        color="#fff4e8"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={0.5}
        shadow-camera-far={20}
        shadow-camera-left={-3}
        shadow-camera-right={3}
        shadow-camera-top={3}
        shadow-camera-bottom={-3}
      />

      {/* Fill light — right side, cooler, dimmer */}
      <directionalLight position={[3, 2, -1]} intensity={0.5} color="#e8f0ff" />

      {/* Rim light — behind, lifts the shirt off background */}
      <directionalLight position={[0, 1, -4]} intensity={0.35} color="#fff8f0" />

      {/* ── Shirt ──────────────────────────────────────────────────────── */}
      <ShirtModel texture={texture} />

      {/* ── Ground shadow ──────────────────────────────────────────────── */}
      <ContactShadows
        position={[0, -0.72, 0]}
        opacity={0.22}
        scale={3}
        blur={2.5}
        far={1.5}
        color="#c8a882"
      />

      {/* ── Controls ───────────────────────────────────────────────────── */}
      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        minDistance={1.8}
        maxDistance={6}
        minPolarAngle={Math.PI * 0.15}
        maxPolarAngle={Math.PI * 0.85}
        autoRotate={autoRotate}
        autoRotateSpeed={1.4}
        makeDefault
      />
    </>
  )
}
