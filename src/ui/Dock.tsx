import { type ChangeEvent, useEffect, useMemo, useRef, useState } from 'react'
import { ANCHORS, getAnchorById } from '../catalog/anchors'
import { BUILTIN_DECOR_IDS, BUILTIN_DECOR_SPECS } from '../catalog/decorElements'
import { APARTMENT_DIMENSIONS, getRoomById, ROOM_SPECS } from '../catalog/floorPlan'
import {
  CATEGORY_LABELS,
  FURNITURE_FINISH_OPTIONS,
  getFurnitureByCategory,
  getFurnitureOrFallback,
  getTvSizeSpec,
  TV_SIZE_OPTIONS,
} from '../catalog/furniture'
import {
  getMaterialOrFallback,
  getMaterialsBySurface,
  SURFACE_LABELS,
} from '../catalog/materials'
import { getMaterialSwatchPreview } from '../scene/proceduralTextures'
import { resolvePublicUrl } from '../scene/useOptionalGltf'
import { getDefaultFurnitureTransform, useDecorStore } from '../store/useDecorStore'
import type {
  BuiltInDecorId,
  CameraLensId,
  CeilingLightStyle,
  DockTab,
  LightingPresetId,
  SurfaceId,
} from '../types/decor'
import { formatKelvinLabel, kelvinToHex } from '../utils/colorTemp'
import { formatFileSize } from '../utils/imageUpload'
import {
  BookmarkIcon,
  CheckIcon,
  CloseIcon,
  CubeIcon,
  EditIcon,
  ImageFrameIcon,
  LampIcon,
  MoveIcon,
  RotateIcon,
  SofaIcon,
  SwatchIcon,
  TrashIcon,
  VrEyeIcon,
} from './Icons'
import { SchemesPanel } from './SchemesPanel'
import { DecorEditorControls } from './SpecCard'
import { Uploader } from './Uploader'

const MAX_GLB_BYTES = 60 * 1024 * 1024
const MAX_X = Math.round((APARTMENT_DIMENSIONS.width / 2 - 0.2) * 100) / 100
const MAX_Z = Math.round((APARTMENT_DIMENSIONS.depth / 2 - 0.2) * 100) / 100

type QuickMaterialTarget =
  | { kind: 'surface'; id: SurfaceId; label: string }
  | { kind: 'decor'; id: BuiltInDecorId; label: string }

const PRIMARY_MATERIAL_TARGETS: QuickMaterialTarget[] = [
  { kind: 'surface', id: 'floor', label: '客餐厅地面' },
  { kind: 'surface', id: 'bedroomFloor', label: '卧室地面' },
  { kind: 'surface', id: 'wall', label: '全屋墙面' },
  { kind: 'decor', id: 'doors', label: '室内房门' },
  { kind: 'decor', id: 'tvWall', label: '电视背景墙' },
  { kind: 'surface', id: 'wetFloor', label: '厨卫阳台' },
]

const SECONDARY_DECOR_IDS: BuiltInDecorId[] = BUILTIN_DECOR_IDS.filter(
  (id) => id !== 'doors' && id !== 'tvWall' && !id.startsWith('chandelier')
)

const LIGHTING_PRESET_CARDS: Array<{
  id: LightingPresetId
  title: string
  desc: string
  swatch: string
}> = [
  { id: 'daylight', title: '晴日午后', desc: '自然柔光 · 3400K', swatch: '#f5e6cc' },
  { id: 'warm', title: '温馨黄昏', desc: '落日暖调 · 2850K', swatch: '#f0b97e' },
  { id: 'night', title: '夜色微醺', desc: '夜景灯带 · 2750K', swatch: '#283145' },
  { id: 'studio', title: '明亮影棚', desc: '高显色白 · 4800K', swatch: '#eef2f7' },
]

const CEILING_STYLE_CARDS: Array<{
  id: CeilingLightStyle
  title: string
  desc: string
}> = [
  { id: 'linear-brass', title: '线性黄铜吊灯', desc: '极简长条悬吊' },
  { id: 'ring-halo', title: '悬浮双环主灯', desc: '错层艺术光环' },
  { id: 'molecular-globe', title: '中古分子球灯', desc: '黄铜配磨砂球' },
  { id: 'track-minimal', title: '极简磁吸无主灯', desc: '嵌入式磁吸轨道' },
]

const LENS_OPTIONS: Array<{ id: CameraLensId; label: string }> = [
  { id: 'wide', label: '21mm广角' },
  { id: 'standard', label: '28mm标准' },
  { id: 'eye', label: '35mm人眼' },
]

function normalizeDegrees(radians: number): number {
  const deg = Math.round(((radians * 180) / Math.PI) % 360)
  return deg < 0 ? deg + 360 : deg
}

function MaterialsTabPanel({
  surface,
  onChangeSurface,
  forceOpenUpload,
}: {
  surface: SurfaceId
  onChangeSurface: (s: SurfaceId) => void
  forceOpenUpload: boolean
}) {
  const selected = useDecorStore((s) => s.selected)
  const activeMaterialId = useDecorStore((s) => s.surfaceMaterial[surface])
  const roomFloorOverrides = useDecorStore((s) => s.roomFloorOverrides)
  const roomOverrides = useDecorStore((s) => s.roomOverrides)
  const surfaceUploadMap = useDecorStore((s) => s.surfaceUpload)
  const hiddenDecor = useDecorStore((s) => s.hiddenDecor)
  const uploadId = surfaceUploadMap[surface]
  const upload = useDecorStore((s) => (uploadId ? s.uploads[uploadId] : undefined))
  const repeat = useDecorStore((s) =>
    s.surfaceUpload[surface] ? s.surfaceUploadRepeat[surface] : s.surfaceRepeat[surface]
  )
  const roomCustomGlb = useDecorStore((s) => s.roomCustomGlb)
  const roomGlbReport = useDecorStore((s) => s.roomGlbReport)

  const setSurfaceMaterial = useDecorStore((s) => s.setSurfaceMaterial)
  const setRoomFloorMaterial = useDecorStore((s) => s.setRoomFloorMaterial)
  const clearRoomFloorMaterial = useDecorStore((s) => s.clearRoomFloorMaterial)
  const setSurfaceRepeat = useDecorStore((s) => s.setSurfaceRepeat)
  const clearSurfaceUpload = useDecorStore((s) => s.clearSurfaceUpload)
  const selectSurface = useDecorStore((s) => s.selectSurface)
  const selectDecor = useDecorStore((s) => s.selectDecor)
  const selectRoom = useDecorStore((s) => s.selectRoom)
  const deleteDecor = useDecorStore((s) => s.deleteDecor)
  const restoreDecor = useDecorStore((s) => s.restoreDecor)
  const restoreAllDeleted = useDecorStore((s) => s.restoreAllDeleted)
  const enterVrAt = useDecorStore((s) => s.enterVrAt)
  const updateRoomOverride = useDecorStore((s) => s.updateRoomOverride)
  const resetRoomOverride = useDecorStore((s) => s.resetRoomOverride)
  const setRoomCustomGlb = useDecorStore((s) => s.setRoomCustomGlb)
  const showToast = useDecorStore((s) => s.showToast)

  const [singleRoomScope, setSingleRoomScope] = useState(false)
  const [editingRoom, setEditingRoom] = useState(false)
  const [draftName, setDraftName] = useState('')
  const [draftNote, setDraftNote] = useState('')
  const roomGlbInputRef = useRef<HTMLInputElement>(null)

  const activeDecorId: BuiltInDecorId | null =
    selected?.kind === 'decor' && !selected.id.startsWith('chandelier') ? selected.id : null
  const activeRoom =
    selected?.kind === 'surface' && selected.roomId
      ? getRoomById(selected.roomId)
      : selected?.kind === 'room'
        ? getRoomById(selected.roomId)
        : undefined

  // 切换选中房间时重置编辑表单；若该房间之前有独立地板覆盖，自动勾选“仅改本房”
  useEffect(() => {
    setEditingRoom(false)
    if (activeRoom) {
      setSingleRoomScope(Boolean(roomFloorOverrides[activeRoom.id]))
    } else {
      setSingleRoomScope(false)
    }
  }, [activeRoom?.id])

  const materials = useMemo(() => getMaterialsBySurface(surface), [surface])
  const activeRoomMatId =
    activeRoom && singleRoomScope ? roomFloorOverrides[activeRoom.id] ?? activeMaterialId : activeMaterialId
  const activeAsset = getMaterialOrFallback(activeRoomMatId, surface)
  const deletedDecorIds = BUILTIN_DECOR_IDS.filter((id) => Boolean(hiddenDecor[id]))

  const handleSelectSwatch = (matId: string) => {
    if (activeRoom && singleRoomScope && surface !== 'wall' && surface !== 'ceiling') {
      setRoomFloorMaterial(activeRoom.id, matId)
    } else {
      setSurfaceMaterial(surface, matId)
    }
  }

  const handleRoomGlbChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!/\.glb$/i.test(file.name)) {
      showToast('请选择 .glb 格式的整屋模型', 'error')
      return
    }
    if (file.size > MAX_GLB_BYTES) {
      showToast('模型文件超过 60MB', 'error')
      return
    }
    setRoomCustomGlb({ url: URL.createObjectURL(file), name: file.name, sizeBytes: file.size })
    showToast(`已载入自定义整屋模型「${file.name}」`, 'success')
  }

  return (
    <div className="dock__section">
      {/* 1. 6 大高频硬装与房门入口 — 一眼直达，点击即换且镜头智能跟随 */}
      <div className="quick-cat-grid" role="group" aria-label="选择要更换材质的部位">
        {PRIMARY_MATERIAL_TARGETS.map((item) => {
          const isActive =
            item.kind === 'decor'
              ? activeDecorId === item.id
              : !activeDecorId && surface === item.id
          return (
            <button
              key={`${item.kind}-${item.id}`}
              type="button"
              className={`quick-cat-btn ${isActive ? 'is-active' : ''}`}
              aria-pressed={isActive}
              onClick={() => {
                if (item.kind === 'decor') {
                  selectDecor(item.id, undefined, true)
                } else {
                  onChangeSurface(item.id)
                  selectSurface(item.id, undefined, true)
                }
              }}
            >
              {item.label}
            </button>
          )
        })}
      </div>

      {/* 2A. 选中了房门 / 电视墙 / 任意软硬装时，直接在首屏展示精简头部 + 材质卡片 */}
      {activeDecorId ? (
        <div className="compact-focus-card">
          <div className="compact-focus-card__head">
            <div>
              <div className="compact-focus-card__title">
                {BUILTIN_DECOR_SPECS[activeDecorId].name}
              </div>
              <div className="compact-focus-card__sub">
                {BUILTIN_DECOR_SPECS[activeDecorId].dimensionsText}
              </div>
            </div>
            <div className="inline-actions">
              {hiddenDecor[activeDecorId] ? (
                <button
                  type="button"
                  className="btn btn--primary spec-vr-btn"
                  onClick={() => restoreDecor(activeDecorId)}
                >
                  恢复
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn--danger-subtle spec-vr-btn"
                  onClick={() => deleteDecor(activeDecorId)}
                >
                  <TrashIcon />
                  <span>删除</span>
                </button>
              )}
            </div>
          </div>
          {!hiddenDecor[activeDecorId] && <DecorEditorControls decorId={activeDecorId} />}
        </div>
      ) : (
        <>
          {/* 2B. 若在 3D 中点击了某个具体房间，显示紧凑单行房间信息 + 清晰作用范围切换（零重复列表、零冲突！） */}
          {activeRoom && surface !== 'wall' && surface !== 'ceiling' && (
            <div className="room-scope-bar">
              <div className="room-scope-bar__top">
                <div>
                  <span className="room-scope-bar__name">
                    {roomOverrides[activeRoom.id]?.customName || activeRoom.name}
                  </span>
                  <span className="room-scope-bar__meta">
                    {activeRoom.areaSqm.toFixed(1)}㎡ · {activeRoom.widthM.toFixed(2)}×
                    {activeRoom.depthM.toFixed(2)}m
                  </span>
                </div>
                <div className="inline-actions">
                  <button
                    type="button"
                    className="btn btn--subtle spec-vr-btn"
                    onClick={() => {
                      setDraftName(roomOverrides[activeRoom.id]?.customName ?? activeRoom.name)
                      setDraftNote(roomOverrides[activeRoom.id]?.note ?? '')
                      setEditingRoom((v) => !v)
                    }}
                  >
                    <EditIcon />
                  </button>
                  <button
                    type="button"
                    className="btn btn--subtle spec-vr-btn"
                    onClick={() => enterVrAt(activeRoom.vrBpX, activeRoom.vrBpZ, activeRoom.vrYaw)}
                    title={`VR 进屋查看${activeRoom.name}`}
                  >
                    <VrEyeIcon />
                    <span>进屋</span>
                  </button>
                </div>
              </div>

              {editingRoom && (
                <div className="room-edit-box">
                  <input
                    type="text"
                    className="scheme-input"
                    value={draftName}
                    maxLength={24}
                    placeholder="自定义房间名称"
                    onChange={(e) => setDraftName(e.target.value)}
                  />
                  <input
                    type="text"
                    className="scheme-input scheme-input--sub"
                    value={draftNote}
                    maxLength={120}
                    placeholder="备注（如：铺木纹砖）"
                    onChange={(e) => setDraftNote(e.target.value)}
                  />
                  <div className="room-edit-actions">
                    <button
                      type="button"
                      className="btn btn--primary"
                      onClick={() => {
                        const clean = draftName.trim()
                        updateRoomOverride(activeRoom.id, {
                          customName: clean && clean !== activeRoom.name ? clean : '',
                          note: draftNote.trim(),
                        })
                        setEditingRoom(false)
                      }}
                    >
                      保存
                    </button>
                    {roomOverrides[activeRoom.id] && (
                      <button
                        type="button"
                        className="btn btn--subtle"
                        onClick={() => {
                          resetRoomOverride(activeRoom.id)
                          setEditingRoom(false)
                        }}
                      >
                        恢复原名
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn--subtle"
                      onClick={() => setEditingRoom(false)}
                    >
                      取消
                    </button>
                  </div>
                </div>
              )}

              <div className="scope-toggle" role="group" aria-label="换材应用范围">
                <button
                  type="button"
                  className={`scope-toggle__btn ${!singleRoomScope ? 'is-active' : ''}`}
                  onClick={() => {
                    setSingleRoomScope(false)
                    if (roomFloorOverrides[activeRoom.id]) {
                      clearRoomFloorMaterial(activeRoom.id)
                    }
                  }}
                >
                  应用整个{SURFACE_LABELS[surface]}
                </button>
                <button
                  type="button"
                  className={`scope-toggle__btn ${singleRoomScope ? 'is-active' : ''}`}
                  onClick={() => setSingleRoomScope(true)}
                >
                  仅改「{roomOverrides[activeRoom.id]?.customName || activeRoom.name}」
                </button>
              </div>
            </div>
          )}

          {/* 当前材质标题与图卡（首屏即见，点击立变！） */}
          <div className="section-head">
            <h2 className="section-head__title">
              {activeRoom && singleRoomScope
                ? `${roomOverrides[activeRoom.id]?.customName || activeRoom.name}地板`
                : SURFACE_LABELS[surface]}
            </h2>
            <span className="section-head__meta">
              {upload && !singleRoomScope ? '自定义图片' : activeAsset.name}
            </span>
          </div>

          {upload && !singleRoomScope && (
            <div className="active-upload-banner">
              <div className="active-upload-banner__top">
                <img
                  src={upload.objectUrl}
                  alt={upload.name}
                  className="active-upload-banner__thumb"
                />
                <div className="active-upload-banner__info">
                  <div className="active-upload-banner__title">自定义贴图生效中</div>
                  <div className="active-upload-banner__meta">{upload.name}</div>
                </div>
                <button
                  type="button"
                  className="btn btn--subtle"
                  onClick={() => clearSurfaceUpload(surface)}
                >
                  移除
                </button>
              </div>
            </div>
          )}

          <div className="swatch-grid">
            {materials.map((item) => {
              const isSelected = (!upload || singleRoomScope) && activeAsset.id === item.id
              const preview = item.mapUrl
                ? resolvePublicUrl(item.mapUrl)
                : getMaterialSwatchPreview(item)
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`swatch-card ${isSelected ? 'is-selected' : ''}`}
                  aria-pressed={isSelected}
                  onClick={() => handleSelectSwatch(item.id)}
                >
                  <div className="swatch-card__thumb-wrap">
                    <img
                      src={preview}
                      alt={item.name}
                      className="swatch-card__thumb"
                      style={
                        item.mapUrl && item.tintColor && item.tintColor !== '#ffffff'
                          ? { backgroundColor: item.tintColor, mixBlendMode: 'multiply' }
                          : undefined
                      }
                    />
                    {isSelected && (
                      <span className="swatch-card__check">
                        <CheckIcon />
                      </span>
                    )}
                  </div>
                  <span className="swatch-card__name">{item.name}</span>
                  <span className="swatch-card__desc">{item.subtitle}</span>
                </button>
              )
            })}
          </div>
        </>
      )}

      {/* 已删除元素恢复条（仅在有删除项时出现） */}
      {deletedDecorIds.length > 0 && (
        <div className="deleted-tray" role="region" aria-label="已删除软硬装">
          <div className="deleted-tray__head">
            <span>已删除元素（点按恢复）</span>
            <button type="button" className="btn btn--subtle" onClick={() => restoreAllDeleted()}>
              全部恢复
            </button>
          </div>
          <div className="dock__selector-row">
            {deletedDecorIds.map((id) => (
              <button
                key={id}
                type="button"
                className="selector-chip selector-chip--restore"
                onClick={() => restoreDecor(id)}
              >
                <span>+ {BUILTIN_DECOR_SPECS[id].shortName}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 3. 收纳更多次高频软硬装与天花，不再刷屏 */}
      <details className="pro-disclosure">
        <summary className="pro-disclosure__summary">
          <span>更多软硬装（衣柜 / 窗帘 / 地毯 / 厨卫 / 天花）</span>
          <span className="pro-disclosure__meta">点击展开</span>
        </summary>
        <div className="pro-disclosure__body">
          <div className="dock__selector-row">
            <button
              type="button"
              className={`selector-chip ${!activeDecorId && surface === 'ceiling' ? 'is-active' : ''}`}
              onClick={() => {
                onChangeSurface('ceiling')
                selectSurface('ceiling', undefined, true)
              }}
            >
              全屋天花
            </button>
            {SECONDARY_DECOR_IDS.map((id) => {
              const spec = BUILTIN_DECOR_SPECS[id]
              const active = activeDecorId === id
              const isDel = Boolean(hiddenDecor[id])
              return (
                <button
                  key={id}
                  type="button"
                  className={`selector-chip ${active ? 'is-active' : ''} ${isDel ? 'is-deleted' : ''}`}
                  onClick={() => selectDecor(id, undefined, true)}
                >
                  <span>{spec.shortName}</span>
                  {isDel && <span className="selector-chip__badge selector-chip__badge--muted">已删</span>}
                </button>
              )
            })}
          </div>
        </div>
      </details>

      {/* 4. 收纳单间选择、花纹密度与上传图片 */}
      <details className="pro-disclosure" open={forceOpenUpload || undefined}>
        <summary className="pro-disclosure__summary">
          <span>单间选择 / 花纹密度 / 上传自定义图片</span>
          <span className="pro-disclosure__meta">进阶</span>
        </summary>
        <div className="pro-disclosure__body">
          <div className="room-chip-grid">
            {ROOM_SPECS.map((room) => {
              const isAct = activeRoom?.id === room.id
              return (
                <button
                  key={room.id}
                  type="button"
                  className={`room-chip ${isAct ? 'is-active' : ''}`}
                  onClick={() => {
                    onChangeSurface(room.surface)
                    selectRoom(room.id, true)
                  }}
                >
                  <span className="room-chip__name">
                    {roomOverrides[room.id]?.customName || room.name}
                  </span>
                  <span className="room-chip__area">{room.areaSqm.toFixed(1)}㎡</span>
                </button>
              )
            })}
          </div>

          {!activeDecorId && (
            <div className="repeat-panel">
              <div className="repeat-panel__head">
                <span>花纹缩放密度</span>
                <button
                  type="button"
                  className="btn btn--subtle"
                  onClick={() =>
                    setSurfaceRepeat(surface, upload ? [1.5, 1.5] : activeAsset.repeat)
                  }
                >
                  恢复默认
                </button>
              </div>
              <div className="repeat-grid">
                <label className="repeat-field">
                  <span className="repeat-field__label">
                    <span>横向</span>
                    <span>{repeat[0]}</span>
                  </span>
                  <input
                    type="range"
                    min={0.5}
                    max={12}
                    step={0.5}
                    value={repeat[0]}
                    className="repeat-field__range"
                    onChange={(e) => setSurfaceRepeat(surface, [Number(e.target.value), repeat[1]])}
                  />
                </label>
                <label className="repeat-field">
                  <span className="repeat-field__label">
                    <span>纵向</span>
                    <span>{repeat[1]}</span>
                  </span>
                  <input
                    type="range"
                    min={0.5}
                    max={12}
                    step={0.5}
                    value={repeat[1]}
                    className="repeat-field__range"
                    onChange={(e) => setSurfaceRepeat(surface, [repeat[0], Number(e.target.value)])}
                  />
                </label>
              </div>
            </div>
          )}

          <Uploader />

          <div className="glb-card">
            <div className="glb-card__top">
              <span className="inline-icon-label glb-card__title">
                <CubeIcon />
                <span>导入自定义整屋 .glb</span>
              </span>
              <div className="inline-actions">
                <input
                  ref={roomGlbInputRef}
                  type="file"
                  accept=".glb"
                  className="sr-only"
                  onChange={handleRoomGlbChange}
                />
                <button
                  type="button"
                  className="btn btn--subtle"
                  onClick={() => roomGlbInputRef.current?.click()}
                >
                  选择 .glb
                </button>
                {roomCustomGlb && (
                  <button
                    type="button"
                    className="btn btn--subtle"
                    onClick={() => setRoomCustomGlb(null)}
                  >
                    恢复
                  </button>
                )}
              </div>
            </div>
            {roomCustomGlb && roomGlbReport && (
              <div className="glb-card__meta">
                {roomCustomGlb.name}（{formatFileSize(roomCustomGlb.sizeBytes)}）
              </div>
            )}
          </div>
        </div>
      </details>
    </div>
  )
}

function FurnitureTabPanel({
  anchorId,
  onChangeAnchor,
}: {
  anchorId: string
  onChangeAnchor: (id: string) => void
}) {
  const anchor = getAnchorById(anchorId) ?? ANCHORS[0]
  const choiceId = useDecorStore((s) => s.furnitureChoice[anchor.id])
  const allTransforms = useDecorStore((s) => s.furnitureTransforms)
  const customTransform = allTransforms[anchor.id]
  const furnitureFinishId = useDecorStore((s) => s.furnitureFinishOverrides[anchor.id] ?? 'default')
  const furnitureUploadMap = useDecorStore((s) => s.furnitureUpload)
  const uploadId = furnitureUploadMap[anchor.id]
  const upload = useDecorStore((s) => (uploadId ? s.uploads[uploadId] : undefined))
  const report = useDecorStore((s) => s.furnitureTextureReport[anchor.id])
  const customGlb = useDecorStore((s) => s.furnitureCustomGlb[anchor.id])
  const transformMode = useDecorStore((s) => s.transformMode)
  const snapToGrid = useDecorStore((s) => s.snapToGrid)
  const tvSizeInches = useDecorStore((s) => s.tvSizeInches)

  const selectFurniture = useDecorStore((s) => s.selectFurniture)
  const setFurnitureChoice = useDecorStore((s) => s.setFurnitureChoice)
  const setFurnitureFinish = useDecorStore((s) => s.setFurnitureFinish)
  const setTvSizeInches = useDecorStore((s) => s.setTvSizeInches)
  const setFurnitureTransform = useDecorStore((s) => s.setFurnitureTransform)
  const resetFurnitureTransform = useDecorStore((s) => s.resetFurnitureTransform)
  const deleteFurniture = useDecorStore((s) => s.deleteFurniture)
  const restoreFurniture = useDecorStore((s) => s.restoreFurniture)
  const restoreAllDeleted = useDecorStore((s) => s.restoreAllDeleted)
  const setTransformMode = useDecorStore((s) => s.setTransformMode)
  const toggleSnapToGrid = useDecorStore((s) => s.toggleSnapToGrid)
  const clearFurnitureUpload = useDecorStore((s) => s.clearFurnitureUpload)
  const setFurnitureCustomGlb = useDecorStore((s) => s.setFurnitureCustomGlb)
  const showToast = useDecorStore((s) => s.showToast)

  const glbInputRef = useRef<HTMLInputElement>(null)
  const deletedAnchors = ANCHORS.filter((a) => Boolean(allTransforms[a.id]?.hidden))

  const items = getFurnitureByCategory(anchor.category)
  const current = getFurnitureOrFallback(anchor.id, choiceId)
  const transform = customTransform ?? getDefaultFurnitureTransform(anchor.id)
  const deg = normalizeDegrees(transform.rotationY)
  const isBillboard = Boolean(upload && report?.mode === 'billboard')
  const tvSpec = current.supportsTvSize ? getTvSizeSpec(tvSizeInches) : null

  const liveDims = current.baseDimensionsCm
    ? `${Math.round(current.baseDimensionsCm[0] * transform.scale)} × ${Math.round(
        current.baseDimensionsCm[1] * transform.scale
      )} × ${Math.round(current.baseDimensionsCm[2] * transform.scale)} cm`
    : current.dimensions

  const handleGlbFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!/\.glb$/i.test(file.name)) {
      showToast('仅支持 .glb 模型文件', 'error')
      return
    }
    if (file.size > MAX_GLB_BYTES) {
      showToast('模型文件超过 60MB', 'error')
      return
    }
    setFurnitureCustomGlb(anchor.id, {
      url: URL.createObjectURL(file),
      name: file.name,
      sizeBytes: file.size,
    })
    showToast(`已载入「${file.name}」到${anchor.label}`, 'success')
  }

  return (
    <div className="dock__section">
      {/* 1. 选家具位置（点哪件，镜头自动对准哪件！） */}
      <div className="dock__selector-row" role="group" aria-label="选择家具位置">
        {ANCHORS.map((item) => {
          const active = anchor.id === item.id
          const isDel = Boolean(allTransforms[item.id]?.hidden)
          const shortLabel = item.id === 'cabinet' ? '电视柜/架' : item.id === 'dining' ? '餐桌' : item.label
          return (
            <button
              key={item.id}
              type="button"
              className={`selector-chip ${active ? 'is-active' : ''} ${isDel ? 'is-deleted' : ''}`}
              aria-pressed={active}
              onClick={() => {
                onChangeAnchor(item.id)
                if (isDel) {
                  restoreFurniture(item.id)
                } else {
                  selectFurniture(item.id, true)
                }
              }}
            >
              <span>{shortLabel}</span>
              {isDel && <span className="selector-chip__badge selector-chip__badge--muted">已删</span>}
            </button>
          )
        })}
      </div>

      {/* 2. 选中电视架/电视柜时，直接在最醒目位置展示 55~98 寸尺寸栏！ */}
      {tvSpec && (
        <div className="tv-size-card" role="region" aria-label="电视屏幕尺寸切换">
          <div className="tv-size-card__head">
            <span>电视屏幕尺寸</span>
            <span className="tv-size-card__meta">
              {tvSpec.label} · {tvSpec.widthCm}×{tvSpec.heightCm}cm（视距 {tvSpec.idealDistance}）
            </span>
          </div>
          <div className="tv-size-row" role="group" aria-label="快捷切换电视尺寸">
            {TV_SIZE_OPTIONS.map((opt) => {
              const active = tvSizeInches === opt.inches
              return (
                <button
                  key={opt.inches}
                  type="button"
                  className={`tv-size-btn ${active ? 'is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => setTvSizeInches(opt.inches)}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* 3. 款式卡片首屏直达（不再被大参数卡顶出屏幕！） */}
      <div className="section-head">
        <h2 className="section-head__title">
          {anchor.id === 'cabinet' ? '电视柜 / 可移动电视架' : `${anchor.label}（${CATEGORY_LABELS[anchor.category]}）`}
        </h2>
        <div className="inline-actions">
          <span className="section-head__meta">{liveDims}</span>
          {transform.hidden ? (
            <button
              type="button"
              className="btn btn--primary spec-vr-btn"
              onClick={() => restoreFurniture(anchor.id)}
            >
              恢复
            </button>
          ) : (
            <button
              type="button"
              className="btn btn--danger-subtle spec-vr-btn"
              onClick={() => deleteFurniture(anchor.id)}
            >
              <TrashIcon />
              <span>删除</span>
            </button>
          )}
        </div>
      </div>

      <div className="furniture-list">
        {items.map((item) => {
          const isSelected = !customGlb && current.id === item.id
          return (
            <button
              key={item.id}
              type="button"
              className={`furniture-card ${isSelected ? 'is-selected' : ''}`}
              aria-pressed={isSelected}
              onClick={() => {
                if (customGlb) setFurnitureCustomGlb(anchor.id, null)
                setFurnitureChoice(anchor.id, item.id)
                selectFurniture(anchor.id, true)
              }}
            >
              <span className="furniture-card__duo" aria-hidden="true">
                <span className="furniture-card__duo-a" style={{ backgroundColor: item.swatchColor }} />
                <span className="furniture-card__duo-b" style={{ backgroundColor: item.secondaryColor }} />
              </span>
              <span className="furniture-card__content">
                <span className="furniture-card__top">
                  <span className="furniture-card__name">{item.name}</span>
                  <span className="furniture-card__dims">{item.dimensions}</span>
                </span>
                <span className="furniture-card__sub">{item.subtitle}</span>
              </span>
            </button>
          )
        })}
      </div>

      {/* 4. 紧凑单件换色 + 缩放条 */}
      <div className="compact-focus-card">
        <div className="decor-swatch-block">
          <div className="decor-swatch-block__head">
            <span>单件配色 / 材质</span>
            <span className="decor-swatch-block__val">
              {FURNITURE_FINISH_OPTIONS.find((f) => f.id === furnitureFinishId)?.name ?? '模型原色'}
            </span>
          </div>
          <div className="decor-swatch-grid">
            {FURNITURE_FINISH_OPTIONS.map((opt) => {
              const isSel = furnitureFinishId === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={`decor-chip ${isSel ? 'is-selected' : ''}`}
                  aria-pressed={isSel}
                  onClick={() => setFurnitureFinish(anchor.id, opt.id)}
                >
                  <span className="decor-chip__dot" style={{ backgroundColor: opt.swatch }} />
                  <span className="decor-chip__name">{opt.name}</span>
                </button>
              )
            })}
          </div>
        </div>

        <label className="repeat-field">
          <span className="repeat-field__label">
            <span>尺寸比例微调（实时 {liveDims}）</span>
            <span>{Math.round(transform.scale * 100)}%</span>
          </span>
          <input
            type="range"
            min={0.65}
            max={1.35}
            step={0.02}
            value={transform.scale}
            disabled={transform.hidden}
            className="repeat-field__range"
            onChange={(e) => setFurnitureTransform(anchor.id, { scale: Number(e.target.value) })}
          />
        </label>
      </div>

      {upload && (
        <div className={`active-upload-banner ${isBillboard ? 'active-upload-banner--billboard' : ''}`}>
          <div className="active-upload-banner__top">
            <img src={upload.objectUrl} alt={upload.name} className="active-upload-banner__thumb" />
            <div className="active-upload-banner__info">
              <div className="active-upload-banner__title">
                {isBillboard ? (
                  <span className="inline-icon-label">
                    <ImageFrameIcon /> 参考图片板
                  </span>
                ) : (
                  `已贴图：${report?.matchedMaterials.join('、') || '已应用'}`
                )}
              </div>
              <div className="active-upload-banner__meta">{upload.name}</div>
            </div>
            <button
              type="button"
              className="btn btn--subtle"
              onClick={() => clearFurnitureUpload(anchor.id)}
            >
              移除
            </button>
          </div>
        </div>
      )}

      {deletedAnchors.length > 0 && (
        <div className="deleted-tray" role="region" aria-label="已删除家具">
          <div className="deleted-tray__head">
            <span>已删除家具（点按恢复）</span>
            <button type="button" className="btn btn--subtle" onClick={() => restoreAllDeleted()}>
              全部恢复
            </button>
          </div>
          <div className="dock__selector-row">
            {deletedAnchors.map((item) => (
              <button
                key={item.id}
                type="button"
                className="selector-chip selector-chip--restore"
                onClick={() => {
                  onChangeAnchor(item.id)
                  restoreFurniture(item.id)
                }}
              >
                <span>+ {item.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 5. 进阶坐标微调与自定义 GLB 折叠区 */}
      <details className="pro-disclosure">
        <summary className="pro-disclosure__summary">
          <span>精确坐标 / 旋转角度 / 导入 .glb</span>
          <span className="pro-disclosure__meta">{deg}°</span>
        </summary>
        <div className="pro-disclosure__body">
          <div className="gizmo-bar">
            <button
              type="button"
              className={`gizmo-btn ${transformMode === 'translate' ? 'is-active' : ''}`}
              disabled={transform.hidden}
              onClick={() => setTransformMode(transformMode === 'translate' ? 'off' : 'translate')}
            >
              <MoveIcon />
              <span>三轴移动</span>
            </button>
            <button
              type="button"
              className={`gizmo-btn ${transformMode === 'rotate' ? 'is-active' : ''}`}
              disabled={transform.hidden}
              onClick={() => setTransformMode(transformMode === 'rotate' ? 'off' : 'rotate')}
            >
              <RotateIcon />
              <span>旋转环</span>
            </button>
            <button
              type="button"
              className={`gizmo-btn ${snapToGrid ? 'is-snap' : ''}`}
              onClick={toggleSnapToGrid}
            >
              <span>5cm 吸附</span>
            </button>
          </div>

          <div className="repeat-grid">
            <label className="repeat-field">
              <span className="repeat-field__label">
                <span>东西 (X)</span>
                <span>{transform.x.toFixed(2)}m</span>
              </span>
              <input
                type="range"
                min={-MAX_X}
                max={MAX_X}
                step={0.05}
                value={transform.x}
                disabled={transform.hidden}
                className="repeat-field__range"
                onChange={(e) => setFurnitureTransform(anchor.id, { x: Number(e.target.value) })}
              />
            </label>
            <label className="repeat-field">
              <span className="repeat-field__label">
                <span>南北 (Z)</span>
                <span>{transform.z.toFixed(2)}m</span>
              </span>
              <input
                type="range"
                min={-MAX_Z}
                max={MAX_Z}
                step={0.05}
                value={transform.z}
                disabled={transform.hidden}
                className="repeat-field__range"
                onChange={(e) => setFurnitureTransform(anchor.id, { z: Number(e.target.value) })}
              />
            </label>
          </div>

          <div className="inline-actions">
            <button
              type="button"
              className="btn btn--subtle"
              disabled={!customTransform}
              onClick={() => resetFurnitureTransform(anchor.id)}
            >
              复位位置与角度
            </button>
            <input
              ref={glbInputRef}
              type="file"
              accept=".glb"
              className="sr-only"
              onChange={handleGlbFileChange}
            />
            <button
              type="button"
              className="btn btn--subtle"
              onClick={() => glbInputRef.current?.click()}
            >
              导入 .glb
            </button>
            {customGlb && (
              <button
                type="button"
                className="btn btn--subtle"
                onClick={() => setFurnitureCustomGlb(anchor.id, null)}
              >
                恢复内置
              </button>
            )}
          </div>
        </div>
      </details>
    </div>
  )
}

function LightingTabPanel() {
  const lightingPreset = useDecorStore((s) => s.lightingPreset)
  const customLighting = useDecorStore((s) => s.customLighting)
  const cameraLens = useDecorStore((s) => s.cameraLens)
  const renderQuality = useDecorStore((s) => s.renderQuality)
  const showRoomLabels = useDecorStore((s) => s.showRoomLabels)

  const applyLightingPreset = useDecorStore((s) => s.applyLightingPreset)
  const setCustomLighting = useDecorStore((s) => s.setCustomLighting)
  const setCameraLens = useDecorStore((s) => s.setCameraLens)
  const triggerCameraPreset = useDecorStore((s) => s.triggerCameraPreset)
  const toggleRenderQuality = useDecorStore((s) => s.toggleRenderQuality)
  const toggleRoomLabels = useDecorStore((s) => s.toggleRoomLabels)

  const kelvinHex = kelvinToHex(customLighting.kelvin)

  return (
    <div className="dock__section">
      <div className="section-head">
        <h2 className="section-head__title">光影氛围</h2>
        <span className="section-head__meta">一键切换</span>
      </div>

      <div className="lighting-grid">
        {LIGHTING_PRESET_CARDS.map((card) => {
          const active = lightingPreset === card.id
          return (
            <button
              key={card.id}
              type="button"
              className={`lighting-card ${active ? 'is-selected' : ''}`}
              aria-pressed={active}
              onClick={() => applyLightingPreset(card.id)}
            >
              <span className="lighting-card__dot" style={{ backgroundColor: card.swatch }} />
              <span className="lighting-card__text">
                <span className="lighting-card__title">{card.title}</span>
                <span className="lighting-card__desc">{card.desc}</span>
              </span>
            </button>
          )
        })}
      </div>

      <div className="section-head">
        <h2 className="section-head__title">全屋吊灯样式</h2>
        <span className="section-head__meta">客厅 · 餐厅 · 主卧</span>
      </div>

      <div className="lighting-grid">
        {CEILING_STYLE_CARDS.map((style) => {
          const active = customLighting.ceilingStyle === style.id
          return (
            <button
              key={style.id}
              type="button"
              className={`fixture-card ${active ? 'is-selected' : ''}`}
              aria-pressed={active}
              onClick={() => setCustomLighting({ ceilingStyle: style.id })}
            >
              <span className="fixture-card__title">{style.title}</span>
              <span className="fixture-card__desc">{style.desc}</span>
            </button>
          )
        })}
      </div>

      <div className="repeat-panel">
        <div className="repeat-panel__head">
          <span>色温与亮度</span>
          <span className="kelvin-pill">
            <span className="kelvin-pill__dot" style={{ backgroundColor: kelvinHex }} />
            <span>{formatKelvinLabel(customLighting.kelvin)}</span>
          </span>
        </div>

        <label className="repeat-field">
          <span className="repeat-field__label">
            <span>色温</span>
            <span>{customLighting.kelvin}K</span>
          </span>
          <input
            type="range"
            min={2700}
            max={5500}
            step={50}
            value={customLighting.kelvin}
            className="repeat-field__range"
            onChange={(e) => setCustomLighting({ kelvin: Number(e.target.value) })}
          />
        </label>

        <label className="repeat-field">
          <span className="repeat-field__label">
            <span>室内灯光</span>
            <span>{Math.round(customLighting.interiorBrightness * 100)}%</span>
          </span>
          <input
            type="range"
            min={0}
            max={1.8}
            step={0.05}
            value={customLighting.interiorBrightness}
            className="repeat-field__range"
            onChange={(e) => setCustomLighting({ interiorBrightness: Number(e.target.value) })}
          />
        </label>

        <label className="repeat-field">
          <span className="repeat-field__label">
            <span>窗外日光（0% 即夜景）</span>
            <span>{Math.round(customLighting.sunBrightness * 100)}%</span>
          </span>
          <input
            type="range"
            min={0}
            max={1.6}
            step={0.05}
            value={customLighting.sunBrightness}
            className="repeat-field__range"
            onChange={(e) => setCustomLighting({ sunBrightness: Number(e.target.value) })}
          />
        </label>
      </div>

      <div className="switch-list">
        <button
          type="button"
          className={`switch-row ${customLighting.coveLedOn ? 'is-on' : ''}`}
          onClick={() => setCustomLighting({ coveLedOn: !customLighting.coveLedOn })}
        >
          <span>隐藏灯带</span>
          <span className="switch-track"><span className="switch-thumb" /></span>
        </button>
        <button
          type="button"
          className={`switch-row ${customLighting.mainLightsOn ? 'is-on' : ''}`}
          onClick={() => setCustomLighting({ mainLightsOn: !customLighting.mainLightsOn })}
        >
          <span>客餐厅 / 主卧主灯</span>
          <span className="switch-track"><span className="switch-thumb" /></span>
        </button>
        <button
          type="button"
          className={`switch-row ${showRoomLabels ? 'is-on' : ''}`}
          onClick={toggleRoomLabels}
        >
          <span>显示房间名称与面积</span>
          <span className="switch-track"><span className="switch-thumb" /></span>
        </button>
        <button
          type="button"
          className={`switch-row ${renderQuality === 'high' ? 'is-on' : ''}`}
          onClick={toggleRenderQuality}
        >
          <span>写实高精画质（N8AO + 辉光）</span>
          <span className="switch-track"><span className="switch-thumb" /></span>
        </button>
      </div>

      <div className="repeat-panel">
        <div className="repeat-panel__head">
          <span>镜头焦段与附加视角</span>
        </div>
        <div className="dock__selector-row">
          {LENS_OPTIONS.map((l) => (
            <button
              key={l.id}
              type="button"
              className={`selector-chip ${cameraLens === l.id ? 'is-active' : ''}`}
              onClick={() => setCameraLens(l.id)}
            >
              {l.label}
            </button>
          ))}
          <button
            type="button"
            className="selector-chip"
            onClick={() => triggerCameraPreset('southView')}
          >
            南向大横厅
          </button>
          <button
            type="button"
            className="selector-chip"
            onClick={() => triggerCameraPreset('overview')}
          >
            全屋鸟瞰
          </button>
        </div>
      </div>
    </div>
  )
}

const DOCK_TABS: Array<{ id: Exclude<DockTab, 'upload'>; label: string; icon: typeof SwatchIcon }> = [
  { id: 'materials', label: '材料', icon: SwatchIcon },
  { id: 'furniture', label: '家具', icon: SofaIcon },
  { id: 'lighting', label: '灯光', icon: LampIcon },
  { id: 'schemes', label: '方案', icon: BookmarkIcon },
]

export function Dock({
  open,
  onClose,
  onOpenRenders,
}: {
  open: boolean
  onClose?: () => void
  onOpenRenders: (renderId?: string) => void
}) {
  const selected = useDecorStore((s) => s.selected)
  const activeTab = useDecorStore((s) => s.activeTab)
  const setActiveTab = useDecorStore((s) => s.setActiveTab)
  const [activeSurface, setActiveSurface] = useState<SurfaceId>('floor')
  const [activeAnchorId, setActiveAnchorId] = useState<string>('cabinet')
  const bodyRef = useRef<HTMLDivElement>(null)

  const normalizedTab: Exclude<DockTab, 'upload'> =
    activeTab === 'upload' ? 'materials' : activeTab

  useEffect(() => {
    if (selected?.kind === 'surface') {
      setActiveSurface(selected.id)
    } else if (selected?.kind === 'furniture') {
      setActiveAnchorId(selected.anchorId)
    }
  }, [selected])

  useEffect(() => {
    if (bodyRef.current) {
      bodyRef.current.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }, [normalizedTab])

  return (
    <aside
      id="studio-dock"
      className={`dock ${open ? '' : 'is-collapsed'}`}
      aria-label="装修定制面板"
    >
      <div className="dock__mobile-bar">
        <span className="dock__mobile-pill" aria-hidden="true" />
        <button
          type="button"
          className="dock__mobile-close"
          onClick={onClose}
          aria-label="收起底部面板"
        >
          <CloseIcon />
          <span>收起</span>
        </button>
      </div>

      <div className="dock__tabs dock__tabs--4" role="tablist" aria-label="装修分类">
        {DOCK_TABS.map((tab) => {
          const Icon = tab.icon
          const active = normalizedTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={`dock-tab ${active ? 'is-active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <Icon />
              <span>{tab.label}</span>
            </button>
          )
        })}
      </div>

      <div ref={bodyRef} className="dock__body">
        {normalizedTab === 'materials' && (
          <MaterialsTabPanel
            surface={activeSurface}
            onChangeSurface={setActiveSurface}
            forceOpenUpload={activeTab === 'upload'}
          />
        )}
        {normalizedTab === 'furniture' && (
          <FurnitureTabPanel
            anchorId={activeAnchorId}
            onChangeAnchor={setActiveAnchorId}
          />
        )}
        {normalizedTab === 'lighting' && <LightingTabPanel />}
        {normalizedTab === 'schemes' && <SchemesPanel onOpenRenders={onOpenRenders} />}
      </div>
    </aside>
  )
}
