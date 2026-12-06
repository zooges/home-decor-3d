import { ContactShadows, Environment, Lightformer, OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Component, type ReactNode, useEffect, useRef } from 'react'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { ANCHORS, CAMERA_PRESETS } from '../catalog/anchors'
import { useDecorStore } from '../store/useDecorStore'
import type { LightingPresetId } from '../types/decor'
import { resetPointerCursor } from './cursorManager'
import { FurnitureSlot } from './FurnitureSlot'
import { Room } from './Room'

class SceneErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode }) {
    super(props)
    this.state = { hasError: false, message: '' }
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="canvas-fallback">
          <h2>3D 视图未能初始化</h2>
          <p>{this.state.message || '请检查浏览器 WebGL 支持状态后刷新重试。'}</p>
        </div>
      )
    }
    return this.props.children
  }
}

interface LightingConfig {
  background: string
  ambientIntensity: number
  ambientColor: string
  hemiSky: string
  hemiGround: string
  hemiIntensity: number
  sunPos: [number, number, number]
  sunIntensity: number
  sunColor: string
  fillIntensity: number
  fillColor: string
}

const LIGHTING_CONFIGS: Record<LightingPresetId, LightingConfig> = {
  daylight: {
    background: '#e9e5dd',
    ambientIntensity: 0.48,
    ambientColor: '#fffbf4',
    hemiSky: '#fbf8f2',
    hemiGround: '#c0b3a0',
    hemiIntensity: 0.44,
    sunPos: [-6.5, 11.5, 9.2],
    sunIntensity: 1.38,
    sunColor: '#fff6e8',
    fillIntensity: 0.42,
    fillColor: '#f5f8fc',
  },
  warm: {
    background: '#e2dbd0',
    ambientIntensity: 0.44,
    ambientColor: '#ffeed9',
    hemiSky: '#ffebd2',
    hemiGround: '#b09880',
    hemiIntensity: 0.4,
    sunPos: [-8.2, 6.4, 9.8],
    sunIntensity: 1.48,
    sunColor: '#ffd4a3',
    fillIntensity: 0.36,
    fillColor: '#f7e5cf',
  },
  studio: {
    background: '#eceae6',
    ambientIntensity: 0.62,
    ambientColor: '#ffffff',
    hemiSky: '#ffffff',
    hemiGround: '#cfcbc4',
    hemiIntensity: 0.48,
    sunPos: [-5.5, 12.2, 8.0],
    sunIntensity: 1.12,
    sunColor: '#ffffff',
    fillIntensity: 0.56,
    fillColor: '#ffffff',
  },
}

const DEFAULT_PRESET = CAMERA_PRESETS[0]

function CameraController() {
  const controlsRef = useRef<OrbitControlsImpl>(null)
  const { camera } = useThree()
  const cameraPreset = useDecorStore((s) => s.cameraPreset)
  const cameraTrigger = useDecorStore((s) => s.cameraTrigger)
  const gizmoDragging = useDecorStore((s) => s.gizmoDragging)

  const animatingRef = useRef(false)
  const desiredPosRef = useRef(new THREE.Vector3(...DEFAULT_PRESET.position))
  const desiredTargetRef = useRef(new THREE.Vector3(...DEFAULT_PRESET.target))

  useEffect(() => {
    const preset = CAMERA_PRESETS.find((item) => item.id === cameraPreset) ?? DEFAULT_PRESET
    desiredPosRef.current.set(...preset.position)
    desiredTargetRef.current.set(...preset.target)
    if (cameraTrigger > 0) {
      animatingRef.current = true
    } else if (controlsRef.current) {
      camera.position.set(...preset.position)
      controlsRef.current.target.set(...preset.target)
      controlsRef.current.update()
    }
  }, [camera, cameraPreset, cameraTrigger])

  useFrame((_, delta) => {
    const controls = controlsRef.current
    if (!controls || !animatingRef.current) return

    const step = 1 - Math.exp(-delta * 6.5)
    camera.position.lerp(desiredPosRef.current, step)
    controls.target.lerp(desiredTargetRef.current, step)
    controls.update()

    if (
      camera.position.distanceTo(desiredPosRef.current) < 0.03 &&
      controls.target.distanceTo(desiredTargetRef.current) < 0.03
    ) {
      camera.position.copy(desiredPosRef.current)
      controls.target.copy(desiredTargetRef.current)
      controls.update()
      animatingRef.current = false
    }
  })

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={!gizmoDragging}
      enableDamping
      dampingFactor={0.08}
      minDistance={2.0}
      maxDistance={28}
      maxPolarAngle={Math.PI * 0.492}
      target={DEFAULT_PRESET.target}
      onStart={() => {
        animatingRef.current = false
      }}
    />
  )
}

export function RoomScene() {
  const setSelected = useDecorStore((s) => s.setSelected)
  const lightingPreset = useDecorStore((s) => s.lightingPreset)
  const gizmoDragging = useDecorStore((s) => s.gizmoDragging)
  const lighting = LIGHTING_CONFIGS[lightingPreset]

  useEffect(() => {
    return () => {
      resetPointerCursor()
    }
  }, [])

  return (
    <SceneErrorBoundary>
      <div className="canvas-stage" aria-label="3D 全屋装修样板间互动视图">
        <Canvas
          shadows
          dpr={[1, 2]}
          camera={{ position: DEFAULT_PRESET.position, fov: 40, near: 0.1, far: 95 }}
          gl={{
            antialias: true,
            preserveDrawingBuffer: true,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.05,
          }}
          onPointerMissed={(e) => {
            if (e.type === 'click' && !gizmoDragging) {
              setSelected(null)
            }
          }}
        >
          <color attach="background" args={[lighting.background]} />

          <ambientLight intensity={lighting.ambientIntensity} color={lighting.ambientColor} />
          <hemisphereLight
            args={[lighting.hemiSky, lighting.hemiGround, lighting.hemiIntensity]}
          />
          <directionalLight
            position={lighting.sunPos}
            intensity={lighting.sunIntensity}
            color={lighting.sunColor}
            castShadow
            shadow-mapSize={[2048, 2048]}
            shadow-camera-left={-9.5}
            shadow-camera-right={9.5}
            shadow-camera-top={9.5}
            shadow-camera-bottom={-9.5}
            shadow-camera-near={1}
            shadow-camera-far={34}
            shadow-bias={-0.0004}
            shadow-normalBias={0.025}
          />
          <directionalLight
            position={[8.0, 6.2, -5.5]}
            intensity={lighting.fillIntensity}
            color={lighting.fillColor}
          />

          <Environment resolution={256} frames={1}>
            <Lightformer
              form="rect"
              intensity={2.0}
              color="#fff8ee"
              position={[0, 4, 10]}
              rotation={[0, Math.PI, 0]}
              scale={[12, 4, 1]}
            />
            <Lightformer
              form="rect"
              intensity={1.3}
              color="#f2f6fc"
              position={[0, 10, 0]}
              rotation={[Math.PI / 2, 0, 0]}
              scale={[14, 14, 1]}
            />
            <Lightformer
              form="rect"
              intensity={0.8}
              color="#f5ebdc"
              position={[-10, 4, 0]}
              rotation={[0, Math.PI / 2, 0]}
              scale={[10, 4, 1]}
            />
          </Environment>

          <Room />

          {ANCHORS.map((anchor) => (
            <FurnitureSlot key={anchor.id} anchor={anchor} />
          ))}

          <ContactShadows
            position={[0, 0.004, 0]}
            opacity={0.32}
            scale={15.5}
            blur={2.2}
            far={2.6}
            resolution={512}
            color="#3d342a"
          />

          <CameraController />
        </Canvas>
      </div>
    </SceneErrorBoundary>
  )
}
