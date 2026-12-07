import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { ANCHORS, getAnchorById } from '../catalog/anchors'
import { BUILTIN_DECOR_IDS, BUILTIN_DECOR_SPECS, DEFAULT_DECOR_FINISH } from '../catalog/decorElements'
import { APARTMENT_DIMENSIONS, getRoomById, ROOM_SPECS, toWorldX, toWorldZ } from '../catalog/floorPlan'
import { DEFAULT_FURNITURE_CHOICE, getFurnitureById, getTvSizeSpec } from '../catalog/furniture'
import {
  DEFAULT_SURFACE_MATERIAL,
  DEFAULT_SURFACE_REPEAT,
  getMaterialById,
  getMaterialOrFallback,
  getSurfaceMaterialGroup,
  SURFACE_IDS,
  SURFACE_LABELS,
} from '../catalog/materials'
import { BUILTIN_SCHEMES } from '../catalog/presets'
import type {
  BuiltInDecorId,
  CameraLensId,
  CameraPresetId,
  CeilingLightStyle,
  CustomGlbAsset,
  CustomLightingState,
  DecorFinishState,
  DockTab,
  FurnitureTextureReport,
  FurnitureTransform,
  LightingPresetId,
  ModelInspectionReport,
  RoomGlbReport,
  RoomOverride,
  SavedScheme,
  SchemeSnapshot,
  Selection,
  SurfaceId,
  ToastNotice,
  TransformGizmoMode,
  TvSizeInches,
  UploadedImage,
  ViewMode,
  VrPose,
  WallDisplayMode,
} from '../types/decor'
import {
  clearSchemeFromUrl,
  encodeSchemeToUrl,
  readSchemeFromUrl,
  type ShareableScheme,
} from '../utils/shareState'

export const DEFAULT_CUSTOM_LIGHTING: CustomLightingState = {
  ceilingStyle: 'linear-brass',
  kelvin: 3200,
  interiorBrightness: 1.0,
  sunBrightness: 1.0,
  coveLedOn: true,
  mainLightsOn: true,
  accentLampsOn: true,
}

export const LIGHTING_PRESET_PATCHES: Record<LightingPresetId, Partial<CustomLightingState>> = {
  daylight: {
    kelvin: 3400,
    interiorBrightness: 0.92,
    sunBrightness: 1.05,
    coveLedOn: true,
    mainLightsOn: true,
    accentLampsOn: true,
  },
  warm: {
    kelvin: 2850,
    interiorBrightness: 1.15,
    sunBrightness: 0.62,
    coveLedOn: true,
    mainLightsOn: true,
    accentLampsOn: true,
  },
  night: {
    kelvin: 2750,
    interiorBrightness: 1.38,
    sunBrightness: 0.0,
    coveLedOn: true,
    mainLightsOn: true,
    accentLampsOn: true,
  },
  studio: {
    kelvin: 4800,
    interiorBrightness: 0.85,
    sunBrightness: 1.12,
    coveLedOn: true,
    mainLightsOn: true,
    accentLampsOn: false,
  },
}

export const DEFAULT_VR_POSE: VrPose = {
  x: toWorldX(1.65),
  z: toWorldZ(10.35),
  eyeHeight: 1.6,
  yaw: -0.68,
  pitch: -0.04,
}

/**
 * 将世界坐标严格约束在三室两厅 L 型户型室内可行走范围内，防止穿出外墙
 */
export function clampVrWorldPos(worldX: number, worldZ: number): [number, number] {
  let bpX = Math.max(0.26, Math.min(APARTMENT_DIMENSIONS.width - 0.26, worldX + APARTMENT_DIMENSIONS.width / 2))
  let bpZ = Math.max(0.26, Math.min(APARTMENT_DIMENSIONS.depth - 0.26, worldZ + APARTMENT_DIMENSIONS.depth / 2))
  // 西北厨房外侧缺口边界（bpZ < 2.50 时只能留在厨房 bpX <= 2.74 内）
  if (bpZ < 2.50 && bpX > 2.74) {
    if (2.50 - bpZ < bpX - 2.74) {
      bpZ = 2.50
    } else {
      bpX = 2.74
    }
  }
  return [toWorldX(bpX), toWorldZ(bpZ)]
}

interface PersistedSlice {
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
  savedSchemes: SavedScheme[]
  activeSchemeId: string | null
}

export interface VrTeleportTarget {
  x: number
  z: number
  yaw?: number
  seq: number
}

interface DecorStoreState extends PersistedSlice {
  selected: Selection
  activeTab: DockTab
  viewMode: ViewMode
  vrPose: VrPose
  vrClickMode: 'walk' | 'edit'
  vrTeleportTarget: VrTeleportTarget | null
  draggingFurnitureId: string | null

  surfaceUpload: Record<SurfaceId, string | null>
  surfaceUploadRepeat: Record<SurfaceId, [number, number]>
  previousSurfaceMaterial: Partial<Record<SurfaceId, string>>
  decorUpload: Record<'tvWall' | 'artworkLiving' | 'artworkFoyer', string | null>
  furnitureUpload: Record<string, string | null>
  furnitureTextureReport: Record<string, FurnitureTextureReport | null>
  uploads: Record<string, UploadedImage>
  uploadOrder: string[]
  cameraPreset: CameraPresetId
  cameraTrigger: number
  cameraLens: CameraLensId
  showRoomLabels: boolean
  renderQuality: 'high' | 'fast'
  transformMode: TransformGizmoMode
  snapToGrid: boolean
  gizmoDragging: boolean
  roomCustomGlb: CustomGlbAsset | null
  roomGlbReport: RoomGlbReport | null
  furnitureCustomGlb: Record<string, CustomGlbAsset | null>
  furnitureModelReport: Record<string, ModelInspectionReport | null>
  loadedFromShareLink: boolean
  toast: ToastNotice | null

  setSelected: (selection: Selection) => void
  selectSurface: (surface: SurfaceId, roomId?: string, autoFocus?: boolean) => void
  selectFurniture: (anchorId: string, autoFocus?: boolean) => void
  selectDecor: (id: BuiltInDecorId, roomId?: string, autoFocus?: boolean) => void
  selectRoom: (roomId: string, autoFocus?: boolean) => void
  setDecorFinish: (partial: Partial<DecorFinishState>) => void
  setDecorElementFinish: (decorId: BuiltInDecorId, optionId: string) => void
  clearDecorElementFinish: (decorId: BuiltInDecorId) => void
  setFurnitureFinish: (anchorId: string, finishId: string) => void
  setRoomFloorMaterial: (roomId: string, materialId: string) => void
  clearRoomFloorMaterial: (roomId: string) => void
  setCameraLens: (lens: CameraLensId) => void
  deleteFurniture: (anchorId: string) => void
  restoreFurniture: (anchorId: string) => void
  deleteDecor: (decorId: BuiltInDecorId) => void
  restoreDecor: (decorId: BuiltInDecorId) => void
  restoreAllDeleted: () => void
  updateRoomOverride: (roomId: string, partial: Partial<RoomOverride>) => void
  resetRoomOverride: (roomId: string) => void
  applyScheme: (schemeId: string) => void
  saveCurrentAsScheme: (name: string, description?: string) => SavedScheme
  updateSavedScheme: (schemeId: string) => void
  renameSavedScheme: (schemeId: string, name: string) => void
  deleteSavedScheme: (schemeId: string) => void
  cycleScheme: (direction: 1 | -1) => void
  applyUploadToDecor: (target: 'tvWall' | 'artworkLiving' | 'artworkFoyer', uploadId: string) => void
  clearDecorUpload: (target: 'tvWall' | 'artworkLiving' | 'artworkFoyer') => void
  setActiveTab: (tab: DockTab) => void
  setViewMode: (mode: ViewMode) => void
  enterVrAt: (bpX: number, bpZ: number, yaw?: number) => void
  teleportVrToWorld: (x: number, z: number, yaw?: number) => void
  setVrPose: (partial: Partial<VrPose>) => void
  setVrEyeHeight: (eyeHeight: number) => void
  setVrClickMode: (mode: 'walk' | 'edit') => void
  setDraggingFurnitureId: (anchorId: string | null) => void

  setSurfaceMaterial: (surface: SurfaceId, materialId: string) => void
  setSurfaceRepeat: (surface: SurfaceId, repeat: [number, number]) => void
  setFurnitureChoice: (anchorId: string, furnitureId: string) => void
  setTvSizeInches: (size: TvSizeInches) => void
  setFurnitureTransform: (anchorId: string, partial: Partial<FurnitureTransform>) => void
  resetFurnitureTransform: (anchorId: string) => void
  setTransformMode: (mode: TransformGizmoMode) => void
  toggleSnapToGrid: () => void
  setGizmoDragging: (dragging: boolean) => void
  registerUpload: (upload: UploadedImage) => void
  applyUploadToSurface: (surface: SurfaceId, uploadId: string) => void
  clearSurfaceUpload: (surface: SurfaceId) => void
  applyUploadToFurniture: (anchorId: string, uploadId: string) => void
  clearFurnitureUpload: (anchorId: string) => void
  setFurnitureTextureReport: (anchorId: string, report: FurnitureTextureReport | null) => void
  setRoomCustomGlb: (asset: CustomGlbAsset | null) => void
  setRoomGlbReport: (report: RoomGlbReport | null) => void
  setFurnitureCustomGlb: (anchorId: string, asset: CustomGlbAsset | null) => void
  setFurnitureModelReport: (anchorId: string, report: ModelInspectionReport | null) => void
  triggerCameraPreset: (preset: CameraPresetId) => void
  setWallMode: (mode: WallDisplayMode) => void
  setLightingPreset: (preset: LightingPresetId) => void
  applyLightingPreset: (preset: LightingPresetId) => void
  setCustomLighting: (partial: Partial<CustomLightingState>) => void
  toggleRoomLabels: () => void
  toggleRenderQuality: () => void
  buildShareUrl: () => { url: string; hasLocalSessionAssets: boolean }
  showToast: (message: string, tone?: ToastNotice['tone']) => void
  clearToast: () => void
  resetAll: () => void
}

const MAX_X = APARTMENT_DIMENSIONS.width / 2 - 0.2
const MAX_Z = APARTMENT_DIMENSIONS.depth / 2 - 0.2

export function getDefaultFurnitureTransform(anchorId: string): FurnitureTransform {
  const anchor = getAnchorById(anchorId)
  return {
    x: anchor?.position[0] ?? 0,
    z: anchor?.position[2] ?? 0,
    rotationY: anchor?.rotationY ?? 0,
    scale: 1,
    hidden: false,
  }
}

export function clampTransform(
  anchorId: string,
  input: Partial<FurnitureTransform>
): FurnitureTransform {
  const base = getDefaultFurnitureTransform(anchorId)
  const x = Number.isFinite(input.x) ? Math.min(MAX_X, Math.max(-MAX_X, input.x!)) : base.x
  const z = Number.isFinite(input.z) ? Math.min(MAX_Z, Math.max(-MAX_Z, input.z!)) : base.z
  const rotationY = Number.isFinite(input.rotationY) ? input.rotationY! : base.rotationY
  const scale = Number.isFinite(input.scale)
    ? Math.min(1.5, Math.max(0.6, Math.round(input.scale! * 100) / 100))
    : base.scale
  return {
    x: Math.round(x * 1000) / 1000,
    z: Math.round(z * 1000) / 1000,
    rotationY: Math.round(rotationY * 1000) / 1000,
    scale,
    hidden: Boolean(input.hidden),
  }
}

function createInitialSurfaceUploads(): Record<SurfaceId, string | null> {
  return {
    wall: null,
    floor: null,
    bedroomFloor: null,
    wetFloor: null,
    ceiling: null,
  }
}

function createInitialUploadRepeats(): Record<SurfaceId, [number, number]> {
  return {
    wall: [1.5, 1.5],
    floor: [1.5, 1.5],
    bedroomFloor: [1.5, 1.5],
    wetFloor: [1.5, 1.5],
    ceiling: [1.5, 1.5],
  }
}

function createInitialSurfaceMaterials(): Record<SurfaceId, string> {
  return { ...DEFAULT_SURFACE_MATERIAL }
}

function createInitialSurfaceRepeats(): Record<SurfaceId, [number, number]> {
  return {
    wall: [...DEFAULT_SURFACE_REPEAT.wall] as [number, number],
    floor: [...DEFAULT_SURFACE_REPEAT.floor] as [number, number],
    bedroomFloor: [...DEFAULT_SURFACE_REPEAT.bedroomFloor] as [number, number],
    wetFloor: [...DEFAULT_SURFACE_REPEAT.wetFloor] as [number, number],
    ceiling: [...DEFAULT_SURFACE_REPEAT.ceiling] as [number, number],
  }
}

function createInitialFurnitureChoices(): Record<string, string> {
  return { ...DEFAULT_FURNITURE_CHOICE }
}

function createInitialAnchorNullMap<T>(): Record<string, T | null> {
  const map: Record<string, T | null> = {}
  for (const anchor of ANCHORS) {
    map[anchor.id] = null
  }
  return map
}

function clampRepeatValue(value: number): number {
  if (!Number.isFinite(value)) return 1.5
  return Math.min(12, Math.max(0.5, Math.round(value * 2) / 2))
}

/**
 * 判断切换某个材质/家具/软硬装时是否需要平滑引导镜头（避免用户看着客厅却在换卧室地板/次卧床，误以为“切换无反应”）
 */
function pickCameraPresetIfOutOfView(
  currentPreset: CameraPresetId,
  viewMode: ViewMode,
  preferred: CameraPresetId,
  visibleInPresets: CameraPresetId[]
): CameraPresetId | null {
  if (viewMode === 'vr') return null
  if (visibleInPresets.includes(currentPreset)) return null
  return preferred
}

function getCameraForSurface(surface: SurfaceId): { preferred: CameraPresetId; visibleIn: CameraPresetId[] } {
  switch (surface) {
    case 'bedroomFloor':
      return { preferred: 'master', visibleIn: ['master', 'bedrooms', 'overview', 'top'] }
    case 'wetFloor':
      return { preferred: 'balcony', visibleIn: ['balcony', 'kitchen', 'overview', 'top'] }
    case 'floor':
      return { preferred: 'living', visibleIn: ['living', 'southView', 'overview', 'top'] }
    default:
      return { preferred: 'living', visibleIn: ['living', 'southView', 'kitchen', 'balcony', 'master', 'bedrooms', 'overview', 'top'] }
  }
}

function getCameraForAnchor(anchorId: string): { preferred: CameraPresetId; visibleIn: CameraPresetId[] } {
  if (anchorId === 'masterBed') {
    return { preferred: 'master', visibleIn: ['master', 'overview', 'top'] }
  }
  if (anchorId === 'guestBed1' || anchorId === 'guestBed2') {
    return { preferred: 'bedrooms', visibleIn: ['bedrooms', 'overview', 'top'] }
  }
  if (anchorId === 'plantBalcony') {
    return { preferred: 'balcony', visibleIn: ['balcony', 'southView', 'overview', 'top'] }
  }
  return { preferred: 'living', visibleIn: ['living', 'southView', 'overview', 'top'] }
}

function getCameraForDecor(decorId: BuiltInDecorId): { preferred: CameraPresetId; visibleIn: CameraPresetId[] } {
  switch (decorId) {
    case 'masterHeadboard':
    case 'curtainMaster':
    case 'rugMaster':
    case 'wardrobeMaster':
    case 'chandelierMaster':
      return { preferred: 'master', visibleIn: ['master', 'overview', 'top'] }
    case 'wardrobeBed1':
    case 'wardrobeBed2':
      return { preferred: 'bedrooms', visibleIn: ['bedrooms', 'overview', 'top'] }
    case 'kitchenCabinets':
      return { preferred: 'kitchen', visibleIn: ['kitchen', 'overview', 'top'] }
    case 'laundryCabinet':
    case 'balconySet':
    case 'curtainLiving':
      return { preferred: 'balcony', visibleIn: ['balcony', 'southView', 'overview', 'top'] }
    case 'bathFixtures':
      return { preferred: 'bedrooms', visibleIn: ['bedrooms', 'overview', 'top'] }
    case 'doors':
      return { preferred: 'living', visibleIn: ['living', 'southView', 'master', 'bedrooms', 'overview', 'top'] }
    default:
      return { preferred: 'living', visibleIn: ['living', 'southView', 'overview', 'top'] }
  }
}

const VALID_TV_SIZES: TvSizeInches[] = [55, 65, 75, 85, 98]

function sanitizeTvSize(raw: unknown): TvSizeInches {
  if (typeof raw === 'number' && VALID_TV_SIZES.includes(raw as TvSizeInches)) {
    return raw as TvSizeInches
  }
  return 75
}

const VALID_CEILING_STYLES: CeilingLightStyle[] = [
  'linear-brass',
  'ring-halo',
  'molecular-globe',
  'track-minimal',
]

function sanitizeCustomLighting(raw: Partial<CustomLightingState> | undefined): CustomLightingState {
  const base = { ...DEFAULT_CUSTOM_LIGHTING }
  if (!raw || typeof raw !== 'object') return base
  if (raw.ceilingStyle && VALID_CEILING_STYLES.includes(raw.ceilingStyle)) {
    base.ceilingStyle = raw.ceilingStyle
  }
  if (Number.isFinite(raw.kelvin)) {
    base.kelvin = Math.max(2700, Math.min(5500, Math.round(raw.kelvin! / 50) * 50))
  }
  if (Number.isFinite(raw.interiorBrightness)) {
    base.interiorBrightness = Math.max(0, Math.min(1.8, Math.round(raw.interiorBrightness! * 100) / 100))
  }
  if (Number.isFinite(raw.sunBrightness)) {
    base.sunBrightness = Math.max(0, Math.min(1.6, Math.round(raw.sunBrightness! * 100) / 100))
  }
  if (typeof raw.coveLedOn === 'boolean') base.coveLedOn = raw.coveLedOn
  if (typeof raw.mainLightsOn === 'boolean') base.mainLightsOn = raw.mainLightsOn
  if (typeof raw.accentLampsOn === 'boolean') base.accentLampsOn = raw.accentLampsOn
  return base
}

function sanitizeDecorFinish(raw: Partial<DecorFinishState> | undefined): DecorFinishState {
  const base = { ...DEFAULT_DECOR_FINISH }
  if (!raw || typeof raw !== 'object') return base
  if (typeof raw.tvWallPanel === 'string' && raw.tvWallPanel) base.tvWallPanel = raw.tvWallPanel
  if (typeof raw.tvWallSlats === 'string' && raw.tvWallSlats) base.tvWallSlats = raw.tvWallSlats
  if (typeof raw.tvWallLedOn === 'boolean') base.tvWallLedOn = raw.tvWallLedOn
  if (typeof raw.curtainStyle === 'string' && raw.curtainStyle) base.curtainStyle = raw.curtainStyle
  if (typeof raw.rugStyle === 'string' && raw.rugStyle) base.rugStyle = raw.rugStyle
  if (typeof raw.wardrobeStyle === 'string' && raw.wardrobeStyle) base.wardrobeStyle = raw.wardrobeStyle
  if (typeof raw.sideboardStyle === 'string' && raw.sideboardStyle) base.sideboardStyle = raw.sideboardStyle
  if (typeof raw.artworkStyle === 'string' && raw.artworkStyle) base.artworkStyle = raw.artworkStyle
  if (typeof raw.doorStyle === 'string' && raw.doorStyle) base.doorStyle = raw.doorStyle
  return base
}

function sanitizeDecorFinishOverrides(
  raw: Partial<Record<BuiltInDecorId, string>> | undefined
): Partial<Record<BuiltInDecorId, string>> {
  const out: Partial<Record<BuiltInDecorId, string>> = {}
  if (!raw || typeof raw !== 'object') return out
  for (const id of BUILTIN_DECOR_IDS) {
    const val = raw[id]
    if (typeof val === 'string' && val.trim()) {
      out[id] = val.trim()
    }
  }
  return out
}

function sanitizeStringRecord(raw: Record<string, string> | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  if (!raw || typeof raw !== 'object') return out
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === 'string' && v.trim()) {
      out[k] = v.trim()
    }
  }
  return out
}

function sanitizeHiddenDecor(
  raw: Partial<Record<BuiltInDecorId, boolean>> | undefined
): Partial<Record<BuiltInDecorId, boolean>> {
  const out: Partial<Record<BuiltInDecorId, boolean>> = {}
  if (!raw || typeof raw !== 'object') return out
  for (const id of BUILTIN_DECOR_IDS) {
    if (raw[id] === true) out[id] = true
  }
  return out
}

function sanitizeRoomOverrides(
  raw: Record<string, RoomOverride> | undefined
): Record<string, RoomOverride> {
  const out: Record<string, RoomOverride> = {}
  if (!raw || typeof raw !== 'object') return out
  for (const [roomId, ov] of Object.entries(raw)) {
    if (!ov || typeof ov !== 'object') continue
    const customName = typeof ov.customName === 'string' ? ov.customName.trim().slice(0, 24) : ''
    const note = typeof ov.note === 'string' ? ov.note.trim().slice(0, 120) : ''
    if (customName || note) {
      out[roomId] = {
        ...(customName ? { customName } : {}),
        ...(note ? { note } : {}),
      }
    }
  }
  return out
}

function sanitizeSnapshot(raw: Partial<SchemeSnapshot> | undefined): SchemeSnapshot {
  const surfaceMaterial = createInitialSurfaceMaterials()
  const surfaceRepeat = createInitialSurfaceRepeats()
  const furnitureChoice = createInitialFurnitureChoices()
  const furnitureTransforms: Record<string, FurnitureTransform> = {}
  let wallMode: WallDisplayMode = 'full'
  let lightingPreset: LightingPresetId = 'daylight'

  if (raw?.surfaceMaterial) {
    for (const surface of SURFACE_IDS) {
      const candidate = raw.surfaceMaterial[surface]
      const asset = candidate ? getMaterialById(candidate) : undefined
      if (asset && asset.surface === getSurfaceMaterialGroup(surface)) {
        surfaceMaterial[surface] = asset.id
      }
    }
  }

  if (raw?.surfaceRepeat) {
    for (const surface of SURFACE_IDS) {
      const pair = raw.surfaceRepeat[surface]
      if (Array.isArray(pair) && pair.length === 2) {
        surfaceRepeat[surface] = [clampRepeatValue(pair[0]), clampRepeatValue(pair[1])]
      }
    }
  }

  if (raw?.furnitureChoice) {
    for (const anchor of ANCHORS) {
      const candidate = raw.furnitureChoice[anchor.id]
      const item = candidate ? getFurnitureById(candidate) : undefined
      if (item && item.category === anchor.category) {
        furnitureChoice[anchor.id] = item.id
      }
    }
  }

  if (raw?.furnitureTransforms && typeof raw.furnitureTransforms === 'object') {
    for (const anchor of ANCHORS) {
      const tr = raw.furnitureTransforms[anchor.id]
      if (tr && typeof tr === 'object') {
        furnitureTransforms[anchor.id] = clampTransform(anchor.id, tr)
      }
    }
  }

  if (raw?.wallMode === 'full' || raw?.wallMode === 'cutaway') {
    wallMode = raw.wallMode
  }

  if (
    raw?.lightingPreset === 'daylight' ||
    raw?.lightingPreset === 'warm' ||
    raw?.lightingPreset === 'night' ||
    raw?.lightingPreset === 'studio'
  ) {
    lightingPreset = raw.lightingPreset
  }

  return {
    surfaceMaterial,
    surfaceRepeat,
    roomFloorOverrides: sanitizeStringRecord(raw?.roomFloorOverrides),
    furnitureChoice,
    furnitureTransforms,
    furnitureFinishOverrides: sanitizeStringRecord(raw?.furnitureFinishOverrides),
    tvSizeInches: sanitizeTvSize(raw?.tvSizeInches),
    wallMode,
    lightingPreset,
    customLighting: sanitizeCustomLighting(raw?.customLighting),
    decorFinish: sanitizeDecorFinish(raw?.decorFinish),
    decorFinishOverrides: sanitizeDecorFinishOverrides(raw?.decorFinishOverrides),
    hiddenDecor: sanitizeHiddenDecor(raw?.hiddenDecor),
    roomOverrides: sanitizeRoomOverrides(raw?.roomOverrides),
  }
}

const SCHEME_ACCENTS = ['#b55635', '#526b5c', '#4c6278', '#8d6b47', '#6c5875', '#3d4042']

function sanitizeSavedSchemes(raw: SavedScheme[] | undefined): SavedScheme[] {
  if (!Array.isArray(raw)) return []
  const list: SavedScheme[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object' || typeof item.id !== 'string' || item.isBuiltIn) continue
    const name = typeof item.name === 'string' && item.name.trim() ? item.name.trim().slice(0, 28) : '未命名方案'
    list.push({
      id: item.id,
      name,
      description: typeof item.description === 'string' ? item.description.slice(0, 80) : undefined,
      accentColor: typeof item.accentColor === 'string' ? item.accentColor : SCHEME_ACCENTS[list.length % SCHEME_ACCENTS.length],
      createdAt: Number.isFinite(item.createdAt) ? item.createdAt : Date.now(),
      updatedAt: Number.isFinite(item.updatedAt) ? item.updatedAt : Date.now(),
      snapshot: sanitizeSnapshot(item.snapshot),
    })
  }
  return list
}

function sanitizePersisted(raw: Partial<PersistedSlice> | undefined): PersistedSlice {
  const snap = sanitizeSnapshot(raw)
  const savedSchemes = sanitizeSavedSchemes(raw?.savedSchemes)
  const activeSchemeId = typeof raw?.activeSchemeId === 'string' ? raw.activeSchemeId : BUILTIN_SCHEMES[0].id

  return {
    ...snap,
    savedSchemes,
    activeSchemeId,
  }
}

function schemeToPersistedPatch(scheme: ShareableScheme): Partial<PersistedSlice> {
  return {
    surfaceMaterial: scheme.sm as Record<SurfaceId, string> | undefined,
    surfaceRepeat: scheme.sr as Record<SurfaceId, [number, number]> | undefined,
    roomFloorOverrides: scheme.rf,
    furnitureChoice: scheme.fc,
    furnitureTransforms: scheme.ft,
    furnitureFinishOverrides: scheme.ff,
    tvSizeInches: scheme.ts ? sanitizeTvSize(scheme.ts) : undefined,
    wallMode: scheme.wm,
    lightingPreset: scheme.lp,
    customLighting: scheme.cl ? sanitizeCustomLighting(scheme.cl) : undefined,
    decorFinish: scheme.df ? sanitizeDecorFinish(scheme.df) : undefined,
    decorFinishOverrides: scheme.do,
    hiddenDecor: scheme.hd,
    roomOverrides: scheme.ro,
    activeSchemeId: null,
  }
}

function extractCurrentSnapshot(s: DecorStoreState): SchemeSnapshot {
  const furnitureTransforms: Record<string, FurnitureTransform> = {}
  for (const [k, v] of Object.entries(s.furnitureTransforms)) {
    furnitureTransforms[k] = { ...v }
  }
  const roomOverrides: Record<string, RoomOverride> = {}
  for (const [k, v] of Object.entries(s.roomOverrides)) {
    roomOverrides[k] = { ...v }
  }
  return {
    surfaceMaterial: { ...s.surfaceMaterial },
    surfaceRepeat: {
      wall: [...s.surfaceRepeat.wall],
      floor: [...s.surfaceRepeat.floor],
      bedroomFloor: [...s.surfaceRepeat.bedroomFloor],
      wetFloor: [...s.surfaceRepeat.wetFloor],
      ceiling: [...s.surfaceRepeat.ceiling],
    },
    roomFloorOverrides: { ...s.roomFloorOverrides },
    furnitureChoice: { ...s.furnitureChoice },
    furnitureTransforms,
    furnitureFinishOverrides: { ...s.furnitureFinishOverrides },
    tvSizeInches: s.tvSizeInches,
    wallMode: s.wallMode,
    lightingPreset: s.lightingPreset,
    customLighting: { ...s.customLighting },
    decorFinish: { ...s.decorFinish },
    decorFinishOverrides: { ...s.decorFinishOverrides },
    hiddenDecor: { ...s.hiddenDecor },
    roomOverrides,
  }
}

const initialSharedScheme = readSchemeFromUrl()
let toastSeq = 1
let teleportSeq = 1

export const useDecorStore = create<DecorStoreState>()(
  persist(
    (set, get) => ({
      selected: null,
      activeTab: 'materials',
      viewMode: 'orbit',
      vrPose: { ...DEFAULT_VR_POSE },
      vrClickMode: 'walk',
      vrTeleportTarget: null,
      draggingFurnitureId: null,

      surfaceMaterial: createInitialSurfaceMaterials(),
      surfaceRepeat: createInitialSurfaceRepeats(),
      roomFloorOverrides: {},
      surfaceUpload: createInitialSurfaceUploads(),
      surfaceUploadRepeat: createInitialUploadRepeats(),
      previousSurfaceMaterial: {},
      decorFinish: { ...DEFAULT_DECOR_FINISH },
      decorFinishOverrides: {},
      hiddenDecor: {},
      roomOverrides: {},
      savedSchemes: [],
      activeSchemeId: BUILTIN_SCHEMES[0].id,
      decorUpload: { tvWall: null, artworkLiving: null, artworkFoyer: null },
      furnitureChoice: createInitialFurnitureChoices(),
      furnitureTransforms: {},
      furnitureFinishOverrides: {},
      tvSizeInches: 75,
      furnitureUpload: createInitialAnchorNullMap<string>(),
      furnitureTextureReport: createInitialAnchorNullMap<FurnitureTextureReport>(),
      uploads: {},
      uploadOrder: [],
      cameraPreset: 'living',
      cameraTrigger: 0,
      cameraLens: 'wide',
      wallMode: 'full',
      lightingPreset: 'daylight',
      customLighting: { ...DEFAULT_CUSTOM_LIGHTING },
      showRoomLabels: false,
      renderQuality: 'high',
      transformMode: 'off',
      snapToGrid: true,
      gizmoDragging: false,
      roomCustomGlb: null,
      roomGlbReport: null,
      furnitureCustomGlb: createInitialAnchorNullMap<CustomGlbAsset>(),
      furnitureModelReport: createInitialAnchorNullMap<ModelInspectionReport>(),
      loadedFromShareLink: Boolean(initialSharedScheme),
      toast: initialSharedScheme
        ? {
            id: ++toastSeq,
            message: '已加载分享的装修方案，可自由换材、调光与拖动家具',
            tone: 'info',
          }
        : null,

      setSelected: (selection) =>
        set((state) => ({
          selected: selection,
          activeTab:
            selection?.kind === 'surface' || selection?.kind === 'room'
              ? 'materials'
              : selection?.kind === 'furniture'
                ? 'furniture'
                : selection?.kind === 'decor'
                  ? selection.id.startsWith('chandelier')
                    ? 'lighting'
                    : 'materials'
                  : state.activeTab,
          transformMode: selection?.kind === 'furniture' ? state.transformMode : 'off',
          gizmoDragging: false,
          draggingFurnitureId: null,
        })),

      selectSurface: (surface, roomId, autoFocus = false) =>
        set((state) => {
          const nextCam = autoFocus
            ? pickCameraPresetIfOutOfView(
                state.cameraPreset,
                state.viewMode,
                getCameraForSurface(surface).preferred,
                getCameraForSurface(surface).visibleIn
              )
            : null
          return {
            selected: { kind: 'surface', id: surface, roomId },
            activeTab: 'materials',
            transformMode: 'off',
            gizmoDragging: false,
            draggingFurnitureId: null,
            ...(nextCam
              ? { cameraPreset: nextCam, cameraTrigger: state.cameraTrigger + 1 }
              : {}),
          }
        }),

      selectFurniture: (anchorId, autoFocus = false) =>
        set((state) => {
          const nextCam = autoFocus
            ? pickCameraPresetIfOutOfView(
                state.cameraPreset,
                state.viewMode,
                getCameraForAnchor(anchorId).preferred,
                getCameraForAnchor(anchorId).visibleIn
              )
            : null
          return {
            selected: { kind: 'furniture', anchorId },
            activeTab: 'furniture',
            gizmoDragging: false,
            ...(nextCam
              ? { cameraPreset: nextCam, cameraTrigger: state.cameraTrigger + 1 }
              : {}),
          }
        }),

      selectDecor: (id, roomId, autoFocus = false) =>
        set((state) => {
          const nextCam = autoFocus
            ? pickCameraPresetIfOutOfView(
                state.cameraPreset,
                state.viewMode,
                getCameraForDecor(id).preferred,
                getCameraForDecor(id).visibleIn
              )
            : null
          return {
            selected: { kind: 'decor', id, roomId },
            activeTab: id.startsWith('chandelier') ? 'lighting' : 'materials',
            transformMode: 'off',
            gizmoDragging: false,
            draggingFurnitureId: null,
            ...(nextCam
              ? { cameraPreset: nextCam, cameraTrigger: state.cameraTrigger + 1 }
              : {}),
          }
        }),

      selectRoom: (roomId, autoFocus = false) => {
        const room = getRoomById(roomId)
        set((state) => {
          const nextCam =
            autoFocus && room
              ? pickCameraPresetIfOutOfView(
                  state.cameraPreset,
                  state.viewMode,
                  room.id === 'master'
                    ? 'master'
                    : room.id === 'bed1' || room.id === 'bed2' || room.id === 'guestBath'
                      ? 'bedrooms'
                      : room.id === 'kitchen'
                        ? 'kitchen'
                        : room.id === 'balcony'
                          ? 'balcony'
                          : 'living',
                  room.id === 'master'
                    ? ['master', 'overview', 'top']
                    : room.id === 'bed1' || room.id === 'bed2' || room.id === 'guestBath'
                      ? ['bedrooms', 'overview', 'top']
                      : room.id === 'kitchen'
                        ? ['kitchen', 'overview', 'top']
                        : room.id === 'balcony'
                          ? ['balcony', 'southView', 'overview', 'top']
                          : ['living', 'southView', 'overview', 'top']
                )
              : null
          return {
            selected: room
              ? { kind: 'surface', id: room.surface, roomId: room.id }
              : { kind: 'room', roomId },
            activeTab: 'materials',
            transformMode: 'off',
            gizmoDragging: false,
            draggingFurnitureId: null,
            ...(nextCam
              ? { cameraPreset: nextCam, cameraTrigger: state.cameraTrigger + 1 }
              : {}),
          }
        })
      },

      setDecorFinish: (partial) =>
        set((state) => {
          const nextOverrides = { ...state.decorFinishOverrides }
          if (partial.tvWallSlats !== undefined) delete nextOverrides.masterHeadboard
          if (partial.curtainStyle !== undefined) {
            delete nextOverrides.curtainLiving
            delete nextOverrides.curtainMaster
          }
          if (partial.rugStyle !== undefined) {
            delete nextOverrides.rugLiving
            delete nextOverrides.rugMaster
          }
          if (partial.wardrobeStyle !== undefined) {
            delete nextOverrides.wardrobeMaster
            delete nextOverrides.wardrobeBed1
            delete nextOverrides.wardrobeBed2
            delete nextOverrides.laundryCabinet
            delete nextOverrides.entryCabinet
            delete nextOverrides.kitchenCabinets
            delete nextOverrides.bathFixtures
          }
          if (partial.sideboardStyle !== undefined) {
            delete nextOverrides.sideboard
            delete nextOverrides.balconySet
          }
          if (partial.artworkStyle !== undefined) {
            delete nextOverrides.artworkLiving
            delete nextOverrides.artworkFoyer
          }
          if (partial.doorStyle !== undefined) {
            delete nextOverrides.doors
          }
          return {
            decorFinish: sanitizeDecorFinish({
              ...state.decorFinish,
              ...partial,
            }),
            decorFinishOverrides: nextOverrides,
          }
        }),

      setDecorElementFinish: (decorId, optionId) =>
        set((state) => {
          const camRule = getCameraForDecor(decorId)
          const nextCam = pickCameraPresetIfOutOfView(
            state.cameraPreset,
            state.viewMode,
            camRule.preferred,
            camRule.visibleIn
          )
          return {
            decorFinishOverrides: {
              ...state.decorFinishOverrides,
              [decorId]: optionId,
            },
            ...(nextCam
              ? { cameraPreset: nextCam, cameraTrigger: state.cameraTrigger + 1 }
              : {}),
          }
        }),

      clearDecorElementFinish: (decorId) =>
        set((state) => {
          const next = { ...state.decorFinishOverrides }
          delete next[decorId]
          return { decorFinishOverrides: next }
        }),

      setFurnitureFinish: (anchorId, finishId) =>
        set((state) => {
          const next = { ...state.furnitureFinishOverrides }
          if (!finishId || finishId === 'default') {
            delete next[anchorId]
          } else {
            next[anchorId] = finishId
          }
          return { furnitureFinishOverrides: next }
        }),

      setRoomFloorMaterial: (roomId, materialId) => {
        const asset = getMaterialById(materialId)
        const room = getRoomById(roomId)
        set((state) => ({
          roomFloorOverrides: {
            ...state.roomFloorOverrides,
            [roomId]: materialId,
          },
          ...(asset
            ? {
                toast: {
                  id: ++toastSeq,
                  message: `已单独更换「${room?.name ?? roomId}」地面：${asset.name}`,
                  tone: 'success' as const,
                },
              }
            : {}),
        }))
      },

      clearRoomFloorMaterial: (roomId) =>
        set((state) => {
          const next = { ...state.roomFloorOverrides }
          delete next[roomId]
          return { roomFloorOverrides: next }
        }),

      setCameraLens: (lens) => set({ cameraLens: lens }),

      deleteFurniture: (anchorId) => {
        const anchor = getAnchorById(anchorId)
        set((state) => {
          const current =
            state.furnitureTransforms[anchorId] ?? getDefaultFurnitureTransform(anchorId)
          return {
            furnitureTransforms: {
              ...state.furnitureTransforms,
              [anchorId]: { ...current, hidden: true },
            },
            selected:
              state.selected?.kind === 'furniture' && state.selected.anchorId === anchorId
                ? null
                : state.selected,
            transformMode: 'off',
            gizmoDragging: false,
            draggingFurnitureId: null,
            toast: {
              id: ++toastSeq,
              message: `已删除「${anchor?.label ?? anchorId}」，可在面板一键恢复`,
              tone: 'info',
            },
          }
        })
      },

      restoreFurniture: (anchorId) => {
        const anchor = getAnchorById(anchorId)
        set((state) => {
          const current =
            state.furnitureTransforms[anchorId] ?? getDefaultFurnitureTransform(anchorId)
          return {
            furnitureTransforms: {
              ...state.furnitureTransforms,
              [anchorId]: { ...current, hidden: false },
            },
            selected: { kind: 'furniture', anchorId },
            toast: {
              id: ++toastSeq,
              message: `已恢复「${anchor?.label ?? anchorId}」`,
              tone: 'success',
            },
          }
        })
      },

      deleteDecor: (decorId) => {
        const spec = BUILTIN_DECOR_SPECS[decorId]
        set((state) => ({
          hiddenDecor: {
            ...state.hiddenDecor,
            [decorId]: true,
          },
          selected:
            state.selected?.kind === 'decor' && state.selected.id === decorId
              ? null
              : state.selected,
          toast: {
            id: ++toastSeq,
            message: `已删除「${spec.name}」，可在面板一键恢复`,
            tone: 'info',
          },
        }))
      },

      restoreDecor: (decorId) => {
        const spec = BUILTIN_DECOR_SPECS[decorId]
        set((state) => {
          const next = { ...state.hiddenDecor }
          delete next[decorId]
          return {
            hiddenDecor: next,
            selected: { kind: 'decor', id: decorId },
            toast: {
              id: ++toastSeq,
              message: `已恢复「${spec.name}」`,
              tone: 'success',
            },
          }
        })
      },

      restoreAllDeleted: () => {
        set((state) => {
          const nextTransforms: Record<string, FurnitureTransform> = {}
          for (const [k, v] of Object.entries(state.furnitureTransforms)) {
            nextTransforms[k] = { ...v, hidden: false }
          }
          return {
            furnitureTransforms: nextTransforms,
            hiddenDecor: {},
            toast: {
              id: ++toastSeq,
              message: '已恢复全屋所有已删除的家具与软硬装元素',
              tone: 'success',
            },
          }
        })
      },

      updateRoomOverride: (roomId, partial) =>
        set((state) => {
          const prev = state.roomOverrides[roomId] ?? {}
          const merged: RoomOverride = {
            customName:
              partial.customName !== undefined
                ? partial.customName.trim().slice(0, 24)
                : prev.customName,
            note: partial.note !== undefined ? partial.note.trim().slice(0, 120) : prev.note,
          }
          const next = { ...state.roomOverrides }
          if (!merged.customName && !merged.note) {
            delete next[roomId]
          } else {
            next[roomId] = merged
          }
          return { roomOverrides: next }
        }),

      resetRoomOverride: (roomId) =>
        set((state) => {
          const next = { ...state.roomOverrides }
          delete next[roomId]
          return { roomOverrides: next }
        }),

      applyScheme: (schemeId) => {
        const state = get()
        const all = [...BUILTIN_SCHEMES, ...state.savedSchemes]
        const target = all.find((item) => item.id === schemeId)
        if (!target) return
        const snap = sanitizeSnapshot(target.snapshot)
        set({
          ...snap,
          activeSchemeId: target.id,
          surfaceUpload: createInitialSurfaceUploads(),
          decorUpload: { tvWall: null, artworkLiving: null, artworkFoyer: null },
          furnitureUpload: createInitialAnchorNullMap<string>(),
          furnitureTextureReport: createInitialAnchorNullMap<FurnitureTextureReport>(),
          selected: null,
          transformMode: 'off',
          gizmoDragging: false,
          draggingFurnitureId: null,
          toast: {
            id: ++toastSeq,
            message: `已切换至方案「${target.name}」`,
            tone: 'success',
          },
        })
      },

      saveCurrentAsScheme: (name, description) => {
        const state = get()
        const trimmed = name.trim().slice(0, 28) || `我的装修方案 ${state.savedSchemes.length + 1}`
        const now = Date.now()
        const created: SavedScheme = {
          id: `user-${now}-${Math.random().toString(36).slice(2, 6)}`,
          name: trimmed,
          description: description?.trim().slice(0, 80) || undefined,
          accentColor: SCHEME_ACCENTS[state.savedSchemes.length % SCHEME_ACCENTS.length],
          createdAt: now,
          updatedAt: now,
          snapshot: extractCurrentSnapshot(state),
        }
        set({
          savedSchemes: [created, ...state.savedSchemes],
          activeSchemeId: created.id,
          toast: {
            id: ++toastSeq,
            message: `已保存配置「${created.name}」，可随时一键切换展示`,
            tone: 'success',
          },
        })
        return created
      },

      updateSavedScheme: (schemeId) => {
        const state = get()
        const target = state.savedSchemes.find((s) => s.id === schemeId)
        if (!target) return
        const snap = extractCurrentSnapshot(state)
        set({
          savedSchemes: state.savedSchemes.map((item) =>
            item.id === schemeId ? { ...item, updatedAt: Date.now(), snapshot: snap } : item
          ),
          activeSchemeId: schemeId,
          toast: {
            id: ++toastSeq,
            message: `已将当前修改覆盖保存至「${target.name}」`,
            tone: 'success',
          },
        })
      },

      renameSavedScheme: (schemeId, name) => {
        const trimmed = name.trim().slice(0, 28)
        if (!trimmed) return
        set((state) => ({
          savedSchemes: state.savedSchemes.map((item) =>
            item.id === schemeId ? { ...item, name: trimmed, updatedAt: Date.now() } : item
          ),
        }))
      },

      deleteSavedScheme: (schemeId) => {
        const state = get()
        const target = state.savedSchemes.find((s) => s.id === schemeId)
        if (!target) return
        set({
          savedSchemes: state.savedSchemes.filter((item) => item.id !== schemeId),
          activeSchemeId: state.activeSchemeId === schemeId ? null : state.activeSchemeId,
          toast: {
            id: ++toastSeq,
            message: `已删除保存方案「${target.name}」`,
            tone: 'info',
          },
        })
      },

      cycleScheme: (direction) => {
        const state = get()
        const all = [...BUILTIN_SCHEMES, ...state.savedSchemes]
        if (all.length === 0) return
        const idx = all.findIndex((s) => s.id === state.activeSchemeId)
        const nextIdx =
          idx === -1
            ? 0
            : (idx + direction + all.length) % all.length
        get().applyScheme(all[nextIdx].id)
      },

      applyUploadToDecor: (target, uploadId) => {
        const upload = get().uploads[uploadId]
        if (!upload) return
        set((state) => ({
          selected: { kind: 'decor', id: target },
          activeTab: 'materials',
          decorUpload: {
            ...state.decorUpload,
            [target]: uploadId,
          },
        }))
      },

      clearDecorUpload: (target) =>
        set((state) => ({
          decorUpload: {
            ...state.decorUpload,
            [target]: null,
          },
        })),

      setActiveTab: (tab) => set({ activeTab: tab }),

      setViewMode: (mode) =>
        set((state) => ({
          viewMode: mode,
          wallMode: mode === 'vr' ? 'full' : state.wallMode,
          transformMode: 'off',
          gizmoDragging: false,
          draggingFurnitureId: null,
          vrTeleportTarget: null,
        })),

      enterVrAt: (bpX, bpZ, yaw) => {
        const [wx, wz] = clampVrWorldPos(toWorldX(bpX), toWorldZ(bpZ))
        const state = get()
        if (state.viewMode === 'vr') {
          set({
            vrTeleportTarget: { x: wx, z: wz, yaw, seq: ++teleportSeq },
          })
        } else {
          set({
            viewMode: 'vr',
            wallMode: 'full',
            transformMode: 'off',
            gizmoDragging: false,
            draggingFurnitureId: null,
            vrTeleportTarget: null,
            vrPose: {
              ...state.vrPose,
              x: wx,
              z: wz,
              yaw: yaw ?? state.vrPose.yaw,
              pitch: -0.04,
            },
          })
        }
      },

      teleportVrToWorld: (x, z, yaw) => {
        const [cx, cz] = clampVrWorldPos(x, z)
        set({
          vrTeleportTarget: { x: cx, z: cz, yaw, seq: ++teleportSeq },
        })
      },

      setVrPose: (partial) =>
        set((state) => ({
          vrPose: { ...state.vrPose, ...partial },
        })),

      setVrEyeHeight: (eyeHeight) =>
        set((state) => ({
          vrPose: { ...state.vrPose, eyeHeight },
        })),

      setVrClickMode: (mode) => set({ vrClickMode: mode }),

      setDraggingFurnitureId: (anchorId) =>
        set({
          draggingFurnitureId: anchorId,
          gizmoDragging: Boolean(anchorId),
        }),

      setSurfaceMaterial: (surface, materialId) => {
        const asset = getMaterialOrFallback(materialId, surface)
        set((state) => {
          // 切换大区材质时自动清除该大区下各单间的旧覆盖，杜绝“点了材质卡片却被单间覆盖拦住无反应”！
          const nextRoomOverrides = { ...state.roomFloorOverrides }
          for (const room of ROOM_SPECS) {
            if (room.surface === surface) {
              delete nextRoomOverrides[room.id]
            }
          }
          const camRule = getCameraForSurface(surface)
          const nextCam = pickCameraPresetIfOutOfView(
            state.cameraPreset,
            state.viewMode,
            camRule.preferred,
            camRule.visibleIn
          )
          return {
            surfaceMaterial: {
              ...state.surfaceMaterial,
              [surface]: asset.id,
            },
            surfaceRepeat: {
              ...state.surfaceRepeat,
              [surface]: [...asset.repeat] as [number, number],
            },
            surfaceUpload: {
              ...state.surfaceUpload,
              [surface]: null,
            },
            roomFloorOverrides: nextRoomOverrides,
            previousSurfaceMaterial: {
              ...state.previousSurfaceMaterial,
              [surface]: asset.id,
            },
            ...(nextCam
              ? { cameraPreset: nextCam, cameraTrigger: state.cameraTrigger + 1 }
              : {}),
            toast: {
              id: ++toastSeq,
              message: `已切换${SURFACE_LABELS[surface]}：${asset.name}`,
              tone: 'success',
            },
          }
        })
      },

      setSurfaceRepeat: (surface, repeat) => {
        const next: [number, number] = [clampRepeatValue(repeat[0]), clampRepeatValue(repeat[1])]
        set((state) => {
          if (state.surfaceUpload[surface]) {
            return {
              surfaceUploadRepeat: {
                ...state.surfaceUploadRepeat,
                [surface]: next,
              },
            }
          }
          return {
            surfaceRepeat: {
              ...state.surfaceRepeat,
              [surface]: next,
            },
          }
        })
      },

      setFurnitureChoice: (anchorId, furnitureId) => {
        const item = getFurnitureById(furnitureId)
        if (!item) return
        const anchor = getAnchorById(anchorId)
        set((state) => {
          const camRule = getCameraForAnchor(anchorId)
          const nextCam = pickCameraPresetIfOutOfView(
            state.cameraPreset,
            state.viewMode,
            camRule.preferred,
            camRule.visibleIn
          )
          // 若该家具之前被隐藏删除，换款时自动恢复显示
          const curTr = state.furnitureTransforms[anchorId]
          const nextTransforms =
            curTr?.hidden
              ? { ...state.furnitureTransforms, [anchorId]: { ...curTr, hidden: false } }
              : state.furnitureTransforms
          return {
            furnitureChoice: {
              ...state.furnitureChoice,
              [anchorId]: item.id,
            },
            furnitureTransforms: nextTransforms,
            furnitureTextureReport: {
              ...state.furnitureTextureReport,
              [anchorId]: null,
            },
            ...(nextCam
              ? { cameraPreset: nextCam, cameraTrigger: state.cameraTrigger + 1 }
              : {}),
            toast: {
              id: ++toastSeq,
              message: `已更换${anchor?.label ?? ''}：${item.name}`,
              tone: 'success',
            },
          }
        })
      },

      setTvSizeInches: (size) => {
        const clean = sanitizeTvSize(size)
        const spec = getTvSizeSpec(clean)
        set((state) => {
          const camRule = getCameraForAnchor('cabinet')
          const nextCam = pickCameraPresetIfOutOfView(
            state.cameraPreset,
            state.viewMode,
            camRule.preferred,
            camRule.visibleIn
          )
          return {
            tvSizeInches: clean,
            ...(nextCam
              ? { cameraPreset: nextCam, cameraTrigger: state.cameraTrigger + 1 }
              : {}),
            toast: {
              id: ++toastSeq,
              message: `电视已切换为 ${spec.label}（${spec.widthCm}×${spec.heightCm}cm）`,
              tone: 'success',
            },
          }
        })
      },

      setFurnitureTransform: (anchorId, partial) => {
        set((state) => {
          const current =
            state.furnitureTransforms[anchorId] ?? getDefaultFurnitureTransform(anchorId)
          const merged = clampTransform(anchorId, { ...current, ...partial })
          return {
            furnitureTransforms: {
              ...state.furnitureTransforms,
              [anchorId]: merged,
            },
          }
        })
      },

      resetFurnitureTransform: (anchorId) => {
        set((state) => {
          const next = { ...state.furnitureTransforms }
          delete next[anchorId]
          return { furnitureTransforms: next }
        })
      },

      setTransformMode: (mode) => set({ transformMode: mode }),

      toggleSnapToGrid: () => set((state) => ({ snapToGrid: !state.snapToGrid })),

      setGizmoDragging: (dragging) => set({ gizmoDragging: dragging }),

      registerUpload: (upload) => {
        set((state) => ({
          uploads: {
            ...state.uploads,
            [upload.id]: upload,
          },
          uploadOrder: [upload.id, ...state.uploadOrder.filter((id) => id !== upload.id)],
        }))
      },

      applyUploadToSurface: (surface, uploadId) => {
        const upload = get().uploads[uploadId]
        if (!upload) return
        set((state) => ({
          selected: { kind: 'surface', id: surface },
          activeTab: 'materials',
          transformMode: 'off',
          previousSurfaceMaterial: {
            ...state.previousSurfaceMaterial,
            [surface]: state.surfaceUpload[surface]
              ? state.previousSurfaceMaterial[surface] ?? state.surfaceMaterial[surface]
              : state.surfaceMaterial[surface],
          },
          surfaceMaterial: {
            ...state.surfaceMaterial,
            [surface]: DEFAULT_SURFACE_MATERIAL[surface],
          },
          surfaceUpload: {
            ...state.surfaceUpload,
            [surface]: uploadId,
          },
          surfaceUploadRepeat: {
            ...state.surfaceUploadRepeat,
            [surface]: state.surfaceUpload[surface]
              ? state.surfaceUploadRepeat[surface]
              : [1.5, 1.5],
          },
        }))
      },

      clearSurfaceUpload: (surface) => {
        set((state) => {
          const restored =
            state.previousSurfaceMaterial[surface] ?? DEFAULT_SURFACE_MATERIAL[surface]
          return {
            surfaceUpload: {
              ...state.surfaceUpload,
              [surface]: null,
            },
            surfaceMaterial: {
              ...state.surfaceMaterial,
              [surface]: restored,
            },
          }
        })
      },

      applyUploadToFurniture: (anchorId, uploadId) => {
        const upload = get().uploads[uploadId]
        if (!upload) return
        set((state) => ({
          selected: { kind: 'furniture', anchorId },
          activeTab: 'furniture',
          furnitureUpload: {
            ...state.furnitureUpload,
            [anchorId]: uploadId,
          },
        }))
      },

      clearFurnitureUpload: (anchorId) => {
        set((state) => ({
          furnitureUpload: {
            ...state.furnitureUpload,
            [anchorId]: null,
          },
          furnitureTextureReport: {
            ...state.furnitureTextureReport,
            [anchorId]: null,
          },
        }))
      },

      setFurnitureTextureReport: (anchorId, report) => {
        set((state) => {
          const prev = state.furnitureTextureReport[anchorId]
          if (
            prev?.mode === report?.mode &&
            prev?.uploadId === report?.uploadId &&
            prev?.matchedMaterials.join(',') === report?.matchedMaterials.join(',')
          ) {
            return state
          }
          return {
            furnitureTextureReport: {
              ...state.furnitureTextureReport,
              [anchorId]: report,
            },
          }
        })
      },

      setRoomCustomGlb: (asset) => {
        const prev = get().roomCustomGlb
        set({
          roomCustomGlb: asset,
          roomGlbReport: null,
        })
        if (prev && prev.url !== asset?.url) {
          window.setTimeout(() => URL.revokeObjectURL(prev.url), 300)
        }
      },

      setRoomGlbReport: (report) => set({ roomGlbReport: report }),

      setFurnitureCustomGlb: (anchorId, asset) => {
        const prev = get().furnitureCustomGlb[anchorId]
        set((state) => ({
          furnitureCustomGlb: {
            ...state.furnitureCustomGlb,
            [anchorId]: asset,
          },
          furnitureModelReport: {
            ...state.furnitureModelReport,
            [anchorId]: null,
          },
        }))
        if (prev && prev.url !== asset?.url) {
          window.setTimeout(() => URL.revokeObjectURL(prev.url), 300)
        }
      },

      setFurnitureModelReport: (anchorId, report) => {
        set((state) => {
          const prev = state.furnitureModelReport[anchorId]
          if (
            prev?.meshes.join(',') === report?.meshes.join(',') &&
            prev?.materials.join(',') === report?.materials.join(',')
          ) {
            return state
          }
          return {
            furnitureModelReport: {
              ...state.furnitureModelReport,
              [anchorId]: report,
            },
          }
        })
      },

      triggerCameraPreset: (preset) => {
        set((state) => ({
          viewMode: 'orbit',
          vrTeleportTarget: null,
          cameraPreset: preset,
          cameraTrigger: state.cameraTrigger + 1,
        }))
      },

      setWallMode: (mode) => set({ wallMode: mode }),

      setLightingPreset: (preset) => {
        const patch = LIGHTING_PRESET_PATCHES[preset]
        set((state) => ({
          lightingPreset: preset,
          customLighting: {
            ...state.customLighting,
            ...patch,
          },
        }))
      },

      applyLightingPreset: (preset) => {
        const patch = LIGHTING_PRESET_PATCHES[preset]
        set((state) => ({
          lightingPreset: preset,
          customLighting: {
            ...state.customLighting,
            ...patch,
          },
        }))
      },

      setCustomLighting: (partial) =>
        set((state) => {
          const nextOverrides = { ...state.decorFinishOverrides }
          if (partial.ceilingStyle !== undefined) {
            delete nextOverrides.chandelierLiving
            delete nextOverrides.chandelierDining
            delete nextOverrides.chandelierMaster
          }
          return {
            customLighting: sanitizeCustomLighting({
              ...state.customLighting,
              ...partial,
            }),
            decorFinishOverrides: nextOverrides,
          }
        }),

      toggleRoomLabels: () => set((state) => ({ showRoomLabels: !state.showRoomLabels })),

      toggleRenderQuality: () =>
        set((state) => ({
          renderQuality: state.renderQuality === 'high' ? 'fast' : 'high',
        })),

      buildShareUrl: () => {
        const s = get()
        const sm: Partial<Record<SurfaceId, string>> = {}
        const sr: Partial<Record<SurfaceId, [number, number]>> = {}
        for (const id of SURFACE_IDS) {
          if (s.surfaceMaterial[id] !== DEFAULT_SURFACE_MATERIAL[id]) {
            sm[id] = s.surfaceMaterial[id]
          }
          const defRep = getMaterialOrFallback(s.surfaceMaterial[id], id).repeat
          if (s.surfaceRepeat[id][0] !== defRep[0] || s.surfaceRepeat[id][1] !== defRep[1]) {
            sr[id] = s.surfaceRepeat[id]
          }
        }
        const fc: Record<string, string> = {}
        for (const anchor of ANCHORS) {
          if (s.furnitureChoice[anchor.id] !== DEFAULT_FURNITURE_CHOICE[anchor.id]) {
            fc[anchor.id] = s.furnitureChoice[anchor.id]
          }
        }
        const cl: Partial<CustomLightingState> = {}
        const defCl = DEFAULT_CUSTOM_LIGHTING
        if (s.customLighting.ceilingStyle !== defCl.ceilingStyle) cl.ceilingStyle = s.customLighting.ceilingStyle
        if (s.customLighting.kelvin !== defCl.kelvin) cl.kelvin = s.customLighting.kelvin
        if (s.customLighting.interiorBrightness !== defCl.interiorBrightness) {
          cl.interiorBrightness = s.customLighting.interiorBrightness
        }
        if (s.customLighting.sunBrightness !== defCl.sunBrightness) {
          cl.sunBrightness = s.customLighting.sunBrightness
        }
        if (s.customLighting.coveLedOn !== defCl.coveLedOn) cl.coveLedOn = s.customLighting.coveLedOn
        if (s.customLighting.mainLightsOn !== defCl.mainLightsOn) cl.mainLightsOn = s.customLighting.mainLightsOn
        if (s.customLighting.accentLampsOn !== defCl.accentLampsOn) {
          cl.accentLampsOn = s.customLighting.accentLampsOn
        }

        const df: Partial<DecorFinishState> = {}
        const defDf = DEFAULT_DECOR_FINISH
        if (s.decorFinish.tvWallPanel !== defDf.tvWallPanel) df.tvWallPanel = s.decorFinish.tvWallPanel
        if (s.decorFinish.tvWallSlats !== defDf.tvWallSlats) df.tvWallSlats = s.decorFinish.tvWallSlats
        if (s.decorFinish.tvWallLedOn !== defDf.tvWallLedOn) df.tvWallLedOn = s.decorFinish.tvWallLedOn
        if (s.decorFinish.curtainStyle !== defDf.curtainStyle) df.curtainStyle = s.decorFinish.curtainStyle
        if (s.decorFinish.rugStyle !== defDf.rugStyle) df.rugStyle = s.decorFinish.rugStyle
        if (s.decorFinish.wardrobeStyle !== defDf.wardrobeStyle) df.wardrobeStyle = s.decorFinish.wardrobeStyle
        if (s.decorFinish.sideboardStyle !== defDf.sideboardStyle) df.sideboardStyle = s.decorFinish.sideboardStyle
        if (s.decorFinish.artworkStyle !== defDf.artworkStyle) df.artworkStyle = s.decorFinish.artworkStyle
        if (s.decorFinish.doorStyle !== defDf.doorStyle) df.doorStyle = s.decorFinish.doorStyle

        const scheme: ShareableScheme = {
          v: 2,
          ...(Object.keys(sm).length > 0 ? { sm } : {}),
          ...(Object.keys(sr).length > 0 ? { sr } : {}),
          ...(Object.keys(s.roomFloorOverrides).length > 0 ? { rf: s.roomFloorOverrides } : {}),
          ...(Object.keys(fc).length > 0 ? { fc } : {}),
          ...(Object.keys(s.furnitureTransforms).length > 0 ? { ft: s.furnitureTransforms } : {}),
          ...(Object.keys(s.furnitureFinishOverrides).length > 0 ? { ff: s.furnitureFinishOverrides } : {}),
          ...(s.tvSizeInches !== 75 ? { ts: s.tvSizeInches } : {}),
          ...(s.wallMode !== 'full' ? { wm: s.wallMode } : {}),
          ...(s.lightingPreset !== 'daylight' ? { lp: s.lightingPreset } : {}),
          ...(Object.keys(cl).length > 0 ? { cl } : {}),
          ...(Object.keys(df).length > 0 ? { df } : {}),
          ...(Object.keys(s.decorFinishOverrides).length > 0 ? { do: s.decorFinishOverrides } : {}),
          ...(Object.keys(s.hiddenDecor).length > 0 ? { hd: s.hiddenDecor } : {}),
          ...(Object.keys(s.roomOverrides).length > 0 ? { ro: s.roomOverrides } : {}),
        }

        const url = encodeSchemeToUrl(scheme)
        window.history.replaceState(null, '', url)

        const hasLocalSessionAssets =
          Object.values(s.surfaceUpload).some(Boolean) ||
          Object.values(s.decorUpload).some(Boolean) ||
          Object.values(s.furnitureUpload).some(Boolean) ||
          Boolean(s.roomCustomGlb) ||
          Object.values(s.furnitureCustomGlb).some(Boolean)

        return { url, hasLocalSessionAssets }
      },

      showToast: (message, tone = 'info') => {
        const id = ++toastSeq
        set({ toast: { id, message, tone } })
      },

      clearToast: () => set({ toast: null }),

      resetAll: () => {
        const stateSnapshot = get()
        const oldUploads = Object.values(stateSnapshot.uploads)
        const oldGlbUrls: string[] = []
        if (stateSnapshot.roomCustomGlb) oldGlbUrls.push(stateSnapshot.roomCustomGlb.url)
        for (const asset of Object.values(stateSnapshot.furnitureCustomGlb)) {
          if (asset) oldGlbUrls.push(asset.url)
        }

        clearSchemeFromUrl()

        set((state) => ({
          selected: null,
          activeTab: 'materials',
          viewMode: 'orbit',
          vrPose: { ...DEFAULT_VR_POSE },
          vrClickMode: 'walk',
          vrTeleportTarget: null,
          draggingFurnitureId: null,
          surfaceMaterial: createInitialSurfaceMaterials(),
          surfaceRepeat: createInitialSurfaceRepeats(),
          roomFloorOverrides: {},
          surfaceUpload: createInitialSurfaceUploads(),
          surfaceUploadRepeat: createInitialUploadRepeats(),
          previousSurfaceMaterial: {},
          decorFinish: { ...DEFAULT_DECOR_FINISH },
          decorFinishOverrides: {},
          hiddenDecor: {},
          roomOverrides: {},
          activeSchemeId: BUILTIN_SCHEMES[0].id,
          decorUpload: { tvWall: null, artworkLiving: null, artworkFoyer: null },
          furnitureChoice: createInitialFurnitureChoices(),
          furnitureTransforms: {},
          furnitureFinishOverrides: {},
          tvSizeInches: 75,
          furnitureUpload: createInitialAnchorNullMap<string>(),
          furnitureTextureReport: createInitialAnchorNullMap<FurnitureTextureReport>(),
          uploads: {},
          uploadOrder: [],
          cameraPreset: 'living',
          cameraTrigger: state.cameraTrigger + 1,
          wallMode: 'full',
          lightingPreset: 'daylight',
          customLighting: { ...DEFAULT_CUSTOM_LIGHTING },
          transformMode: 'off',
          gizmoDragging: false,
          roomCustomGlb: null,
          roomGlbReport: null,
          furnitureCustomGlb: createInitialAnchorNullMap<CustomGlbAsset>(),
          furnitureModelReport: createInitialAnchorNullMap<ModelInspectionReport>(),
          toast: {
            id: ++toastSeq,
            message: '已恢复默认全屋样板间搭配、灯光与摆位',
            tone: 'success',
          },
        }))

        window.setTimeout(() => {
          for (const item of oldUploads) {
            URL.revokeObjectURL(item.objectUrl)
          }
          for (const url of oldGlbUrls) {
            URL.revokeObjectURL(url)
          }
        }, 300)
      },
    }),
    {
      name: 'home-decor-3d:v11-studio',
      storage: createJSONStorage(() => localStorage),
      partialize: (state): PersistedSlice => ({
        surfaceMaterial: state.surfaceMaterial,
        surfaceRepeat: state.surfaceRepeat,
        roomFloorOverrides: state.roomFloorOverrides,
        furnitureChoice: state.furnitureChoice,
        furnitureTransforms: state.furnitureTransforms,
        furnitureFinishOverrides: state.furnitureFinishOverrides,
        tvSizeInches: state.tvSizeInches,
        wallMode: state.wallMode,
        lightingPreset: state.lightingPreset,
        customLighting: state.customLighting,
        decorFinish: state.decorFinish,
        decorFinishOverrides: state.decorFinishOverrides,
        hiddenDecor: state.hiddenDecor,
        roomOverrides: state.roomOverrides,
        savedSchemes: state.savedSchemes,
        activeSchemeId: state.activeSchemeId,
      }),
      merge: (persistedState, currentState) => {
        const persisted = sanitizePersisted(persistedState as Partial<PersistedSlice> | undefined)
        if (initialSharedScheme) {
          const shared = sanitizePersisted({
            ...schemeToPersistedPatch(initialSharedScheme),
            savedSchemes: persisted.savedSchemes,
          })
          return {
            ...currentState,
            ...shared,
          }
        }
        return {
          ...currentState,
          ...persisted,
        }
      },
    }
  )
)
