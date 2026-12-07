export type SurfaceId = 'wall' | 'floor' | 'bedroomFloor' | 'wetFloor' | 'ceiling'

export type MaterialGroup = 'wall' | 'floor' | 'ceiling'

export type FurnitureCategory = 'sofa' | 'table' | 'chair' | 'lamp' | 'cabinet' | 'bed' | 'plant'

export type BuiltInDecorId =
  | 'tvWall'
  | 'masterHeadboard'
  | 'curtainLiving'
  | 'curtainMaster'
  | 'rugLiving'
  | 'rugMaster'
  | 'wardrobeMaster'
  | 'wardrobeBed1'
  | 'wardrobeBed2'
  | 'laundryCabinet'
  | 'entryCabinet'
  | 'kitchenCabinets'
  | 'bathFixtures'
  | 'sideboard'
  | 'balconySet'
  | 'artworkLiving'
  | 'artworkFoyer'
  | 'doors'
  | 'chandelierLiving'
  | 'chandelierDining'
  | 'chandelierMaster'

export type CameraLensId = 'wide' | 'standard' | 'eye'

export type TvSizeInches = 55 | 65 | 75 | 85 | 98

export interface DecorFinishState {
  tvWallPanel: string
  tvWallSlats: string
  tvWallLedOn: boolean
  curtainStyle: string
  rugStyle: string
  wardrobeStyle: string
  sideboardStyle: string
  artworkStyle: string
  doorStyle: string
}

export type CameraPresetId =
  | 'living'
  | 'southView'
  | 'kitchen'
  | 'balcony'
  | 'overview'
  | 'master'
  | 'bedrooms'
  | 'top'

export type ViewMode = 'orbit' | 'vr'

export type WallDisplayMode = 'full' | 'cutaway'

export type LightingPresetId = 'daylight' | 'warm' | 'night' | 'studio'

export type CeilingLightStyle = 'linear-brass' | 'ring-halo' | 'molecular-globe' | 'track-minimal'

export type DockTab = 'schemes' | 'materials' | 'furniture' | 'lighting' | 'upload'

export interface RoomOverride {
  customName?: string
  note?: string
}

export interface SchemeSnapshot {
  surfaceMaterial: Record<SurfaceId, string>
  surfaceRepeat: Record<SurfaceId, [number, number]>
  roomFloorOverrides: Record<string, string>
  furnitureChoice: Record<string, string>
  furnitureTransforms: Record<string, FurnitureTransform>
  furnitureFinishOverrides: Record<string, string>
  tvSizeInches: TvSizeInches
  wallMode: WallDisplayMode
  lightingPreset: LightingPresetId
  customLighting: CustomLightingState
  decorFinish: DecorFinishState
  decorFinishOverrides: Partial<Record<BuiltInDecorId, string>>
  hiddenDecor: Partial<Record<BuiltInDecorId, boolean>>
  roomOverrides: Record<string, RoomOverride>
}

export interface SavedScheme {
  id: string
  name: string
  description?: string
  accentColor: string
  createdAt: number
  updatedAt: number
  isBuiltIn?: boolean
  snapshot: SchemeSnapshot
}

export type TransformGizmoMode = 'off' | 'translate' | 'rotate'

export type MaterialPattern =
  | 'microcement'
  | 'plaster'
  | 'limewash'
  | 'wainscoting'
  | 'oak-slats'
  | 'herringbone-wood'
  | 'plank-wood'
  | 'wood-tile'
  | 'soft-matte-tile'
  | 'terrazzo'
  | 'marble-tile'
  | 'matte-paint'
  | 'timber-ceiling'

export interface Anchor {
  id: string
  label: string
  roomName: string
  category: FurnitureCategory
  position: [number, number, number]
  rotationY: number
  footprintRadius: number
}

export interface FurnitureTransform {
  x: number
  z: number
  rotationY: number
  scale: number
  hidden?: boolean
}

export interface CustomLightingState {
  ceilingStyle: CeilingLightStyle
  kelvin: number // 2700 ~ 5500
  interiorBrightness: number // 0 ~ 1.8
  sunBrightness: number // 0 ~ 1.6
  coveLedOn: boolean
  mainLightsOn: boolean
  accentLampsOn: boolean
}

export interface VrPose {
  x: number
  z: number
  eyeHeight: number // 1.60 站姿 / 1.15 坐姿
  yaw: number // 弧度
  pitch: number // 弧度
}

export interface MaterialAsset {
  id: string
  name: string
  subtitle: string
  surface: MaterialGroup
  color: string
  accentColor?: string
  pattern: MaterialPattern
  mapUrl?: string
  normalUrl?: string
  roughnessUrl?: string
  tintColor?: string
  normalScale?: number
  roughness: number
  metalness: number
  bumpScale: number
  repeat: [number, number]
}

export interface FurnitureAsset {
  id: string
  name: string
  subtitle: string
  category: FurnitureCategory
  modelUrl?: string
  swatchColor: string
  secondaryColor: string
  replaceableMaterials: string[]
  dimensions: string
  /** 基准长 × 宽 × 高（厘米），用于按缩放比例动态计算实时参数 */
  baseDimensionsCm?: [number, number, number]
  /** 是否包含电视屏幕（支持 55/65/75/85/98 寸实时等比切换） */
  supportsTvSize?: boolean
}

export interface UploadedImage {
  id: string
  name: string
  objectUrl: string
  width: number
  height: number
  sizeBytes: number
  createdAt: number
}

export interface CustomGlbAsset {
  url: string
  name: string
  sizeBytes: number
}

export interface ModelInspectionReport {
  meshes: string[]
  materials: string[]
  replaceableMaterials: string[]
}

export interface RoomGlbReport {
  meshes: string[]
  matchedSurfaces: SurfaceId[]
  valid: boolean
}

export interface FurnitureTextureReport {
  mode: 'mapped' | 'billboard'
  matchedMaterials: string[]
  uploadId: string
}

export type Selection =
  | { kind: 'surface'; id: SurfaceId; roomId?: string }
  | { kind: 'furniture'; anchorId: string }
  | { kind: 'decor'; id: BuiltInDecorId; roomId?: string }
  | { kind: 'room'; roomId: string }
  | null

export interface ToastNotice {
  id: number
  message: string
  tone: 'info' | 'success' | 'warning' | 'error'
}
