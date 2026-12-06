import { type ChangeEvent, useEffect, useMemo, useRef } from 'react'
import { ANCHORS, getAnchorById } from '../catalog/anchors'
import { APARTMENT_DIMENSIONS } from '../catalog/floorPlan'
import {
  CATEGORY_LABELS,
  getFurnitureByCategory,
  getFurnitureOrFallback,
} from '../catalog/furniture'
import {
  getMaterialOrFallback,
  getMaterialsBySurface,
  SURFACE_IDS,
  SURFACE_LABELS,
} from '../catalog/materials'
import { getMaterialSwatchPreview } from '../scene/proceduralTextures'
import { getDefaultFurnitureTransform, useDecorStore } from '../store/useDecorStore'
import type { SurfaceId } from '../types/decor'
import { formatFileSize } from '../utils/imageUpload'
import { CheckIcon, CubeIcon, ImageFrameIcon, MoveIcon, RotateIcon } from './Icons'
import { Uploader } from './Uploader'

const MAX_GLB_BYTES = 60 * 1024 * 1024
const MAX_X = Math.round((APARTMENT_DIMENSIONS.width / 2 - 0.2) * 100) / 100
const MAX_Z = Math.round((APARTMENT_DIMENSIONS.depth / 2 - 0.2) * 100) / 100

function normalizeDegrees(radians: number): number {
  const deg = Math.round(((radians * 180) / Math.PI) % 360)
  return deg < 0 ? deg + 360 : deg
}

function SurfaceInspector({ surface }: { surface: SurfaceId }) {
  const activeMaterialId = useDecorStore((s) => s.surfaceMaterial[surface])
  const uploadId = useDecorStore((s) => s.surfaceUpload[surface])
  const upload = useDecorStore((s) => (uploadId ? s.uploads[uploadId] : undefined))
  const repeat = useDecorStore((s) =>
    s.surfaceUpload[surface] ? s.surfaceUploadRepeat[surface] : s.surfaceRepeat[surface]
  )
  const setSurfaceMaterial = useDecorStore((s) => s.setSurfaceMaterial)
  const setSurfaceRepeat = useDecorStore((s) => s.setSurfaceRepeat)
  const clearSurfaceUpload = useDecorStore((s) => s.clearSurfaceUpload)

  const materials = useMemo(() => getMaterialsBySurface(surface), [surface])
  const activeAsset = getMaterialOrFallback(activeMaterialId, surface)

  const handleResetRepeat = () => {
    if (upload) {
      setSurfaceRepeat(surface, [1.5, 1.5])
    } else {
      setSurfaceRepeat(surface, activeAsset.repeat)
    }
  }

  return (
    <div className="dock__section">
      <div className="section-head">
        <h2 className="section-head__title">{SURFACE_LABELS[surface]}材料</h2>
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

      <div className="repeat-panel">
        <div className="repeat-panel__head">
          <span>贴图重复次数</span>
          <button
            type="button"
            className="btn btn--subtle"
            onClick={handleResetRepeat}
          >
            默认比例
          </button>
        </div>

        <div className="repeat-grid">
          <label className="repeat-field">
            <span className="repeat-field__label">
              <span>横向 (U)</span>
              <span>{repeat[0]}</span>
            </span>
            <div className="repeat-field__controls">
              <input
                type="range"
                min={0.5}
                max={12}
                step={0.5}
                value={repeat[0]}
                className="repeat-field__range"
                onChange={(e) => setSurfaceRepeat(surface, [Number(e.target.value), repeat[1]])}
              />
              <input
                type="number"
                min={0.5}
                max={12}
                step={0.5}
                value={repeat[0]}
                className="repeat-field__num"
                aria-label="横向重复次数"
                onChange={(e) => setSurfaceRepeat(surface, [Number(e.target.value), repeat[1]])}
              />
            </div>
          </label>

          <label className="repeat-field">
            <span className="repeat-field__label">
              <span>纵向 (V)</span>
              <span>{repeat[1]}</span>
            </span>
            <div className="repeat-field__controls">
              <input
                type="range"
                min={0.5}
                max={12}
                step={0.5}
                value={repeat[1]}
                className="repeat-field__range"
                onChange={(e) => setSurfaceRepeat(surface, [repeat[0], Number(e.target.value)])}
              />
              <input
                type="number"
                min={0.5}
                max={12}
                step={0.5}
                value={repeat[1]}
                className="repeat-field__num"
                aria-label="纵向重复次数"
                onChange={(e) => setSurfaceRepeat(surface, [repeat[0], Number(e.target.value)])}
              />
            </div>
          </label>
        </div>
      </div>

      <div className="swatch-grid">
        {materials.map((item) => {
          const isSelected = !upload && activeMaterialId === item.id
          const preview = getMaterialSwatchPreview(item)
          return (
            <button
              key={item.id}
              type="button"
              className={`swatch-card ${isSelected ? 'is-selected' : ''}`}
              aria-pressed={isSelected}
              onClick={() => setSurfaceMaterial(surface, item.id)}
            >
              <div className="swatch-card__thumb-wrap">
                <img src={preview} alt={item.name} className="swatch-card__thumb" />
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
    </div>
  )
}

function FurnitureInspector({ anchorId }: { anchorId: string }) {
  const anchor = getAnchorById(anchorId)
  const choiceId = useDecorStore((s) => s.furnitureChoice[anchorId])
  const customTransform = useDecorStore((s) => s.furnitureTransforms[anchorId])
  const uploadId = useDecorStore((s) => s.furnitureUpload[anchorId])
  const upload = useDecorStore((s) => (uploadId ? s.uploads[uploadId] : undefined))
  const report = useDecorStore((s) => s.furnitureTextureReport[anchorId])
  const customGlb = useDecorStore((s) => s.furnitureCustomGlb[anchorId])
  const modelReport = useDecorStore((s) => s.furnitureModelReport[anchorId])
  const transformMode = useDecorStore((s) => s.transformMode)
  const snapToGrid = useDecorStore((s) => s.snapToGrid)

  const setFurnitureChoice = useDecorStore((s) => s.setFurnitureChoice)
  const setFurnitureTransform = useDecorStore((s) => s.setFurnitureTransform)
  const resetFurnitureTransform = useDecorStore((s) => s.resetFurnitureTransform)
  const setTransformMode = useDecorStore((s) => s.setTransformMode)
  const toggleSnapToGrid = useDecorStore((s) => s.toggleSnapToGrid)
  const clearFurnitureUpload = useDecorStore((s) => s.clearFurnitureUpload)
  const setFurnitureCustomGlb = useDecorStore((s) => s.setFurnitureCustomGlb)
  const showToast = useDecorStore((s) => s.showToast)

  const glbInputRef = useRef<HTMLInputElement>(null)

  if (!anchor) return null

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
      <div className="section-head">
        <h2 className="section-head__title">
          {anchor.label}（{CATEGORY_LABELS[anchor.category]}）
        </h2>
        <span className="section-head__meta">{current.dimensions}</span>
      </div>

      {/* 家具位置、旋转、缩放与显隐调节面板 */}
      <div className="repeat-panel" aria-label="家具摆位调整">
        <div className="repeat-panel__head">
          <span>位置与姿态调整</span>
          <div className="inline-actions">
            <button
              type="button"
              className="btn btn--subtle"
              onClick={() =>
                setFurnitureTransform(anchor.id, { hidden: !transform.hidden })
              }
            >
              {transform.hidden ? '恢复显示' : '暂时隐藏'}
            </button>
            <button
              type="button"
              className="btn btn--subtle"
              disabled={!customTransform}
              onClick={() => resetFurnitureTransform(anchor.id)}
            >
              复位摆位
            </button>
          </div>
        </div>

        <div className="gizmo-bar" role="group" aria-label="3D 控制柄模式">
          <button
            type="button"
            className={`gizmo-btn ${transformMode === 'translate' ? 'is-active' : ''}`}
            aria-pressed={transformMode === 'translate'}
            disabled={transform.hidden}
            onClick={() =>
              setTransformMode(transformMode === 'translate' ? 'off' : 'translate')
            }
          >
            <MoveIcon />
            <span>移动 (W)</span>
          </button>
          <button
            type="button"
            className={`gizmo-btn ${transformMode === 'rotate' ? 'is-active' : ''}`}
            aria-pressed={transformMode === 'rotate'}
            disabled={transform.hidden}
            onClick={() =>
              setTransformMode(transformMode === 'rotate' ? 'off' : 'rotate')
            }
          >
            <RotateIcon />
            <span>旋转 (E)</span>
          </button>
          <button
            type="button"
            className={`gizmo-btn ${snapToGrid ? 'is-snap' : ''}`}
            aria-pressed={snapToGrid}
            onClick={toggleSnapToGrid}
            title="开启后移动按 5cm、旋转按 15° 吸附对齐"
          >
            <span>吸附 5cm</span>
          </button>
        </div>

        <div className="repeat-grid">
          <label className="repeat-field">
            <span className="repeat-field__label">
              <span>东西位置 (X)</span>
              <span>{transform.x.toFixed(2)}m</span>
            </span>
            <input
              type="range"
              min={-MAX_X}
              max={MAX_X}
              step={0.05}
              value={transform.x}
              disabled={transform.hidden}
              aria-label="东西位置 X"
              className="repeat-field__range"
              onChange={(e) =>
                setFurnitureTransform(anchor.id, { x: Number(e.target.value) })
              }
            />
          </label>

          <label className="repeat-field">
            <span className="repeat-field__label">
              <span>南北位置 (Z)</span>
              <span>{transform.z.toFixed(2)}m</span>
            </span>
            <input
              type="range"
              min={-MAX_Z}
              max={MAX_Z}
              step={0.05}
              value={transform.z}
              disabled={transform.hidden}
              aria-label="南北位置 Z"
              className="repeat-field__range"
              onChange={(e) =>
                setFurnitureTransform(anchor.id, { z: Number(e.target.value) })
              }
            />
          </label>
        </div>

        <div className="angle-row">
          <span className="repeat-field__label">
            <span>朝向角度</span>
            <span>{deg}°</span>
          </span>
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
        </div>

        <label className="repeat-field">
          <span className="repeat-field__label">
            <span>尺寸微调</span>
            <span>{Math.round(transform.scale * 100)}%</span>
          </span>
          <input
            type="range"
            min={0.6}
            max={1.5}
            step={0.05}
            value={transform.scale}
            disabled={transform.hidden}
            aria-label="家具缩放比例"
            className="repeat-field__range"
            onChange={(e) =>
              setFurnitureTransform(anchor.id, { scale: Number(e.target.value) })
            }
          />
        </label>
      </div>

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
                  `已贴图至家具材质：${report?.matchedMaterials.join('、') || '识别中'}`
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
              当前家具模型不包含 Fabric、Wood 或 Body 可替换材质，已在该位置立起 1.2m
              双面图片板作为视觉参考；切换为带布艺或木质材质的家具将自动贴合模型表面。
            </p>
          )}
        </div>
      )}

      {/* Blender 高精度 .glb 实时替换预览 */}
      <div className="glb-card">
        <div className="glb-card__top">
          <span className="inline-icon-label glb-card__title">
            <CubeIcon />
            <span>Blender 高精度 .glb 预览</span>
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
        {customGlb ? (
          <div className="glb-card__meta">
            <div>
              已载入：{customGlb.name}（{formatFileSize(customGlb.sizeBytes)}）
            </div>
            {modelReport && (
              <div>
                可贴图材质：
                {modelReport.replaceableMaterials.length > 0
                  ? modelReport.replaceableMaterials.join('、')
                  : '未命中 Fabric/Wood/Body（贴图将展示图片板）'}
              </div>
            )}
          </div>
        ) : (
          <div className="glb-card__meta">
            支持 Draco 压缩高模，直接预览尺寸比例与 Fabric / Wood / Body 材质绑定。
          </div>
        )}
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
    </div>
  )
}

function ShowroomOverview() {
  const surfaceMaterial = useDecorStore((s) => s.surfaceMaterial)
  const surfaceUpload = useDecorStore((s) => s.surfaceUpload)
  const furnitureChoice = useDecorStore((s) => s.furnitureChoice)
  const furnitureTransforms = useDecorStore((s) => s.furnitureTransforms)
  const furnitureUpload = useDecorStore((s) => s.furnitureUpload)
  const uploads = useDecorStore((s) => s.uploads)
  const roomCustomGlb = useDecorStore((s) => s.roomCustomGlb)
  const roomGlbReport = useDecorStore((s) => s.roomGlbReport)
  const selectSurface = useDecorStore((s) => s.selectSurface)
  const selectFurniture = useDecorStore((s) => s.selectFurniture)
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
      showToast('整屋模型超过 60MB，建议导出时开启 Draco 压缩并将贴图压至 2048px', 'error')
      return
    }
    const url = URL.createObjectURL(file)
    setRoomCustomGlb({ url, name: file.name, sizeBytes: file.size })
    showToast(`已载入整屋模型「${file.name}」进行验证`, 'info')
  }

  return (
    <div className="dock__section">
      <div className="section-head">
        <h2 className="section-head__title">当前搭配一览</h2>
        <span className="section-head__meta">点击任意项替换或移位</span>
      </div>

      <div className="overview-list">
        {SURFACE_IDS.map((surface) => {
          const uploadId = surfaceUpload[surface]
          const upload = uploadId ? uploads[uploadId] : undefined
          const asset = getMaterialOrFallback(surfaceMaterial[surface], surface)
          const preview = upload ? upload.objectUrl : getMaterialSwatchPreview(asset)
          return (
            <button
              key={surface}
              type="button"
              className="overview-row"
              onClick={() => selectSurface(surface)}
            >
              <span className="overview-row__left">
                <img src={preview} alt="" className="overview-row__swatch" />
                <span className="overview-row__label">{SURFACE_LABELS[surface]}</span>
              </span>
              <span className="overview-row__value">
                {upload ? `自定义图片：${upload.name}` : asset.name}
              </span>
            </button>
          )
        })}

        {ANCHORS.map((anchor) => {
          const item = getFurnitureOrFallback(anchor.id, furnitureChoice[anchor.id])
          const uploadId = furnitureUpload[anchor.id]
          const upload = uploadId ? uploads[uploadId] : undefined
          const tr = furnitureTransforms[anchor.id]
          const suffix = tr?.hidden
            ? '（已隐藏）'
            : upload
              ? '（已贴图）'
              : tr
                ? '（已调位）'
                : ''
          return (
            <button
              key={anchor.id}
              type="button"
              className="overview-row"
              onClick={() => selectFurniture(anchor.id)}
            >
              <span className="overview-row__left">
                <span
                  className="overview-row__swatch"
                  style={{ backgroundColor: item.swatchColor }}
                />
                <span className="overview-row__label">{anchor.label}</span>
              </span>
              <span className="overview-row__value">
                {item.name}
                {suffix}
              </span>
            </button>
          )
        })}
      </div>

      {/* Blender 整屋 room.glb 拖入验证 */}
      <div className="glb-card">
        <div className="glb-card__top">
          <span className="inline-icon-label glb-card__title">
            <CubeIcon />
            <span>Blender 整屋 room.glb 预览</span>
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
              预览 .glb
            </button>
            {roomCustomGlb && (
              <button
                type="button"
                className="btn btn--subtle"
                onClick={() => setRoomCustomGlb(null)}
              >
                恢复代码户型
              </button>
            )}
          </div>
        </div>
        {roomCustomGlb ? (
          <div className="glb-card__meta">
            <div>
              {roomCustomGlb.name}（{formatFileSize(roomCustomGlb.sizeBytes)}）
            </div>
            {roomGlbReport && (
              <div>
                {roomGlbReport.valid
                  ? `已绑定表面：${roomGlbReport.matchedSurfaces.map((s) => SURFACE_LABELS[s]).join('、')}`
                  : `网格名未命中 Wall/Floor，已回退代码户型（实际网格：${roomGlbReport.meshes.slice(0, 6).join(', ')}）`}
              </div>
            )}
          </div>
        ) : (
          <div className="glb-card__meta">
            运行 scripts/blender_generate_apartment.py 生成精装底模后，导出 .glb 可在此即时验收，再放进 public/models/room.glb。
          </div>
        )}
      </div>
    </div>
  )
}

export function Dock({ open }: { open: boolean }) {
  const selected = useDecorStore((s) => s.selected)
  const surfaceUpload = useDecorStore((s) => s.surfaceUpload)
  const furnitureUpload = useDecorStore((s) => s.furnitureUpload)
  const selectSurface = useDecorStore((s) => s.selectSurface)
  const selectFurniture = useDecorStore((s) => s.selectFurniture)
  const bodyRef = useRef<HTMLDivElement>(null)

  const activeUploadKey =
    selected?.kind === 'surface'
      ? surfaceUpload[selected.id]
      : selected?.kind === 'furniture'
        ? furnitureUpload[selected.anchorId]
        : null

  useEffect(() => {
    if (activeUploadKey && bodyRef.current) {
      bodyRef.current.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }, [activeUploadKey])

  return (
    <aside
      id="studio-dock"
      className={`dock ${open ? '' : 'is-collapsed'}`}
      aria-label="装修材料与家具替换面板"
    >
      <div className="dock__header">
        <div className="dock__selector-row" role="group" aria-label="选择房间表面">
          {SURFACE_IDS.map((surface) => {
            const active = selected?.kind === 'surface' && selected.id === surface
            const hasUpload = Boolean(surfaceUpload[surface])
            return (
              <button
                key={surface}
                type="button"
                className={`selector-chip ${active ? 'is-active' : ''}`}
                aria-pressed={active}
                onClick={() => selectSurface(surface)}
              >
                <span>{SURFACE_LABELS[surface]}</span>
                {hasUpload && <span className="selector-chip__badge">图</span>}
              </button>
            )
          })}
        </div>

        <div className="dock__selector-row" role="group" aria-label="选择样板间家具">
          {ANCHORS.map((anchor) => {
            const active = selected?.kind === 'furniture' && selected.anchorId === anchor.id
            const hasUpload = Boolean(furnitureUpload[anchor.id])
            return (
              <button
                key={anchor.id}
                type="button"
                className={`selector-chip ${active ? 'is-active' : ''}`}
                aria-pressed={active}
                onClick={() => selectFurniture(anchor.id)}
              >
                <span>{anchor.label}</span>
                {hasUpload && <span className="selector-chip__badge">图</span>}
              </button>
            )
          })}
        </div>
      </div>

      <div ref={bodyRef} className="dock__body">
        {selected?.kind === 'surface' && <SurfaceInspector surface={selected.id} />}
        {selected?.kind === 'furniture' && <FurnitureInspector anchorId={selected.anchorId} />}
        {selected === null && <ShowroomOverview />}

        <Uploader />
      </div>
    </aside>
  )
}
