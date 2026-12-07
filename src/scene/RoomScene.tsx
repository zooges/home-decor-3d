import { ContactShadows, Environment, Lightformer, OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import {
  Bloom,
  BrightnessContrast,
  EffectComposer,
  HueSaturation,
  N8AO,
  ToneMapping,
  Vignette,
} from '@react-three/postprocessing'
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
import { ExteriorSkyBackdrop } from './ExteriorSkyBackdrop'
import { FurnitureSlot } from './FurnitureSlot'
import { Room } from './Room'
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
    background: '#cfe0f0',
    ambientBase: 0.045,
    ambientColor: '#fffaf2',
    hemiSky: '#cfe2f8',
    hemiGround: '#8b775f',
    hemiBase: 0.16,
    sunPos: [-5.6, 6.9, 13.8],
    sunBase: 2.95,
    sunColor: '#ffecd0',
    fillBase: 0.1,
    fillColor: '#cfe2f8',
    envBase: 0.82,
  },
  warm: {
    background: '#d6c6b2',
    ambientBase: 0.04,
    ambientColor: '#ffdcb2',
    hemiSky: '#ffc790',
    hemiGround: '#6e5640',
    hemiBase: 0.12,
    sunPos: [-8.2, 4.2, 12.6],
    sunBase: 2.45,
    sunColor: '#ffb56c',
    fillBase: 0.08,
    fillColor: '#e9cca8',
    envBase: 0.72,
  },
  night: {
    background: '#0f1420',
    ambientBase: 0.03,
    ambientColor: '#1e2840',
    hemiSky: '#1b263d',
    hemiGround: '#241b13',
    hemiBase: 0.08,
    sunPos: [-4.6, 8.6, 13.8],
    sunBase: 0.65,
    sunColor: '#8ba8d8',
    fillBase: 0.04,
    fillColor: '#25314a',
    envBase: 0.34,
  },
  studio: {
    background: '#e5e9ee',
    ambientBase: 0.11,
    ambientColor: '#ffffff',
    hemiSky: '#eef4fa',
    hemiGround: '#b5afa6',
    hemiBase: 0.22,
    sunPos: [-5.0, 10.6, 10.2],
    sunBase: 1.95,
    sunColor: '#fffcf7',
    fillBase: 0.16,
    fillColor: '#eef4fa',
    envBase: 0.92,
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
        halfRes={false}
        aoRadius={0.46}
        intensity={2.55}
        distanceFalloff={0.75}
        quality="high"
        color="#1a120b"
      />
      <Bloom
        mipmapBlur
        luminanceThreshold={lightingPreset === 'night' ? 0.92 : 1.06}
        intensity={lightingPreset === 'night' ? 0.46 : 0.28}
        radius={0.58}
      />
      <BrightnessContrast brightness={-0.015} contrast={0.095} />
      <HueSaturation saturation={0.045} />
      <Vignette offset={0.4} darkness={0.18} />
      <ToneMapping mode={ToneMappingMode.AGX} />
    </EffectComposer>
  )
}

/**
 * 建筑级无黑幕动态环境贴图（替代暗黑摄影棚 HDRI）：
 * 南向落地窗高亮天光软箱 + 天顶蔚蓝天光 + 暖白墙面与橡木/洞石地面反射反弹，
 * 让地板、金属、厨卫不锈钢、陶瓷与玻璃呈现真实大横厅窗光倒影
 */
function ArchitecturalLightEnvironment({
  preset,
  intensity,
  isDarkSky,
}: {
  preset: LightingPresetId
  intensity: number
  isDarkSky: boolean
}) {
  const southColor = isDarkSky
    ? '#2b3a5c'
    : preset === 'warm'
      ? '#ffd8a4'
      : preset === 'studio'
        ? '#f7faff'
        : '#fff8ec'
  const southPower = isDarkSky ? 0.8 : preset === 'warm' ? 5.2 : 6.2
  const skyColor = isDarkSky
    ? '#1a253d'
    : preset === 'warm'
      ? '#9db0cf'
      : '#cde2f8'
  const wallBounce = isDarkSky ? '#5a432d' : '#f2e8da'
  const floorBounce = isDarkSky ? '#3f2f20' : '#c9ae8c'

  return (
    <Environment resolution={256} frames={1} environmentIntensity={intensity}>
      {/* 南向 6.7m 全景大落地窗主光源柔光箱 */}
      <Lightformer
        form="rect"
        intensity={southPower}
        color={southColor}
        scale={[22, 9, 1]}
        position={[0, 2.6, 15]}
        target={[0, 1.2, 0]}
      />
      {/* 午后西南暖太阳高光点 */}
      {!isDarkSky && (
        <Lightformer
          form="circle"
          intensity={preset === 'warm' ? 9.5 : 8.0}
          color={preset === 'warm' ? '#ffcf86' : '#fff5de'}
          scale={5.5}
          position={[-9, 8.5, 14]}
          target={[0, 0, 0]}
        />
      )}
      {/* 天顶清爽晴空漫反射 */}
      <Lightformer
        form="rect"
        intensity={isDarkSky ? 0.45 : 2.3}
        color={skyColor}
        scale={[26, 26, 1]}
        position={[0, 14, 0]}
        rotation={[Math.PI / 2, 0, 0]}
      />
      {/* 北向明窗柔和天光补光 */}
      <Lightformer
        form="rect"
        intensity={isDarkSky ? 0.4 : 2.1}
        color={isDarkSky ? '#273552' : '#ddecfc'}
        scale={[18, 7, 1]}
        position={[0, 2.4, -15]}
        target={[0, 1.2, 0]}
      />
      {/* 东西暖白墙面与暖灯光反弹 */}
      <Lightformer
        form="rect"
        intensity={isDarkSky ? 1.5 : 1.15}
        color={wallBounce}
        scale={[22, 8, 1]}
        position={[-14, 2.2, 0]}
        rotation={[0, Math.PI / 2, 0]}
      />
      <Lightformer
        form="rect"
        intensity={isDarkSky ? 1.5 : 1.15}
        color={wallBounce}
        scale={[22, 8, 1]}
        position={[14, 2.2, 0]}
        rotation={[0, -Math.PI / 2, 0]}
      />
      {/* 室内暖木与洞石地面反弹底色 */}
      <Lightformer
        form="rect"
        intensity={isDarkSky ? 0.55 : 1.05}
        color={floorBounce}
        scale={[26, 26, 1]}
        position={[0, -8, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      />
    </Environment>
  )
}

export function RoomScene() {
  const setSelected = useDecorStore((s) => s.setSelected)
  const lightingPreset = useDecorStore((s) => s.lightingPreset)
  const customLighting = useDecorStore((s) => s.customLighting)
  const gizmoDragging = useDecorStore((s) => s.gizmoDragging)
  const viewMode = useDecorStore((s) => s.viewMode)
  const renderQuality = useDecorStore((s) => s.renderQuality)
  const lighting = LIGHTING_CONFIGS[lightingPreset]

  const lightColor = useMemo(() => kelvinToHex(customLighting.kelvin), [customLighting.kelvin])
  const sunScale = customLighting.sunBrightness
  const isDarkSky = sunScale < 0.12
  const bgColor = isDarkSky ? '#0f1420' : lighting.background

  const mainMult = customLighting.mainLightsOn ? customLighting.interiorBrightness : 0
  const accentMult = customLighting.accentLampsOn ? customLighting.interiorBrightness : 0
  const coveMult = customLighting.coveLedOn ? customLighting.interiorBrightness : 0
  const envIntensity = Math.max(0.24, lighting.envBase * (0.34 + 0.66 * sunScale))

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
          shadows
          dpr={[1.25, 2]}
          camera={{ position: DEFAULT_PRESET.position, fov: 64, near: 0.08, far: 120 }}
          gl={{
            antialias: true,
            preserveDrawingBuffer: true,
            toneMapping:
              renderQuality === 'high' ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.0,
          }}
          onPointerMissed={(e) => {
            if (e.type === 'click' && !gizmoDragging) {
              setSelected(null)
            }
          }}
        >
          <color attach="background" args={[bgColor]} />
          <ExteriorSkyBackdrop preset={lightingPreset} sunBrightness={sunScale} />

          {/* 主日光（4K 锐利软边阴影）+ 克制半球环境反弹光 */}
          <ambientLight
            intensity={lighting.ambientBase * (0.35 + 0.65 * sunScale) + coveMult * 0.02}
            color={isDarkSky ? '#242e44' : lighting.ambientColor}
          />
          <hemisphereLight
            args={[
              isDarkSky ? '#1f2b42' : lighting.hemiSky,
              lighting.hemiGround,
              lighting.hemiBase * (0.32 + 0.68 * sunScale),
            ]}
          />
          <directionalLight
            position={lighting.sunPos}
            intensity={lighting.sunBase * sunScale}
            color={lighting.sunColor}
            castShadow={sunScale > 0.05}
            shadow-mapSize={[4096, 4096]}
            shadow-camera-left={-7.6}
            shadow-camera-right={7.6}
            shadow-camera-top={7.6}
            shadow-camera-bottom={-7.6}
            shadow-camera-near={1}
            shadow-camera-far={34}
            shadow-bias={-0.00035}
            shadow-normalBias={0.035}
            shadow-radius={2.8}
          />
          <directionalLight
            position={[7.5, 5.8, -6.5]}
            intensity={lighting.fillBase * sunScale}
            color={lighting.fillColor}
          />

          {/* 室内可控分区灯光（日间高度克制避免冲淡自然窗光立体阴影及天花光斑，夜景/暖光模式饱满温馨） */}
          <pointLight
            position={[toWorldX(2.05), 2.38, toWorldZ(8.25)]}
            intensity={(isDarkSky ? 2.5 : 0.26) * mainMult + 0.12 * coveMult}
            distance={7.8}
            decay={2}
            color={lightColor}
          />
          <pointLight
            position={[toWorldX(4.95), 2.02, toWorldZ(8.25)]}
            intensity={(isDarkSky ? 2.4 : 0.34) * mainMult + 0.12 * coveMult}
            distance={6.2}
            decay={2}
            color={lightColor}
          />
          <pointLight
            position={[toWorldX(1.65), 2.38, toWorldZ(4.35)]}
            intensity={(isDarkSky ? 1.6 : 0.36) * mainMult + 0.28 * accentMult}
            distance={5.8}
            decay={2}
            color={lightColor}
          />
          <pointLight
            position={[toWorldX(8.62), 2.48, toWorldZ(9.60)]}
            intensity={(isDarkSky ? 2.1 : 0.46) * mainMult + 0.38 * accentMult}
            distance={5.8}
            decay={2}
            color={lightColor}
          />
          <pointLight
            position={[toWorldX(1.48), 2.46, toWorldZ(1.05)]}
            intensity={(isDarkSky ? 1.6 : 0.52) * mainMult + 0.22 * coveMult}
            distance={4.8}
            decay={2}
            color={lightColor}
          />
          <pointLight
            position={[toWorldX(4.35), 2.5, toWorldZ(3.85)]}
            intensity={(isDarkSky ? 1.45 : 0.42) * mainMult}
            distance={5.0}
            decay={2}
            color={lightColor}
          />
          <pointLight
            position={[toWorldX(8.72), 2.5, toWorldZ(3.85)]}
            intensity={(isDarkSky ? 1.45 : 0.42) * mainMult}
            distance={5.0}
            decay={2}
            color={lightColor}
          />

          {/* 建筑级无黑幕采光环境（大落地窗柔光 + 天空 + 暖木石地面反射反弹） */}
          <Suspense fallback={null}>
            <ArchitecturalLightEnvironment
              preset={lightingPreset}
              intensity={envIntensity}
              isDarkSky={isDarkSky}
            />
          </Suspense>

          <Room />
          <CeilingLightFixtures />

          {ANCHORS.map((anchor) => (
            <FurnitureSlot key={anchor.id} anchor={anchor} />
          ))}

          <ContactShadows
            position={[0, 0.004, 0]}
            opacity={0.58}
            scale={15.2}
            blur={1.25}
            far={1.6}
            resolution={1024}
            color="#1c140d"
          />

          <ArchitecturalRenderEffects />
          <CameraController />
          <VrController />
        </Canvas>
      </div>
    </SceneErrorBoundary>
  )
}
