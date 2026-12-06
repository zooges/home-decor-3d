import { ContactShadows, Environment, OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, N8AO, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { Component, type ReactNode, Suspense, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { ANCHORS, CAMERA_PRESETS } from '../catalog/anchors'
import { toWorldX, toWorldZ } from '../catalog/floorPlan'
import { useDecorStore } from '../store/useDecorStore'
import type { CameraLensId, LightingPresetId } from '../types/decor'
import { kelvinToHex } from '../utils/colorTemp'
import { CeilingLightFixtures } from './CeilingLightFixtures'
import { resetPointerCursor } from './cursorManager'
import { FurnitureSlot } from './FurnitureSlot'
import { Room } from './Room'
import { resolvePublicUrl } from './useOptionalGltf'
import { VrController } from './VrController'

export const LENS_BASE_VFOV: Record<CameraLensId, number> = {
  wide: 64, // 21mm 建筑广角，真实还原 6.7m 大横厅开阔感
  standard: 54, // 28mm 标准家装镜头
  eye: 46, // 35mm 人眼自然透视
}

/**
 * 自适应横竖屏视场角：手机竖屏时自动补偿垂直 FOV，防止水平视场萎缩成 26° 长焦望远镜
 */
export function computeAdaptiveFov(lens: CameraLensId, width: number, height: number): number {
  const base = LENS_BASE_VFOV[lens]
  const aspect = height > 0 ? width / height : 1.6
  if (aspect >= 1.0) return base
  return Math.min(84, Math.round((base + (1 - aspect) * 34) * 10) / 10)
}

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
    ambientBase: 0.09,
    ambientColor: '#fffbf4',
    hemiSky: '#eef4fc',
    hemiGround: '#9c8a74',
    hemiBase: 0.2,
    sunPos: [-4.4, 8.2, 14.2],
    sunBase: 1.95,
    sunColor: '#fff0d6',
    fillBase: 0.14,
    fillColor: '#dfeafa',
    envBase: 0.62,
  },
  warm: {
    background: '#dad0c2',
    ambientBase: 0.08,
    ambientColor: '#ffe0ba',
    hemiSky: '#ffd3a4',
    hemiGround: '#7a634c',
    hemiBase: 0.16,
    sunPos: [-7.8, 4.6, 12.2],
    sunBase: 1.65,
    sunColor: '#ffbe7d',
    fillBase: 0.12,
    fillColor: '#eed4ba',
    envBase: 0.5,
  },
  night: {
    background: '#141821',
    ambientBase: 0.05,
    ambientColor: '#242e44',
    hemiSky: '#1f293e',
    hemiGround: '#292017',
    hemiBase: 0.1,
    sunPos: [-4.2, 8.8, 13.8],
    sunBase: 0.9,
    sunColor: '#9fb4dc',
    fillBase: 0.05,
    fillColor: '#2a364e',
    envBase: 0.2,
  },
  studio: {
    background: '#e9e7e3',
    ambientBase: 0.18,
    ambientColor: '#ffffff',
    hemiSky: '#ffffff',
    hemiGround: '#beb8af',
    hemiBase: 0.28,
    sunPos: [-4.8, 11.4, 9.6],
    sunBase: 1.55,
    sunColor: '#ffffff',
    fillBase: 0.22,
    fillColor: '#ffffff',
    envBase: 0.72,
  },
}

const DEFAULT_PRESET = CAMERA_PRESETS[0]

function CameraController() {
  const controlsRef = useRef<OrbitControlsImpl>(null)
  const { camera, size } = useThree()
  const viewMode = useDecorStore((s) => s.viewMode)
  const cameraPreset = useDecorStore((s) => s.cameraPreset)
  const cameraTrigger = useDecorStore((s) => s.cameraTrigger)
  const cameraLens = useDecorStore((s) => s.cameraLens)
  const gizmoDragging = useDecorStore((s) => s.gizmoDragging)

  const animatingRef = useRef(false)
  const desiredPosRef = useRef(new THREE.Vector3(...DEFAULT_PRESET.position))
  const desiredTargetRef = useRef(new THREE.Vector3(...DEFAULT_PRESET.target))

  useEffect(() => {
    if (viewMode === 'vr') return
    if (camera instanceof THREE.PerspectiveCamera) {
      const targetFov = computeAdaptiveFov(cameraLens, size.width, size.height)
      if (Math.abs(camera.fov - targetFov) > 0.1) {
        camera.fov = targetFov
        camera.updateProjectionMatrix()
      }
    }
  }, [camera, cameraLens, size.height, size.width, viewMode])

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
        aoRadius={0.68}
        intensity={1.95}
        distanceFalloff={0.85}
        quality="medium"
        color="#251c14"
      />
      <Bloom
        mipmapBlur
        luminanceThreshold={lightingPreset === 'night' ? 0.94 : 1.12}
        intensity={lightingPreset === 'night' ? 0.42 : 0.24}
        radius={0.55}
      />
      <Vignette offset={0.34} darkness={0.22} />
      <ToneMapping mode={ToneMappingMode.AGX} />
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
          camera={{ position: DEFAULT_PRESET.position, fov: 64, near: 0.08, far: 95 }}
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

          {/* 室内可控分区灯光系统（配合 Cycles GI 光照图：日间克制点光保留自然明暗立体感，暖光与夜景充盈饱满） */}
          {/* 西侧客厅主灯与电视墙洗墙 */}
          <pointLight
            position={[toWorldX(2.05), 2.58, toWorldZ(8.25)]}
            intensity={(isDarkSky ? 2.4 : 1.15) * mainMult + 0.35 * coveMult}
            distance={8.2}
            decay={2}
            color={lightColor}
          />
          {/* 沙发后方东侧餐区吊灯 */}
          <pointLight
            position={[toWorldX(4.94), 2.02, toWorldZ(8.25)]}
            intensity={(isDarkSky ? 2.3 : 1.25) * mainMult + 0.32 * coveMult}
            distance={6.4}
            decay={2}
            color={lightColor}
          />
          {/* 北侧玄关过道与落地阅读灯补光 */}
          <pointLight
            position={[toWorldX(1.65), 2.38, toWorldZ(4.35)]}
            intensity={(isDarkSky ? 1.5 : 0.8) * mainMult + 0.5 * accentMult}
            distance={6.0}
            decay={2}
            color={lightColor}
          />
          {/* 主卧主灯与床头暖光 */}
          <pointLight
            position={[toWorldX(8.62), 2.48, toWorldZ(9.65)]}
            intensity={(isDarkSky ? 2.0 : 1.05) * mainMult + 0.65 * accentMult}
            distance={6.2}
            decay={2}
            color={lightColor}
          />
          {/* 厨房、北向次卧与过道补光 */}
          <pointLight
            position={[toWorldX(1.48), 2.46, toWorldZ(1.05)]}
            intensity={(isDarkSky ? 1.5 : 0.85) * mainMult + 0.3 * coveMult}
            distance={5.0}
            decay={2}
            color={lightColor}
          />
          <pointLight
            position={[toWorldX(4.35), 2.5, toWorldZ(3.85)]}
            intensity={(isDarkSky ? 1.4 : 0.78) * mainMult}
            distance={5.2}
            decay={2}
            color={lightColor}
          />
          <pointLight
            position={[toWorldX(8.72), 2.5, toWorldZ(3.85)]}
            intensity={(isDarkSky ? 1.4 : 0.78) * mainMult}
            distance={5.2}
            decay={2}
            color={lightColor}
          />

          {/* 实拍 360° 建筑摄影棚级 HDRI 环境光照 */}
          <Suspense fallback={null}>
            <Environment
              files={resolvePublicUrl('textures/studio-interior.hdr')}
              environmentIntensity={envIntensity * 0.68}
            />
          </Suspense>

          <Room />
          <CeilingLightFixtures />

          {ANCHORS.map((anchor) => (
            <FurnitureSlot key={anchor.id} anchor={anchor} />
          ))}

          <ContactShadows
            position={[0, 0.004, 0]}
            opacity={0.48}
            scale={15.5}
            blur={1.45}
            far={1.8}
            resolution={1024}
            color="#221911"
          />

          <ArchitecturalRenderEffects />
          <CameraController />
          <VrController />
        </Canvas>
      </div>
    </SceneErrorBoundary>
  )
}
