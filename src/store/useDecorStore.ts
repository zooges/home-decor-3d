import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { ANCHORS, getAnchorById } from '../catalog/anchors'
import { DEFAULT_DECOR_FINISH } from '../catalog/decorElements'
import { APARTMENT_DIMENSIONS, getRoomById, toWorldX, toWorldZ } from '../catalog/floorPlan'
import { DEFAULT_FURNITURE_CHOICE, getFurnitureById } from '../catalog/furniture'
import {
  DEFAULT_SURFACE_MATERIAL,
  DEFAULT_SURFACE_REPEAT,
  getMaterialById,
  getMaterialOrFallback,
  getSurfaceMaterialGroup,
  SURFACE_IDS,
} from '../catalog/materials'
import type {
  BuiltInDecorId,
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
  Selection,
  SurfaceId,
  ToastNotice,
  TransformGizmoMode,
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
  furnitureChoice: Record<string, string>
  furnitureTransforms: Record<string, FurnitureTransform>
  wallMode: WallDisplayMode
  lightingPreset: LightingPresetId
  customLighting: CustomLightingState
  decorFinish: DecorFinishState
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
  decorUpload: Record<'tvWall' | 'artwork', string | null>
  furnitureUpload: Record<string, string | null>
  furnitureTextureReport: Record<string, FurnitureTextureReport | null>
  uploads: Record<string, UploadedImage>
  uploadOrder: string[]
  cameraPreset: CameraPresetId
  cameraTrigger: number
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
  selectSurface: (surface: SurfaceId, roomId?: string) => void
  selectFurniture: (anchorId: string) => void
  selectDecor: (id: BuiltInDecorId, roomId?: string) => void
  selectRoom: (roomId: string) => void
  setDecorFinish: (partial: Partial<DecorFinishState>) => void
  applyUploadToDecor: (target: 'tvWall' | 'artwork', uploadId: string) => void
  clearDecorUpload: (target: 'tvWall' | 'artwork') => void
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
  return base
}

function sanitizePersisted(raw: Partial<PersistedSlice> | undefined): PersistedSlice {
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

  const customLighting = sanitizeCustomLighting(raw?.customLighting)
  const decorFinish = sanitizeDecorFinish(raw?.decorFinish)

  return {
    surfaceMaterial,
    surfaceRepeat,
    furnitureChoice,
    furnitureTransforms,
    wallMode,
    lightingPreset,
    customLighting,
    decorFinish,
  }
}

function schemeToPersistedPatch(scheme: ShareableScheme): Partial<PersistedSlice> {
  return {
    surfaceMaterial: scheme.sm as Record<SurfaceId, string> | undefined,
    surfaceRepeat: scheme.sr as Record<SurfaceId, [number, number]> | undefined,
    furnitureChoice: scheme.fc,
    furnitureTransforms: scheme.ft,
    wallMode: scheme.wm,
    lightingPreset: scheme.lp,
    customLighting: scheme.cl ? sanitizeCustomLighting(scheme.cl) : undefined,
    decorFinish: scheme.df ? sanitizeDecorFinish(scheme.df) : undefined,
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
      surfaceUpload: createInitialSurfaceUploads(),
      surfaceUploadRepeat: createInitialUploadRepeats(),
      previousSurfaceMaterial: {},
      decorFinish: { ...DEFAULT_DECOR_FINISH },
      decorUpload: { tvWall: null, artwork: null },
      furnitureChoice: createInitialFurnitureChoices(),
      furnitureTransforms: {},
      furnitureUpload: createInitialAnchorNullMap<string>(),
      furnitureTextureReport: createInitialAnchorNullMap<FurnitureTextureReport>(),
      uploads: {},
      uploadOrder: [],
      cameraPreset: 'living',
      cameraTrigger: 0,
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
                  ? selection.id === 'chandelier'
                    ? 'lighting'
                    : 'materials'
                  : state.activeTab,
          transformMode: selection?.kind === 'furniture' ? state.transformMode : 'off',
          gizmoDragging: false,
          draggingFurnitureId: null,
        })),

      selectSurface: (surface, roomId) =>
        set({
          selected: { kind: 'surface', id: surface, roomId },
          activeTab: 'materials',
          transformMode: 'off',
          gizmoDragging: false,
          draggingFurnitureId: null,
        }),

      selectFurniture: (anchorId) =>
        set({
          selected: { kind: 'furniture', anchorId },
          activeTab: 'furniture',
          gizmoDragging: false,
        }),

      selectDecor: (id, roomId) =>
        set({
          selected: { kind: 'decor', id, roomId },
          activeTab: id === 'chandelier' ? 'lighting' : 'materials',
          transformMode: 'off',
          gizmoDragging: false,
          draggingFurnitureId: null,
        }),

      selectRoom: (roomId) => {
        const room = getRoomById(roomId)
        set({
          selected: room
            ? { kind: 'surface', id: room.surface, roomId: room.id }
            : { kind: 'room', roomId },
          activeTab: 'materials',
          transformMode: 'off',
          gizmoDragging: false,
          draggingFurnitureId: null,
        })
      },

      setDecorFinish: (partial) =>
        set((state) => ({
          decorFinish: sanitizeDecorFinish({
            ...state.decorFinish,
            ...partial,
          }),
        })),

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
        set((state) => ({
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
          previousSurfaceMaterial: {
            ...state.previousSurfaceMaterial,
            [surface]: asset.id,
          },
        }))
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
        set((state) => ({
          furnitureChoice: {
            ...state.furnitureChoice,
            [anchorId]: item.id,
          },
          furnitureTextureReport: {
            ...state.furnitureTextureReport,
            [anchorId]: null,
          },
        }))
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
        set((state) => ({
          customLighting: sanitizeCustomLighting({
            ...state.customLighting,
            ...partial,
          }),
        })),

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

        const scheme: ShareableScheme = {
          v: 2,
          ...(Object.keys(sm).length > 0 ? { sm } : {}),
          ...(Object.keys(sr).length > 0 ? { sr } : {}),
          ...(Object.keys(fc).length > 0 ? { fc } : {}),
          ...(Object.keys(s.furnitureTransforms).length > 0 ? { ft: s.furnitureTransforms } : {}),
          ...(s.wallMode !== 'full' ? { wm: s.wallMode } : {}),
          ...(s.lightingPreset !== 'daylight' ? { lp: s.lightingPreset } : {}),
          ...(Object.keys(cl).length > 0 ? { cl } : {}),
          ...(Object.keys(df).length > 0 ? { df } : {}),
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
          surfaceUpload: createInitialSurfaceUploads(),
          surfaceUploadRepeat: createInitialUploadRepeats(),
          previousSurfaceMaterial: {},
          decorFinish: { ...DEFAULT_DECOR_FINISH },
          decorUpload: { tvWall: null, artwork: null },
          furnitureChoice: createInitialFurnitureChoices(),
          furnitureTransforms: {},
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
      name: 'home-decor-3d:v5-photoreal',
      storage: createJSONStorage(() => localStorage),
      partialize: (state): PersistedSlice => ({
        surfaceMaterial: state.surfaceMaterial,
        surfaceRepeat: state.surfaceRepeat,
        furnitureChoice: state.furnitureChoice,
        furnitureTransforms: state.furnitureTransforms,
        wallMode: state.wallMode,
        lightingPreset: state.lightingPreset,
        customLighting: state.customLighting,
        decorFinish: state.decorFinish,
      }),
      merge: (persistedState, currentState) => {
        const persisted = sanitizePersisted(persistedState as Partial<PersistedSlice> | undefined)
        if (initialSharedScheme) {
          const shared = sanitizePersisted(schemeToPersistedPatch(initialSharedScheme))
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
