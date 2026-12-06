import { useEffect, useState } from 'react'
import { getAnchorById } from '../catalog/anchors'
import {
  ARTWORK_OPTIONS,
  BUILTIN_DECOR_SPECS,
  CURTAIN_OPTIONS,
  findOptionOrFirst,
  RUG_OPTIONS,
  SIDEBOARD_OPTIONS,
  TV_WALL_PANEL_OPTIONS,
  TV_WALL_SLAT_OPTIONS,
  WARDROBE_OPTIONS,
  type DecorFinishOption,
} from '../catalog/decorElements'
import {
  APARTMENT_AREA_SUMMARY,
  APARTMENT_DIMENSIONS,
  getRoomAtWorldPos,
  getRoomById,
} from '../catalog/floorPlan'
import { CATEGORY_LABELS, getFurnitureOrFallback } from '../catalog/furniture'
import { getMaterialOrFallback, SURFACE_LABELS } from '../catalog/materials'
import { getDefaultFurnitureTransform, useDecorStore } from '../store/useDecorStore'
import type { BuiltInDecorId, CeilingLightStyle, SurfaceId } from '../types/decor'
import { CloseIcon, EditIcon, TrashIcon, UploadIcon, VrEyeIcon } from './Icons'

const SURFACE_AREA_ESTIMATES: Record<SurfaceId, { area: string; note: string }> = {
  wall: { area: '约 251 ㎡（按 2.90m 毛坯层高扣门窗）', note: '全屋内外墙净涂刷面积，建议含 8% 涂料损耗' },
  floor: { area: '45.0 ㎡（含客厅/餐厅/玄关/过道）', note: '建议大板地砖/木地板按约 48.6 ㎡ 备料；铺地暖/找平约占层高 6~8 cm' },
  bedroomFloor: { area: '32.1 ㎡（主卧 15.2 + 次卧1 8.6 + 次卧2 8.3）', note: '建议实木/人字拼地板按约 34.7 ㎡ 备料' },
  wetFloor: { area: '24.1 ㎡（阳台 10.3 + 厨房 5.6 + 主卫 5.2 + 客卫 3.0）', note: '建议防滑地砖按约 26.0 ㎡ 备料' },
  ceiling: { area: '101.2 ㎡（毛坯净高 2.90 m）', note: '毛坯楼板净高 2.90 m；客餐厅与主卧边吊下挂 14 cm（局部净高 2.76 m），若加地暖找平完工净高约 2.74~2.82 m' },
}

const CEILING_STYLE_LABELS: Record<CeilingLightStyle, string> = {
  'linear-brass': '线性黄铜吊灯',
  'ring-halo': '悬浮双环主灯',
  'molecular-globe': '中古分子球灯',
  'track-minimal': '极简磁吸无主灯',
}

function normalizeDegrees(radians: number): number {
  const deg = Math.round(((radians * 180) / Math.PI) % 360)
  return deg < 0 ? deg + 360 : deg
}

function DecorSwatchRow({
  label,
  options,
  activeId,
  onSelect,
}: {
  label: string
  options: DecorFinishOption[]
  activeId: string
  onSelect: (id: string) => void
}) {
  const active = findOptionOrFirst(options, activeId)
  return (
    <div className="decor-swatch-block">
      <div className="decor-swatch-block__head">
        <span>{label}</span>
        <span className="decor-swatch-block__val">{active.name}</span>
      </div>
      <div className="decor-swatch-grid">
        {options.map((opt) => {
          const isSelected = active.id === opt.id
          return (
            <button
              key={opt.id}
              type="button"
              className={`decor-chip ${isSelected ? 'is-selected' : ''}`}
              aria-pressed={isSelected}
              title={opt.subtitle}
              onClick={() => onSelect(opt.id)}
            >
              <span
                className={`decor-chip__dot ${opt.hidden ? 'is-hidden-dot' : ''}`}
                style={{ backgroundColor: opt.swatch }}
                aria-hidden="true"
              />
              <span className="decor-chip__name">{opt.name}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function DecorEditorControls({ decorId }: { decorId: BuiltInDecorId }) {
  const decorFinish = useDecorStore((s) => s.decorFinish)
  const decorUpload = useDecorStore((s) => s.decorUpload)
  const uploads = useDecorStore((s) => s.uploads)
  const setDecorFinish = useDecorStore((s) => s.setDecorFinish)
  const clearDecorUpload = useDecorStore((s) => s.clearDecorUpload)
  const setActiveTab = useDecorStore((s) => s.setActiveTab)

  const tvUpload = decorUpload.tvWall ? uploads[decorUpload.tvWall] : undefined
  const artUpload = decorUpload.artwork ? uploads[decorUpload.artwork] : undefined

  if (decorId === 'tvWall') {
    return (
      <div className="decor-editor">
        {tvUpload && (
          <div className="decor-upload-pill">
            <img src={tvUpload.objectUrl} alt={tvUpload.name} className="decor-upload-pill__img" />
            <span className="decor-upload-pill__txt">已自定义电视墙贴图：{tvUpload.name}</span>
            <button
              type="button"
              className="btn btn--subtle"
              onClick={() => clearDecorUpload('tvWall')}
            >
              清除
            </button>
          </div>
        )}
        <DecorSwatchRow
          label="中区岩板 / 饰面板材质"
          options={TV_WALL_PANEL_OPTIONS}
          activeId={decorFinish.tvWallPanel}
          onSelect={(id) => {
            if (tvUpload) clearDecorUpload('tvWall')
            setDecorFinish({ tvWallPanel: id })
          }}
        />
        <DecorSwatchRow
          label="两侧竖向实木格栅"
          options={TV_WALL_SLAT_OPTIONS}
          activeId={decorFinish.tvWallSlats}
          onSelect={(id) => setDecorFinish({ tvWallSlats: id })}
        />
        <div className="decor-inline-bar">
          <button
            type="button"
            className={`switch-row ${decorFinish.tvWallLedOn ? 'is-on' : ''}`}
            aria-pressed={decorFinish.tvWallLedOn}
            onClick={() => setDecorFinish({ tvWallLedOn: !decorFinish.tvWallLedOn })}
          >
            <span>两侧嵌入式洗墙灯带</span>
            <span className="switch-track" aria-hidden="true">
              <span className="switch-thumb" />
            </span>
          </button>
          <button
            type="button"
            className="btn btn--subtle"
            onClick={() => setActiveTab('upload')}
          >
            <UploadIcon />
            <span>上传电视墙自定义图片</span>
          </button>
        </div>
      </div>
    )
  }

  if (decorId === 'curtain') {
    return (
      <div className="decor-editor">
        <DecorSwatchRow
          label="落地窗帘面料与开合"
          options={CURTAIN_OPTIONS}
          activeId={decorFinish.curtainStyle}
          onSelect={(id) => setDecorFinish({ curtainStyle: id })}
        />
      </div>
    )
  }

  if (decorId === 'rug') {
    return (
      <div className="decor-editor">
        <DecorSwatchRow
          label="客厅 / 主卧地毯花色"
          options={RUG_OPTIONS}
          activeId={decorFinish.rugStyle}
          onSelect={(id) => setDecorFinish({ rugStyle: id })}
        />
      </div>
    )
  }

  if (decorId === 'wardrobe') {
    return (
      <div className="decor-editor">
        <DecorSwatchRow
          label="全屋通顶衣柜与橱柜门板"
          options={WARDROBE_OPTIONS}
          activeId={decorFinish.wardrobeStyle}
          onSelect={(id) => setDecorFinish({ wardrobeStyle: id })}
        />
      </div>
    )
  }

  if (decorId === 'sideboard') {
    return (
      <div className="decor-editor">
        <DecorSwatchRow
          label="客厅悬浮水吧柜门板"
          options={SIDEBOARD_OPTIONS}
          activeId={decorFinish.sideboardStyle}
          onSelect={(id) => setDecorFinish({ sideboardStyle: id })}
        />
      </div>
    )
  }

  if (decorId === 'artwork') {
    const activeArt =
      ARTWORK_OPTIONS.find((a) => a.id === decorFinish.artworkStyle) ?? ARTWORK_OPTIONS[0]
    return (
      <div className="decor-editor">
        {artUpload && (
          <div className="decor-upload-pill">
            <img src={artUpload.objectUrl} alt={artUpload.name} className="decor-upload-pill__img" />
            <span className="decor-upload-pill__txt">已自定义装饰挂画：{artUpload.name}</span>
            <button
              type="button"
              className="btn btn--subtle"
              onClick={() => clearDecorUpload('artwork')}
            >
              清除
            </button>
          </div>
        )}
        <div className="decor-swatch-block">
          <div className="decor-swatch-block__head">
            <span>画廊装饰画主题</span>
            <span className="decor-swatch-block__val">{activeArt.name}</span>
          </div>
          <div className="decor-swatch-grid">
            {ARTWORK_OPTIONS.map((art) => {
              const isSelected = !artUpload && activeArt.id === art.id
              return (
                <button
                  key={art.id}
                  type="button"
                  className={`decor-chip ${isSelected ? 'is-selected' : ''}`}
                  aria-pressed={isSelected}
                  title={art.subtitle}
                  onClick={() => {
                    if (artUpload) clearDecorUpload('artwork')
                    setDecorFinish({ artworkStyle: art.id })
                  }}
                >
                  <span
                    className="decor-chip__dot"
                    style={{ backgroundColor: art.swatch }}
                    aria-hidden="true"
                  />
                  <span className="decor-chip__name">{art.name}</span>
                </button>
              )
            })}
          </div>
        </div>
        <button
          type="button"
          className="btn btn--subtle"
          onClick={() => setActiveTab('upload')}
        >
          <UploadIcon />
          <span>上传自定义照片作为装饰画</span>
        </button>
      </div>
    )
  }

  return null
}

/**
 * 实时建筑与软装参数卡片：
 * 无论点击哪个房间、墙地顶、家具、盆栽、电视墙、窗帘、地毯、衣柜、边柜、挂画还是顶灯，
 * 立即展示精准实体尺寸、面积损耗/实时坐标参数，并可就地编辑材质与状态。
 */
export function SpecCard() {
  const selected = useDecorStore((s) => s.selected)
  const surfaceMaterial = useDecorStore((s) => s.surfaceMaterial)
  const surfaceUpload = useDecorStore((s) => s.surfaceUpload)
  const furnitureChoice = useDecorStore((s) => s.furnitureChoice)
  const furnitureTransforms = useDecorStore((s) => s.furnitureTransforms)
  const customLighting = useDecorStore((s) => s.customLighting)
  const hiddenDecor = useDecorStore((s) => s.hiddenDecor)
  const roomOverrides = useDecorStore((s) => s.roomOverrides)
  const setSelected = useDecorStore((s) => s.setSelected)
  const enterVrAt = useDecorStore((s) => s.enterVrAt)
  const deleteFurniture = useDecorStore((s) => s.deleteFurniture)
  const deleteDecor = useDecorStore((s) => s.deleteDecor)
  const restoreDecor = useDecorStore((s) => s.restoreDecor)
  const updateRoomOverride = useDecorStore((s) => s.updateRoomOverride)
  const resetRoomOverride = useDecorStore((s) => s.resetRoomOverride)

  const [editingRoom, setEditingRoom] = useState(false)
  const [draftRoomName, setDraftRoomName] = useState('')
  const [draftRoomNote, setDraftRoomNote] = useState('')

  const activeRoomId =
    selected?.kind === 'surface' || selected?.kind === 'room' ? selected.roomId : undefined

  useEffect(() => {
    setEditingRoom(false)
  }, [activeRoomId, selected?.kind])

  if (!selected) {
    return (
      <section className="spec-card spec-card--overview" aria-label="全屋实测参数总览">
        <div className="spec-card__head">
          <div>
            <div className="spec-card__eyebrow">户型图实测 · 1:1 毫米级还原</div>
            <h2 className="spec-card__title">三室两厅两卫 · 建面约 {APARTMENT_AREA_SUMMARY.grossSqm}㎡</h2>
          </div>
        </div>
        <div className="spec-grid">
          <div className="spec-cell">
            <span className="spec-cell__label">套内净面积</span>
            <span className="spec-cell__val">{APARTMENT_AREA_SUMMARY.netSqm} ㎡</span>
          </div>
          <div className="spec-cell">
            <span className="spec-cell__label">估算得房率</span>
            <span className="spec-cell__val">约 {APARTMENT_AREA_SUMMARY.efficiencyPct}%</span>
          </div>
          <div className="spec-cell">
            <span className="spec-cell__label">总外廓尺度</span>
            <span className="spec-cell__val">
              {APARTMENT_DIMENSIONS.width}×{APARTMENT_DIMENSIONS.depth} m
            </span>
          </div>
          <div className="spec-cell">
            <span className="spec-cell__label">毛坯层高</span>
            <span className="spec-cell__val">{APARTMENT_DIMENSIONS.height.toFixed(2)} m</span>
          </div>
        </div>
        <p className="spec-card__note">
          按毛坯净高 2.90m 1:1 建模（含边吊局部 2.76m）。点击 3D 画面中任意房间地板、墙面、电视墙、盆栽、家具、窗帘、地毯或挂画，均可查看具体参数并实时编辑。
        </p>
      </section>
    )
  }

  // 1. 房间 / 墙地顶表面参数卡
  if (selected.kind === 'surface' || selected.kind === 'room') {
    const room = selected.roomId ? getRoomById(selected.roomId) : undefined
    const surfaceId: SurfaceId =
      selected.kind === 'surface' ? selected.id : room?.surface ?? 'floor'
    const activeMat = getMaterialOrFallback(surfaceMaterial[surfaceId], surfaceId)
    const hasUpload = Boolean(surfaceUpload[surfaceId])
    const surfaceEstimate = SURFACE_AREA_ESTIMATES[surfaceId]

    if (room) {
      const materialWithWaste = (room.areaSqm * 1.08).toFixed(1)
      const override = roomOverrides[room.id]
      const displayName = override?.customName || room.name
      const displayNote = override?.note || room.highlights

      const startEditRoom = () => {
        setDraftRoomName(override?.customName ?? room.name)
        setDraftRoomNote(override?.note ?? '')
        setEditingRoom(true)
      }

      const saveEditRoom = () => {
        const cleanName = draftRoomName.trim()
        updateRoomOverride(room.id, {
          customName: cleanName && cleanName !== room.name ? cleanName : '',
          note: draftRoomNote.trim(),
        })
        setEditingRoom(false)
      }

      return (
        <section className="spec-card" aria-label={`${displayName}实测参数`}>
          <div className="spec-card__head">
            <div>
              <div className="spec-card__eyebrow">
                房间参数 · {SURFACE_LABELS[surfaceId]}
              </div>
              <h2 className="spec-card__title">{displayName}</h2>
            </div>
            <div className="spec-card__actions">
              <button
                type="button"
                className="btn btn--subtle spec-vr-btn"
                onClick={startEditRoom}
                title="自定义房间名称、用途与装修备注（随方案保存）"
              >
                <EditIcon />
                <span>编辑</span>
              </button>
              <button
                type="button"
                className="btn btn--subtle spec-vr-btn"
                onClick={() => enterVrAt(room.vrBpX, room.vrBpZ, room.vrYaw)}
                title={`以人眼视角直接进入${displayName}`}
              >
                <VrEyeIcon />
                <span>VR</span>
              </button>
              <button
                type="button"
                className="spec-close-btn"
                onClick={() => setSelected(null)}
                aria-label="关闭参数卡"
              >
                <CloseIcon />
              </button>
            </div>
          </div>

          {editingRoom && (
            <div className="room-edit-box">
              <label className="room-edit-field">
                <span>自定义房间名称 / 用途</span>
                <input
                  type="text"
                  className="scheme-input"
                  value={draftRoomName}
                  maxLength={24}
                  placeholder={`例如：书房兼茶室（原：${room.name}）`}
                  onChange={(e) => setDraftRoomName(e.target.value)}
                />
              </label>
              <label className="room-edit-field">
                <span>装修备注 / 预算记录</span>
                <input
                  type="text"
                  className="scheme-input scheme-input--sub"
                  value={draftRoomNote}
                  maxLength={120}
                  placeholder="例如：通铺人字拼地板 + 满墙书柜"
                  onChange={(e) => setDraftRoomNote(e.target.value)}
                />
              </label>
              <div className="room-edit-actions">
                <button type="button" className="btn btn--primary" onClick={saveEditRoom}>
                  保存房间信息
                </button>
                {override && (
                  <button
                    type="button"
                    className="btn btn--subtle"
                    onClick={() => {
                      resetRoomOverride(room.id)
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

          <div className="spec-grid">
            <div className="spec-cell">
              <span className="spec-cell__label">套内净面积</span>
              <span className="spec-cell__val">{room.areaSqm.toFixed(1)} ㎡</span>
            </div>
            <div className="spec-cell">
              <span className="spec-cell__label">开间 × 进深</span>
              <span className="spec-cell__val">
                {room.widthM.toFixed(2)} × {room.depthM.toFixed(2)} m
              </span>
            </div>
            <div className="spec-cell">
              <span className="spec-cell__label">毛坯层高 / 周长</span>
              <span className="spec-cell__val">
                {room.heightM.toFixed(2)} m / {room.perimeterM.toFixed(1)} m
              </span>
            </div>
            <div className="spec-cell">
              <span className="spec-cell__label">主材含8%损耗</span>
              <span className="spec-cell__val">约 {materialWithWaste} ㎡</span>
            </div>
          </div>

          <div className="spec-meta-list">
            <div className="spec-meta-row">
              <span>朝向格局</span>
              <span>{room.orientation}</span>
            </div>
            <div className="spec-meta-row">
              <span>当前表面材质</span>
              <span>{hasUpload ? '自定义上传贴图' : activeMat.name}</span>
            </div>
          </div>
          <p className="spec-card__note">{displayNote}</p>
        </section>
      )
    }

    return (
      <section className="spec-card" aria-label={`${SURFACE_LABELS[surfaceId]}参数`}>
        <div className="spec-card__head">
          <div>
            <div className="spec-card__eyebrow">全屋硬装表面参数</div>
            <h2 className="spec-card__title">{SURFACE_LABELS[surfaceId]}</h2>
          </div>
          <button
            type="button"
            className="spec-close-btn"
            onClick={() => setSelected(null)}
            aria-label="关闭参数卡"
          >
            <CloseIcon />
          </button>
        </div>

        <div className="spec-grid">
          <div className="spec-cell spec-cell--wide">
            <span className="spec-cell__label">工程面积参考</span>
            <span className="spec-cell__val">{surfaceEstimate.area}</span>
          </div>
          <div className="spec-cell">
            <span className="spec-cell__label">当前材质</span>
            <span className="spec-cell__val">
              {hasUpload ? '自定义贴图' : activeMat.name}
            </span>
          </div>
          <div className="spec-cell">
            <span className="spec-cell__label">粗糙度 / 光泽</span>
            <span className="spec-cell__val">
              R {activeMat.roughness.toFixed(2)} · M {activeMat.metalness.toFixed(2)}
            </span>
          </div>
        </div>
        <p className="spec-card__note">{surfaceEstimate.note}</p>
      </section>
    )
  }

  // 2. 家具与盆栽绿植实时参数卡
  if (selected.kind === 'furniture') {
    const anchor = getAnchorById(selected.anchorId)
    if (!anchor) return null
    const asset = getFurnitureOrFallback(anchor.id, furnitureChoice[anchor.id])
    const transform = furnitureTransforms[anchor.id] ?? getDefaultFurnitureTransform(anchor.id)
    const bpX = transform.x + APARTMENT_DIMENSIONS.width / 2
    const bpZ = transform.z + APARTMENT_DIMENSIONS.depth / 2
    const deg = normalizeDegrees(transform.rotationY)
    const liveRoom = getRoomAtWorldPos(transform.x, transform.z)

    const liveDims = asset.baseDimensionsCm
      ? `${Math.round(asset.baseDimensionsCm[0] * transform.scale)} × ${Math.round(
          asset.baseDimensionsCm[1] * transform.scale
        )} × ${Math.round(asset.baseDimensionsCm[2] * transform.scale)} cm`
      : asset.dimensions

    return (
      <section className="spec-card" aria-label={`${anchor.label}具体参数`}>
        <div className="spec-card__head">
          <div>
            <div className="spec-card__eyebrow">
              {CATEGORY_LABELS[anchor.category]} · {liveRoom?.name ?? anchor.roomName}
            </div>
            <h2 className="spec-card__title">{asset.name}</h2>
          </div>
          <div className="spec-card__actions">
            <button
              type="button"
              className="btn btn--danger-subtle spec-vr-btn"
              onClick={() => deleteFurniture(anchor.id)}
              title="从房间中删除此元素（可随时恢复）"
            >
              <TrashIcon />
              <span>删除</span>
            </button>
            <button
              type="button"
              className="spec-close-btn"
              onClick={() => setSelected(null)}
              aria-label="关闭参数卡"
            >
              <CloseIcon />
            </button>
          </div>
        </div>

        <div className="spec-grid">
          <div className="spec-cell spec-cell--wide">
            <span className="spec-cell__label">实体尺寸（长 × 宽 × 高）</span>
            <span className="spec-cell__val">{liveDims}</span>
          </div>
          <div className="spec-cell">
            <span className="spec-cell__label">距西墙 / 距北墙</span>
            <span className="spec-cell__val">
              {bpX.toFixed(2)} m · {bpZ.toFixed(2)} m
            </span>
          </div>
          <div className="spec-cell">
            <span className="spec-cell__label">旋转朝向 / 比例</span>
            <span className="spec-cell__val">
              {deg}° · {Math.round(transform.scale * 100)}%
            </span>
          </div>
        </div>
        <p className="spec-card__note">{asset.subtitle}</p>
      </section>
    )
  }

  // 3. 电视墙 / 窗帘 / 地毯 / 衣柜 / 边柜 / 挂画 / 顶灯参数与实时编辑卡
  if (selected.kind === 'decor') {
    const spec = BUILTIN_DECOR_SPECS[selected.id]
    const isDeleted = Boolean(hiddenDecor[selected.id])
    return (
      <section className="spec-card spec-card--decor" aria-label={`${spec.name}参数与编辑`}>
        <div className="spec-card__head">
          <div>
            <div className="spec-card__eyebrow">可编辑软硬装 · {spec.roomName}</div>
            <h2 className="spec-card__title">{spec.name}</h2>
          </div>
          <div className="spec-card__actions">
            {isDeleted ? (
              <button
                type="button"
                className="btn btn--primary spec-vr-btn"
                onClick={() => restoreDecor(selected.id)}
              >
                <span>恢复显示</span>
              </button>
            ) : (
              <button
                type="button"
                className="btn btn--danger-subtle spec-vr-btn"
                onClick={() => deleteDecor(selected.id)}
                title={`删除${spec.name}（可随时恢复）`}
              >
                <TrashIcon />
                <span>删除</span>
              </button>
            )}
            <button
              type="button"
              className="spec-close-btn"
              onClick={() => setSelected(null)}
              aria-label="关闭参数卡"
            >
              <CloseIcon />
            </button>
          </div>
        </div>

        <div className="spec-grid">
          <div className="spec-cell spec-cell--wide">
            <span className="spec-cell__label">实测尺寸规格</span>
            <span className="spec-cell__val">{spec.dimensionsText}</span>
          </div>
          <div className="spec-cell spec-cell--wide">
            <span className="spec-cell__label">工程面积 / 用量</span>
            <span className="spec-cell__val">{spec.areaText}</span>
          </div>
          {selected.id === 'chandelier' ? (
            <>
              <div className="spec-cell">
                <span className="spec-cell__label">当前灯具款式</span>
                <span className="spec-cell__val">
                  {CEILING_STYLE_LABELS[customLighting.ceilingStyle]}
                </span>
              </div>
              <div className="spec-cell">
                <span className="spec-cell__label">色温 / 亮度</span>
                <span className="spec-cell__val">
                  {customLighting.kelvin}K · {Math.round(customLighting.interiorBrightness * 100)}%
                </span>
              </div>
            </>
          ) : (
            <div className="spec-cell spec-cell--wide">
              <span className="spec-cell__label">安装标高与做法</span>
              <span className="spec-cell__val">{spec.elevationText}</span>
            </div>
          )}
        </div>

        <p className="spec-card__note">{spec.structureDesc}</p>

        <DecorEditorControls decorId={selected.id} />
      </section>
    )
  }

  return null
}

/**
 * 面板收起时的轻量左下角参数条：即使全屏漫游或收起侧栏，点击房间/电视墙/软装也即时呈现具体参数
 */
export function FloatingSpecPill({
  dockOpen,
  onOpenDock,
}: {
  dockOpen: boolean
  onOpenDock: () => void
}) {
  const selected = useDecorStore((s) => s.selected)
  const viewMode = useDecorStore((s) => s.viewMode)
  const setSelected = useDecorStore((s) => s.setSelected)

  if (dockOpen || !selected || selected.kind === 'furniture' || viewMode === 'vr') {
    return null
  }

  let title = ''
  let summary = ''

  if (selected.kind === 'decor') {
    const spec = BUILTIN_DECOR_SPECS[selected.id]
    title = spec.name
    summary = `${spec.dimensionsText} · ${spec.areaText}`
  } else {
    const room = selected.roomId ? getRoomById(selected.roomId) : undefined
    if (room) {
      title = `${room.name}（${room.areaSqm}㎡）`
      summary = `${room.widthM.toFixed(2)}×${room.depthM.toFixed(2)}m · 毛坯层高 2.90m · ${room.orientation}`
    } else if (selected.kind === 'surface') {
      title = SURFACE_LABELS[selected.id]
      summary = SURFACE_AREA_ESTIMATES[selected.id].area
    }
  }

  if (!title) return null

  return (
    <div className="floating-spec-pill" role="status" aria-label="选中对象参数摘要">
      <div className="floating-spec-pill__info">
        <span className="floating-spec-pill__title">{title}</span>
        <span className="floating-spec-pill__meta">{summary}</span>
      </div>
      <button type="button" className="btn btn--primary" onClick={onOpenDock}>
        <span>编辑材质</span>
      </button>
      <button
        type="button"
        className="spec-close-btn"
        onClick={() => setSelected(null)}
        aria-label="关闭参数摘要"
      >
        <CloseIcon />
      </button>
    </div>
  )
}
