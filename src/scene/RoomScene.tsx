import { ContactShadows, Environment, Lightformer, OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, N8AO, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { Component, type ReactNode, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { ANCHORS, CAMERA_PRESETS } from '../catalog/anchors'
import { toWorldX, toWorldZ } from '../catalog/floorPlan'
import { useDecorStore } from '../store/useDecorStore'
import type { LightingPresetId } from '../types/decor'
import { kelvinToHex } from '../utils/colorTemp'
import { CeilingLightFixtures } from './CeilingLightFixtures'
import { resetPointerCursor } from './cursorManager'
import { FurnitureSlot } from './FurnitureSlot'
import { Room } from './Room'
import { VrController } from './VrController'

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
  ambientBase: number
  ambientColor: string
  hemiSky: string
  hemiGround: string
  hemiBase: number
  sunPos: [number, number, number]
  sunBase: number
  sunColor: string
  fillBase: number
  fillColor: string
  envBase: number
}

const LIGHTING_CONFIGS: Record<LightingPresetId, LightingConfig> = {
  daylight: {
    background: '#e5e0d6',
    ambientBase: 0.22,
    ambientColor: '#fffbf4',
    hemiSky: '#f4f6fa',
    hemiGround: '#a2927e',
    hemiBase: 0.36,
    sunPos: [-4.4, 8.6, 13.8],
    sunBase: 1.42,
    sunColor: '#fff2dc',
    fillBase: 0.28,
    fillColor: '#e6effa',
    envBase: 0.72,
  },
  warm: {
    background: '#dad0c2',
    ambientBase: 0.18,
    ambientColor: '#ffe3c2',
    hemiSky: '#ffd6aa',
    hemiGround: '#7f6953',
    hemiBase: 0.28,
    sunPos: [-7.8, 4.8, 12.2],
    sunBase: 1.25,
    sunColor: '#ffc285',
    fillBase: 0.22,
    fillColor: '#f2dac2',
    envBase: 0.58,
  },
  night: {
    background: '#171b24',
    ambientBase: 0.08,
    ambientColor: '#283248',
    hemiSky: '#232e44',
    hemiGround: '#2e241b',
    hemiBase: 0.14,
    sunPos: [-4.2, 8.8, 13.8],
    sunBase: 1.1,
    sunColor: '#9fb4dc',
    fillBase: 0.08,
    fillColor: '#2e3a52',
    envBase: 0.22,
  },
  studio: {
    background: '#eae8e4',
    ambientBase: 0.36,
    ambientColor: '#ffffff',
    hemiSky: '#ffffff',
    hemiGround: '#c4bfb7',
    hemiBase: 0.44,
    sunPos: [-4.8, 11.4, 9.6],
    sunBase: 1.28,
    sunColor: '#ffffff',
    fillBase: 0.42,
    fillColor: '#ffffff',
    envBase: 0.82,
  },
}

const DEFAULT_PRESET = CAMERA_PRESETS[0]

function CameraController() {
  const controlsRef = useRef<OrbitControlsImpl>(null)
  const { camera } = useThree()
  const viewMode = useDecorStore((s) => s.viewMode)
  const cameraPreset = useDecorStore((s) => s.cameraPreset)
  const cameraTrigger = useDecorStore((s) => s.cameraTrigger)
  const gizmoDragging = useDecorStore((s) => s.gizmoDragging)

  const animatingRef = useRef(false)
  const desiredPosRef = useRef(new THREE.Vector3(...DEFAULT_PRESET.position))
  const desiredTargetRef = useRef(new THREE.Vector3(...DEFAULT_PRESET.target))

  useEffect(() => {
    if (viewMode === 'vr') {
      animatingRef.current = false
      return
    }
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
  }, [camera, cameraPreset, cameraTrigger, viewMode])

  useFrame((_, delta) => {
    if (viewMode === 'vr') return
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
      enabled={viewMode !== 'vr' && !gizmoDragging}
      enableDamping
      dampingFactor={0.08}
      minDistance={1.4}
      maxDistance={28}
      maxPolarAngle={Math.PI * 0.495}
      target={DEFAULT_PRESET.target}
      onStart={() => {
        animatingRef.current = false
      }}
    />
  )
}

function ArchitecturalRenderEffects() {
  const renderQuality = useDecorStore((s) => s.renderQuality)
  const lightingPreset = useDecorStore((s) => s.lightingPreset)
  if (renderQuality !== 'high') return null

  return (
    <EffectComposer multisampling={4} enableNormalPass>
      <N8AO
        aoRadius={0.58}
        intensity={1.55}
        distanceFalloff={0.85}
        quality="medium"
        color="#2a2118"
      />
      <Bloom
        mipmapBlur
        luminanceThreshold={lightingPreset === 'night' ? 0.92 : 1.08}
        intensity={lightingPreset === 'night' ? 0.48 : 0.32}
        radius={0.58}
      />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  )
}

export function RoomScene() {
  const setSelected = useDecorStore((s) => s.setSelected)
  const lightingPreset = useDecorStore((s) => s.lightingPreset)
  const customLighting = useDecorStore((s) => s.customLighting)
  const gizmoDragging = useDecorStore((s) => s.gizmoDragging)
  const viewMode = useDecorStore((s) => s.viewMode)
  const lighting = LIGHTING_CONFIGS[lightingPreset]

  const lightColor = useMemo(() => kelvinToHex(customLighting.kelvin), [customLighting.kelvin])
  const sunScale = customLighting.sunBrightness
  const isDarkSky = sunScale < 0.12
  const bgColor = isDarkSky ? '#171b24' : lighting.background

  const mainMult = customLighting.mainLightsOn ? customLighting.interiorBrightness : 0
  const accentMult = customLighting.accentLampsOn ? customLighting.interiorBrightness : 0
  const coveMult = customLighting.coveLedOn ? customLighting.interiorBrightness : 0
  const envIntensity = Math.max(0.18, lighting.envBase * (0.28 + 0.72 * sunScale))

  useEffect(() => {
    return () => {
      resetPointerCursor()
    }
  }, [])

  return (
    <SceneErrorBoundary>
      <div
        className={`canvas-stage ${viewMode === 'vr' ? 'is-vr' : ''}`}
        aria-label="3D 全屋装修样板间互动视图"
      >
        <Canvas
          shadows="percentage"
          dpr={[1, 2]}
          camera={{ position: DEFAULT_PRESET.position, fov: 46, near: 0.08, far: 95 }}
          gl={{
            antialias: true,
            preserveDrawingBuffer: true,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.0,
          }}
          onPointerMissed={(e) => {
            if (e.type === 'click' && !gizmoDragging) {
              setSelected(null)
            }
          }}
        >
          <color attach="background" args={[bgColor]} />

          {/* 主日光 + 半球环境反弹光 + 柔和北窗补光 */}
          <ambientLight
            intensity={lighting.ambientBase * (0.35 + 0.65 * sunScale) + coveMult * 0.04}
            color={isDarkSky ? '#2c3549' : lighting.ambientColor}
          />
          <hemisphereLight
            args={[
              isDarkSky ? '#253147' : lighting.hemiSky,
              lighting.hemiGround,
              lighting.hemiBase * (0.32 + 0.68 * sunScale),
            ]}
          />
          <directionalLight
            position={lighting.sunPos}
            intensity={lighting.sunBase * sunScale}
            color={lighting.sunColor}
            castShadow={sunScale > 0.05}
            shadow-mapSize={[2048, 2048]}
            shadow-camera-left={-9.5}
            shadow-camera-right={9.5}
            shadow-camera-top={9.5}
            shadow-camera-bottom={-9.5}
            shadow-camera-near={1}
            shadow-camera-far={36}
            shadow-bias={-0.0003}
            shadow-normalBias={0.02}
          />
          <directionalLight
            position={[7.5, 5.8, -6.5]}
            intensity={lighting.fillBase * sunScale}
            color={lighting.fillColor}
          />

          {/* 室内可控分区灯光系统（色温 2700K-5500K / 亮度 / 主灯、灯带、氛围灯独立开关） */}
          {/* 客厅主灯与洗墙 */}
          <pointLight
            position={[toWorldX(4.25), 2.48, toWorldZ(8.28)]}
            intensity={1.95 * mainMult + 0.55 * coveMult}
            distance={8.6}
            decay={2}
            color={lightColor}
          />
          {/* 餐厅吊灯 */}
          <pointLight
            position={[toWorldX(1.5), 1.92, toWorldZ(4.25)]}
            intensity={2.1 * mainMult + 0.35 * coveMult}
            distance={6.2}
            decay={2}
            color={lightColor}
          />
          {/* 客厅落地阅读灯与电视墙洗墙 */}
          <pointLight
            position={[toWorldX(2.95), 1.68, toWorldZ(6.85)]}
            intensity={1.45 * accentMult}
            distance={5.4}
            decay={2}
            color={lightColor}
          />
          {/* 主卧主灯与床头暖光 */}
          <pointLight
            position={[toWorldX(8.62), 2.38, toWorldZ(9.65)]}
            intensity={1.75 * mainMult + 0.9 * accentMult}
            distance={6.5}
            decay={2}
            color={lightColor}
          />
          {/* 厨房、北向次卧与过道补光（保障 VR 全屋漫游与夜景模式通透自然） */}
          <pointLight
            position={[toWorldX(1.48), 2.36, toWorldZ(1.05)]}
            intensity={1.35 * mainMult + 0.45 * coveMult}
            distance={5.2}
            decay={2}
            color={lightColor}
          />
          <pointLight
            position={[toWorldX(4.35), 2.4, toWorldZ(3.85)]}
            intensity={1.25 * mainMult}
            distance={5.4}
            decay={2}
            color={lightColor}
          />
          <pointLight
            position={[toWorldX(8.72), 2.4, toWorldZ(3.85)]}
            intensity={1.25 * mainMult}
            distance={5.4}
            decay={2}
            color={lightColor}
          />

          {/* 建筑摄影级环境反射贴图（赋予石材、画框电视、镜面、金属真实高光与倒影） */}
          <Environment resolution={256} frames={1} environmentIntensity={envIntensity}>
            <Lightformer
              form="rect"
              intensity={3.0}
              color="#fff6e6"
              position={[0, 2.8, 10]}
              rotation={[0, Math.PI, 0]}
              scale={[14, 4.5, 1]}
            />
            <Lightformer
              form="rect"
              intensity={1.3}
              color="#edf3fb"
              position={[0, 10, 0]}
              rotation={[Math.PI / 2, 0, 0]}
              scale={[14, 14, 1]}
            />
            <Lightformer
              form="rect"
              intensity={1.0}
              color="#e6effa"
              position={[0, 3.0, -10]}
              rotation={[0, 0, 0]}
              scale={[10, 3.5, 1]}
            />
            <Lightformer
              form="rect"
              intensity={0.5}
              color="#ccb293"
              position={[0, -5, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
              scale={[14, 14, 1]}
            />
          </Environment>

          <Room />
          <CeilingLightFixtures />

          {ANCHORS.map((anchor) => (
            <FurnitureSlot key={anchor.id} anchor={anchor} />
          ))}

          <ContactShadows
            position={[0, 0.004, 0]}
            opacity={0.36}
            scale={15.5}
            blur={1.85}
            far={2.6}
            resolution={512}
            color="#2b2218"
          />

          <ArchitecturalRenderEffects />
          <CameraController />
          <VrController />
        </Canvas>
      </div>
    </SceneErrorBoundary>
  )
}
