import { type ChangeEvent, useEffect, useMemo, useRef, useState } from 'react'
import { ANCHORS, getAnchorById } from '../catalog/anchors'
import { BUILTIN_DECOR_IDS, BUILTIN_DECOR_SPECS } from '../catalog/decorElements'
import { APARTMENT_DIMENSIONS, ROOM_SPECS } from '../catalog/floorPlan'
import {
  CATEGORY_LABELS,
  getFurnitureByCategory,
  getFurnitureOrFallback,
  getTvSizeSpec,
  TV_SIZE_OPTIONS,
} from '../catalog/furniture'
import {
  getMaterialOrFallback,
  getMaterialsBySurface,
  SURFACE_IDS,
  SURFACE_LABELS,
} from '../catalog/materials'
import { getMaterialSwatchPreview } from '../scene/proceduralTextures'
import { resolvePublicUrl } from '../scene/useOptionalGltf'
import { getDefaultFurnitureTransform, useDecorStore } from '../store/useDecorStore'
import type {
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
  ImageFrameIcon,
  LampIcon,
  MoveIcon,
  RotateIcon,
  SofaIcon,
  SwatchIcon,
  TrashIcon,
  UploadIcon,
} from './Icons'
import { SchemesPanel } from './SchemesPanel'
import { SpecCard } from './SpecCard'
import { Uploader } from './Uploader'

const MAX_GLB_BYTES = 60 * 1024 * 1024
const MAX_X = Math.round((APARTMENT_DIMENSIONS.width / 2 - 0.2) * 100) / 100
const MAX_Z = Math.round((APARTMENT_DIMENSIONS.depth / 2 - 0.2) * 100) / 100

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
  { id: 'linear-brass', title: '线性黄铜吊灯', desc: '极简长条悬吊 · 餐厅/客厅' },
  { id: 'ring-halo', title: '悬浮双环主灯', desc: '错层艺术光环 · 轻奢氛围' },
  { id: 'molecular-globe', title: '中古分子球灯', desc: '黄铜枝干配磨砂玻璃球' },
  { id: 'track-minimal', title: '极简磁吸无主灯', desc: '哑光黑嵌入式磁吸轨道' },
]

function normalizeDegrees(radians: number): number {
  const deg = Math.round(((radians * 180) / Math.PI) % 360)
  return deg < 0 ? deg + 360 : deg
}

function MaterialsTabPanel({ surface, onChangeSurface }: { surface: SurfaceId; onChangeSurface: (s: SurfaceId) => void }) {
  const selected = useDecorStore((s) => s.selected)
  const activeMaterialId = useDecorStore((s) => s.surfaceMaterial[surface])
  const surfaceUploadMap = useDecorStore((s) => s.surfaceUpload)
  const decorUploadMap = useDecorStore((s) => s.decorUpload)
  const hiddenDecor = useDecorStore((s) => s.hiddenDecor)
  const roomOverrides = useDecorStore((s) => s.roomOverrides)
  const uploadId = surfaceUploadMap[surface]
  const upload = useDecorStore((s) => (uploadId ? s.uploads[uploadId] : undefined))
  const repeat = useDecorStore((s) =>
    s.surfaceUpload[surface] ? s.surfaceUploadRepeat[surface] : s.surfaceRepeat[surface]
  )
  const setSurfaceMaterial = useDecorStore((s) => s.setSurfaceMaterial)
  const setSurfaceRepeat = useDecorStore((s) => s.setSurfaceRepeat)
  const clearSurfaceUpload = useDecorStore((s) => s.clearSurfaceUpload)
  const selectSurface = useDecorStore((s) => s.selectSurface)
  const selectDecor = useDecorStore((s) => s.selectDecor)
  const restoreDecor = useDecorStore((s) => s.restoreDecor)
  const restoreAllDeleted = useDecorStore((s) => s.restoreAllDeleted)
  const selectRoom = useDecorStore((s) => s.selectRoom)

  const materials = useMemo(() => getMaterialsBySurface(surface), [surface])
  const activeAsset = getMaterialOrFallback(activeMaterialId, surface)
  const deletedDecorIds = BUILTIN_DECOR_IDS.filter((id) => Boolean(hiddenDecor[id]))

  const handleResetRepeat = () => {
    if (upload) {
      setSurfaceRepeat(surface, [1.5, 1.5])
    } else {
      setSurfaceRepeat(surface, activeAsset.repeat)
    }
  }

  return (
    <div className="dock__section">
      {deletedDecorIds.length > 0 && (
        <div className="deleted-tray" role="region" aria-label="已删除软硬装元素">
          <div className="deleted-tray__head">
            <span>已删除软硬装（点按恢复）</span>
            <button
              type="button"
              className="btn btn--subtle"
              onClick={() => restoreAllDeleted()}
            >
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
                <span>+ 恢复{BUILTIN_DECOR_SPECS[id].shortName}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="section-head">
        <h2 className="section-head__title">全屋 21 组独立软硬装</h2>
        <span className="section-head__meta">皆可单件换材或删除</span>
      </div>

      <div className="dock__selector-row dock__selector-row--scroll" role="group" aria-label="选择可编辑软硬装">
        {BUILTIN_DECOR_IDS.map((id) => {
          const spec = BUILTIN_DECOR_SPECS[id]
          const active = selected?.kind === 'decor' && selected.id === id
          const isDel = Boolean(hiddenDecor[id])
          const hasUpload =
            (id === 'tvWall' && Boolean(decorUploadMap.tvWall)) ||
            (id === 'artworkLiving' && Boolean(decorUploadMap.artworkLiving)) ||
            (id === 'artworkFoyer' && Boolean(decorUploadMap.artworkFoyer))
          return (
            <button
              key={id}
              type="button"
              className={`selector-chip ${active ? 'is-active' : ''} ${isDel ? 'is-deleted' : ''}`}
              aria-pressed={active}
              onClick={() => selectDecor(id)}
            >
              <span>{spec.shortName}</span>
              {isDel && <span className="selector-chip__badge selector-chip__badge--muted">已删</span>}
              {!isDel && hasUpload && <span className="selector-chip__badge">图</span>}
            </button>
          )
        })}
      </div>

      <details className="pro-disclosure">
        <summary className="pro-disclosure__summary">
          <span>全屋 10 间房实测参数与编辑</span>
          <span className="pro-disclosure__meta">套内 101.2㎡</span>
        </summary>
        <div className="pro-disclosure__body">
          <div className="room-chip-grid" role="group" aria-label="查看任意房间实测参数">
            {ROOM_SPECS.map((room) => {
              const active =
                (selected?.kind === 'surface' && selected.roomId === room.id) ||
                (selected?.kind === 'room' && selected.roomId === room.id)
              const labelName = roomOverrides[room.id]?.customName || room.name
              return (
                <button
                  key={room.id}
                  type="button"
                  className={`room-chip ${active ? 'is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => {
                    onChangeSurface(room.surface)
                    selectRoom(room.id)
                  }}
                >
                  <span className="room-chip__name">{labelName}</span>
                  <span className="room-chip__area">{room.areaSqm.toFixed(1)}㎡</span>
                </button>
              )
            })}
          </div>
        </div>
      </details>

      <div className="section-head">
        <h2 className="section-head__title">墙地顶大面材质</h2>
        <span className="section-head__meta">1K 实拍 PBR</span>
      </div>

      <div className="dock__selector-row" role="group" aria-label="选择房间表面">
        {SURFACE_IDS.map((id) => {
          const active = selected?.kind !== 'decor' && surface === id
          const hasUpload = Boolean(surfaceUploadMap[id])
          return (
            <button
              key={id}
              type="button"
              className={`selector-chip ${active ? 'is-active' : ''}`}
              aria-pressed={active}
              onClick={() => {
                onChangeSurface(id)
                selectSurface(id)
              }}
            >
              <span>{SURFACE_LABELS[id]}</span>
              {hasUpload && <span className="selector-chip__badge">图</span>}
            </button>
          )
        })}
      </div>

      <div className="section-head">
        <h2 className="section-head__title">{SURFACE_LABELS[surface]}材质</h2>
        <span className="section-head__meta">
          {upload ? '自定义图片' : activeAsset.name}
        </span>
      </div>

      {upload && (
        <div className="active-upload-banner">
          <div className="active-upload-banner__top">
            <img
              src={upload.objectUrl}
              alt={upload.name}
              className="active-upload-banner__thumb"
            />
            <div className="active-upload-banner__info">
              <div className="active-upload-banner__title">已铺设自定义图片材料</div>
              <div className="active-upload-banner__meta">
                {upload.name} ({upload.width}×{upload.height}, {formatFileSize(upload.sizeBytes)})
              </div>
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
          const isSelected = !upload && activeMaterialId === item.id
          const preview = item.mapUrl
            ? resolvePublicUrl(item.mapUrl)
            : getMaterialSwatchPreview(item)
          return (
            <button
              key={item.id}
              type="button"
              className={`swatch-card ${isSelected ? 'is-selected' : ''}`}
              aria-pressed={isSelected}
              onClick={() => setSurfaceMaterial(surface, item.id)}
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

      <div className="repeat-panel">
        <div className="repeat-panel__head">
          <span>花纹大小与铺贴密度</span>
          <button
            type="button"
            className="btn btn--subtle"
            onClick={handleResetRepeat}
          >
            恢复默认
          </button>
        </div>
        <div className="repeat-grid">
          <label className="repeat-field">
            <span className="repeat-field__label">
              <span>横向 (U)</span>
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
              <span>纵向 (V)</span>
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
  const furnitureUploadMap = useDecorStore((s) => s.furnitureUpload)
  const uploadId = furnitureUploadMap[anchor.id]
  const upload = useDecorStore((s) => (uploadId ? s.uploads[uploadId] : undefined))
  const report = useDecorStore((s) => s.furnitureTextureReport[anchor.id])
  const customGlb = useDecorStore((s) => s.furnitureCustomGlb[anchor.id])
  const modelReport = useDecorStore((s) => s.furnitureModelReport[anchor.id])
  const transformMode = useDecorStore((s) => s.transformMode)
  const snapToGrid = useDecorStore((s) => s.snapToGrid)
  const tvSizeInches = useDecorStore((s) => s.tvSizeInches)

  const selectFurniture = useDecorStore((s) => s.selectFurniture)
  const setFurnitureChoice = useDecorStore((s) => s.setFurnitureChoice)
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

  const rotateByDegrees = (deltaDeg: number) => {
    setFurnitureTransform(anchor.id, {
      rotationY: transform.rotationY + (deltaDeg * Math.PI) / 180,
    })
  }

  const handleGlbFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!/\.glb$/i.test(file.name)) {
      showToast('仅支持 glTF 2.0 Binary (.glb) 格式模型', 'error')
      return
    }
    if (file.size > MAX_GLB_BYTES) {
      showToast('模型文件超过 60MB，建议在 Blender 导出时勾选 Draco 压缩', 'error')
      return
    }
    const url = URL.createObjectURL(file)
    setFurnitureCustomGlb(anchor.id, { url, name: file.name, sizeBytes: file.size })
    showToast(`已载入高精度模型「${file.name}」到${anchor.label}`, 'success')
  }

  return (
    <div className="dock__section">
      {deletedAnchors.length > 0 && (
        <div className="deleted-tray" role="region" aria-label="已删除家具与盆栽">
          <div className="deleted-tray__head">
            <span>已删除元素（点按恢复）</span>
            <button
              type="button"
              className="btn btn--subtle"
              onClick={() => restoreAllDeleted()}
            >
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
                <span>+ 恢复{item.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="dock__selector-row" role="group" aria-label="选择样板间家具">
        {ANCHORS.map((item) => {
          const active = anchor.id === item.id
          const hasUpload = Boolean(furnitureUploadMap[item.id])
          const isDel = Boolean(allTransforms[item.id]?.hidden)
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
                  selectFurniture(item.id)
                }
              }}
            >
              <span>{item.label}</span>
              {isDel && <span className="selector-chip__badge selector-chip__badge--muted">已删</span>}
              {!isDel && hasUpload && <span className="selector-chip__badge">图</span>}
            </button>
          )
        })}
      </div>

      <div className="section-head">
        <h2 className="section-head__title">
          {anchor.label}（{CATEGORY_LABELS[anchor.category]}）
        </h2>
        <div className="inline-actions">
          <span className="section-head__meta">{current.dimensions}</span>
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
              title={`删除${anchor.label}`}
            >
              <TrashIcon />
              <span>删除</span>
            </button>
          )}
        </div>
      </div>

      <div className="drag-tip-banner">
        <MoveIcon />
        <span>在画面中直接按住选中的家具即可拖移位置，底部快捷栏可一键旋转与缩放。</span>
      </div>

      {current.supportsTvSize && (
        <div className="repeat-panel" role="region" aria-label="电视屏幕尺寸切换">
          <div className="repeat-panel__head">
            <span>电视屏幕尺寸</span>
            <span className="section-head__meta">
              {getTvSizeSpec(tvSizeInches).label} · {getTvSizeSpec(tvSizeInches).widthCm}×{getTvSizeSpec(tvSizeInches).heightCm}cm（推荐视距 {getTvSizeSpec(tvSizeInches).idealDistance}）
            </span>
          </div>
          <div className="dock__selector-row" role="group" aria-label="快捷切换电视尺寸">
            {TV_SIZE_OPTIONS.map((opt) => {
              const active = tvSizeInches === opt.inches
              return (
                <button
                  key={opt.inches}
                  type="button"
                  className={`selector-chip ${active ? 'is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => setTvSizeInches(opt.inches)}
                >
                  <span>{opt.label}</span>
                  <span className="selector-chip__badge selector-chip__badge--muted">{opt.tag}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {upload && (
        <div
          className={`active-upload-banner ${
            isBillboard ? 'active-upload-banner--billboard' : ''
          }`}
          role="status"
        >
          <div className="active-upload-banner__top">
            <img
              src={upload.objectUrl}
              alt={upload.name}
              className="active-upload-banner__thumb"
            />
            <div className="active-upload-banner__info">
              <div className="active-upload-banner__title">
                {isBillboard ? (
                  <span className="inline-icon-label">
                    <ImageFrameIcon />
                    当前展示为参考图片板（平面图片）
                  </span>
                ) : (
                  `已贴图至材质：${report?.matchedMaterials.join('、') || '识别中'}`
                )}
              </div>
              <div className="active-upload-banner__meta">
                {upload.name} ({upload.width}×{upload.height})
              </div>
            </div>
            <button
              type="button"
              className="btn btn--subtle"
              onClick={() => clearFurnitureUpload(anchor.id)}
            >
              移除
            </button>
          </div>
          {isBillboard && (
            <p className="active-upload-banner__note">
              当前家具不含 Fabric、Wood 或 Body 可替换材质，已在原位展示 1.2m
              双面图片板作为视觉参考；切换为带布艺或木质材质的家具将自动贴合模型表面。
            </p>
          )}
        </div>
      )}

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
                selectFurniture(anchor.id)
              }}
            >
              <span className="furniture-card__duo" aria-hidden="true">
                <span
                  className="furniture-card__duo-a"
                  style={{ backgroundColor: item.swatchColor }}
                />
                <span
                  className="furniture-card__duo-b"
                  style={{ backgroundColor: item.secondaryColor }}
                />
              </span>

              <span className="furniture-card__content">
                <span className="furniture-card__top">
                  <span className="furniture-card__name">{item.name}</span>
                  <span className="furniture-card__dims">{item.dimensions}</span>
                </span>
                <span className="furniture-card__sub">{item.subtitle}</span>
                <span className="tag-row">
                  {item.replaceableMaterials.length > 0 ? (
                    item.replaceableMaterials.map((matName) => (
                      <span key={matName} className="meta-tag">
                        可贴图：{matName}
                      </span>
                    ))
                  ) : (
                    <span className="meta-tag meta-tag--warn">
                      无布木材质，贴图将展示图片板
                    </span>
                  )}
                </span>
              </span>
            </button>
          )
        })}
      </div>

      {/* 高级精确摆位与 Blender GLB 导入折叠区，保持主界面清爽 */}
      <details className="pro-disclosure">
        <summary className="pro-disclosure__summary">
          <span>精确坐标 / 隐藏家具 / 导入 .glb 高模</span>
          <span className="pro-disclosure__meta">{deg}° · {Math.round(transform.scale * 100)}%</span>
        </summary>

        <div className="pro-disclosure__body">
          <div className="gizmo-bar" role="group" aria-label="3D 精确控制柄">
            <button
              type="button"
              className={`gizmo-btn ${transformMode === 'translate' ? 'is-active' : ''}`}
              disabled={transform.hidden}
              onClick={() =>
                setTransformMode(transformMode === 'translate' ? 'off' : 'translate')
              }
            >
              <MoveIcon />
              <span>三轴移动</span>
            </button>
            <button
              type="button"
              className={`gizmo-btn ${transformMode === 'rotate' ? 'is-active' : ''}`}
              disabled={transform.hidden}
              onClick={() =>
                setTransformMode(transformMode === 'rotate' ? 'off' : 'rotate')
              }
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

          <div className="angle-btns">
            {[-90, -15, 15, 90].map((step) => (
              <button
                key={step}
                type="button"
                className="btn btn--subtle"
                disabled={transform.hidden}
                onClick={() => rotateByDegrees(step)}
              >
                {step > 0 ? `+${step}°` : `${step}°`}
              </button>
            ))}
          </div>

          <div className="inline-actions">
            <button
              type="button"
              className="btn btn--subtle"
              onClick={() => setFurnitureTransform(anchor.id, { hidden: !transform.hidden })}
            >
              {transform.hidden ? '恢复显示' : '暂时隐藏家具'}
            </button>
            <button
              type="button"
              className="btn btn--subtle"
              disabled={!customTransform}
              onClick={() => resetFurnitureTransform(anchor.id)}
            >
              复位位置与角度
            </button>
          </div>

          <div className="glb-card">
            <div className="glb-card__top">
              <span className="inline-icon-label glb-card__title">
                <CubeIcon />
                <span>Blender 高模 .glb 替换</span>
              </span>
              <div className="inline-actions">
                <input
                  ref={glbInputRef}
                  type="file"
                  accept=".glb"
                  className="sr-only"
                  onChange={handleGlbFileChange}
                  aria-label="导入家具 GLB 模型"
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
            {customGlb && (
              <div className="glb-card__meta">
                <div>{customGlb.name}（{formatFileSize(customGlb.sizeBytes)}）</div>
                {modelReport && (
                  <div>
                    可贴图材质：
                    {modelReport.replaceableMaterials.length > 0
                      ? modelReport.replaceableMaterials.join('、')
                      : '未命中 Fabric/Wood/Body'}
                  </div>
                )}
              </div>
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
  const renderQuality = useDecorStore((s) => s.renderQuality)
  const showRoomLabels = useDecorStore((s) => s.showRoomLabels)

  const applyLightingPreset = useDecorStore((s) => s.applyLightingPreset)
  const setCustomLighting = useDecorStore((s) => s.setCustomLighting)
  const toggleRenderQuality = useDecorStore((s) => s.toggleRenderQuality)
  const toggleRoomLabels = useDecorStore((s) => s.toggleRoomLabels)

  const kelvinHex = kelvinToHex(customLighting.kelvin)

  return (
    <div className="dock__section">
      <div className="section-head">
        <h2 className="section-head__title">光影氛围场景</h2>
        <span className="section-head__meta">实时物理光照</span>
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
              <span
                className="lighting-card__dot"
                style={{ backgroundColor: card.swatch }}
                aria-hidden="true"
              />
              <span className="lighting-card__text">
                <span className="lighting-card__title">{card.title}</span>
                <span className="lighting-card__desc">{card.desc}</span>
              </span>
            </button>
          )
        })}
      </div>

      <div className="section-head">
        <h2 className="section-head__title">全屋吊灯与顶灯样式</h2>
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
          <span>色温与亮度微调</span>
          <span className="kelvin-pill">
            <span className="kelvin-pill__dot" style={{ backgroundColor: kelvinHex }} />
            <span>{formatKelvinLabel(customLighting.kelvin)}</span>
          </span>
        </div>

        <label className="repeat-field">
          <span className="repeat-field__label">
            <span>室内灯光色温</span>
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
            <span>室内灯光亮度</span>
            <span>{Math.round(customLighting.interiorBrightness * 100)}%</span>
          </span>
          <input
            type="range"
            min={0}
            max={1.8}
            step={0.05}
            value={customLighting.interiorBrightness}
            className="repeat-field__range"
            onChange={(e) =>
              setCustomLighting({ interiorBrightness: Number(e.target.value) })
            }
          />
        </label>

        <label className="repeat-field">
          <span className="repeat-field__label">
            <span>窗外自然日光（0% 即夜景）</span>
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

      <div className="switch-list" role="group" aria-label="灯光分路与渲染开关">
        <button
          type="button"
          className={`switch-row ${customLighting.coveLedOn ? 'is-on' : ''}`}
          aria-pressed={customLighting.coveLedOn}
          onClick={() => setCustomLighting({ coveLedOn: !customLighting.coveLedOn })}
        >
          <span>吊顶与背景墙隐藏灯带</span>
          <span className="switch-track" aria-hidden="true">
            <span className="switch-thumb" />
          </span>
        </button>

        <button
          type="button"
          className={`switch-row ${customLighting.mainLightsOn ? 'is-on' : ''}`}
          aria-pressed={customLighting.mainLightsOn}
          onClick={() => setCustomLighting({ mainLightsOn: !customLighting.mainLightsOn })}
        >
          <span>客厅 / 餐厅 / 主卧顶灯</span>
          <span className="switch-track" aria-hidden="true">
            <span className="switch-thumb" />
          </span>
        </button>

        <button
          type="button"
          className={`switch-row ${customLighting.accentLampsOn ? 'is-on' : ''}`}
          aria-pressed={customLighting.accentLampsOn}
          onClick={() => setCustomLighting({ accentLampsOn: !customLighting.accentLampsOn })}
        >
          <span>落地阅读灯与床头氛围台灯</span>
          <span className="switch-track" aria-hidden="true">
            <span className="switch-thumb" />
          </span>
        </button>

        <button
          type="button"
          className={`switch-row ${renderQuality === 'high' ? 'is-on' : ''}`}
          aria-pressed={renderQuality === 'high'}
          onClick={toggleRenderQuality}
        >
          <span>写实光追质感（N8AO + 辉光）</span>
          <span className="switch-track" aria-hidden="true">
            <span className="switch-thumb" />
          </span>
        </button>

        <button
          type="button"
          className={`switch-row ${showRoomLabels ? 'is-on' : ''}`}
          aria-pressed={showRoomLabels}
          onClick={toggleRoomLabels}
        >
          <span>显示全屋房间名称与面积</span>
          <span className="switch-track" aria-hidden="true">
            <span className="switch-thumb" />
          </span>
        </button>
      </div>
    </div>
  )
}

function UploadTabPanel() {
  const roomCustomGlb = useDecorStore((s) => s.roomCustomGlb)
  const roomGlbReport = useDecorStore((s) => s.roomGlbReport)
  const setRoomCustomGlb = useDecorStore((s) => s.setRoomCustomGlb)
  const showToast = useDecorStore((s) => s.showToast)
  const roomGlbInputRef = useRef<HTMLInputElement>(null)

  const handleRoomGlbChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!/\.glb$/i.test(file.name)) {
      showToast('请选择 Blender 导出的 .glb 整屋模型', 'error')
      return
    }
    if (file.size > MAX_GLB_BYTES) {
      showToast('整屋模型超过 60MB，建议导出时勾选 Draco 压缩', 'error')
      return
    }
    const url = URL.createObjectURL(file)
    setRoomCustomGlb({ url, name: file.name, sizeBytes: file.size })
    showToast(`已载入自定义整屋模型「${file.name}」`, 'success')
  }

  return (
    <div className="dock__section">
      <Uploader />

      <details className="pro-disclosure">
        <summary className="pro-disclosure__summary">
          <span>Blender 整屋 room.glb 拖入验收</span>
          <span className="pro-disclosure__meta">高级</span>
        </summary>
        <div className="pro-disclosure__body">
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
                  aria-label="导入整屋 GLB 模型"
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
                    恢复默认
                  </button>
                )}
              </div>
            </div>
            {roomCustomGlb ? (
              <div className="glb-card__meta">
                <div>{roomCustomGlb.name}（{formatFileSize(roomCustomGlb.sizeBytes)}）</div>
                {roomGlbReport && (
                  <div>
                    {roomGlbReport.valid
                      ? `已绑定表面：${roomGlbReport.matchedSurfaces.map((s) => SURFACE_LABELS[s]).join('、')}`
                      : '网格名未命中 Wall/Floor，已回退默认精装户型'}
                  </div>
                )}
              </div>
            ) : (
              <div className="glb-card__meta">
                支持从 Blender 导出包含 Wall / Floor / BedroomFloor / WetFloor / Ceiling 命名的整屋 .glb 直接预览。
              </div>
            )}
          </div>
        </div>
      </details>
    </div>
  )
}

const DOCK_TABS: Array<{ id: DockTab; label: string; icon: typeof SwatchIcon }> = [
  { id: 'schemes', label: '方案', icon: BookmarkIcon },
  { id: 'materials', label: '材料', icon: SwatchIcon },
  { id: 'furniture', label: '家具', icon: SofaIcon },
  { id: 'lighting', label: '灯光', icon: LampIcon },
  { id: 'upload', label: '上传', icon: UploadIcon },
]

export function Dock({ open, onClose }: { open: boolean; onClose?: () => void }) {
  const selected = useDecorStore((s) => s.selected)
  const activeTab = useDecorStore((s) => s.activeTab)
  const setActiveTab = useDecorStore((s) => s.setActiveTab)
  const [activeSurface, setActiveSurface] = useState<SurfaceId>('floor')
  const [activeAnchorId, setActiveAnchorId] = useState<string>('sofa')
  const bodyRef = useRef<HTMLDivElement>(null)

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
  }, [activeTab])

  return (
    <aside
      id="studio-dock"
      className={`dock ${open ? '' : 'is-collapsed'}`}
      aria-label="装修方案、材料、家具与灯光定制面板"
    >
      {/* 移动端底部抽屉顶把手与关闭键 */}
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

      <div className="dock__tabs dock__tabs--5" role="tablist" aria-label="装修定制分类">
        {DOCK_TABS.map((tab) => {
          const Icon = tab.icon
          const active = activeTab === tab.id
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
        {activeTab !== 'schemes' && <SpecCard />}
        {activeTab === 'schemes' && <SchemesPanel />}
        {activeTab === 'materials' && (
          <MaterialsTabPanel
            surface={activeSurface}
            onChangeSurface={setActiveSurface}
          />
        )}
        {activeTab === 'furniture' && (
          <FurnitureTabPanel
            anchorId={activeAnchorId}
            onChangeAnchor={setActiveAnchorId}
          />
        )}
        {activeTab === 'lighting' && <LightingTabPanel />}
        {activeTab === 'upload' && <UploadTabPanel />}
      </div>
    </aside>
  )
}
