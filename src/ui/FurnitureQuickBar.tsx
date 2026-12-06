import { getAnchorById } from '../catalog/anchors'
import { getDefaultFurnitureTransform, useDecorStore } from '../store/useDecorStore'
import { CloseIcon, MoveIcon, ResetIcon, RotateIcon, RotateLeftIcon, TrashIcon } from './Icons'

function normalizeDegrees(radians: number): number {
  const deg = Math.round(((radians * 180) / Math.PI) % 360)
  return deg < 0 ? deg + 360 : deg
}

/**
 * 选中任意家具后浮现的极简底部快捷条：
 * 提示「直接按住拖动移位」，一键 45°/90° 旋转、自由旋转环、缩放、换款式、贴图与复位
 */
export function FurnitureQuickBar({
  dockOpen,
  onOpenDock,
}: {
  dockOpen: boolean
  onOpenDock: () => void
}) {
  const selected = useDecorStore((s) => s.selected)
  const viewMode = useDecorStore((s) => s.viewMode)
  const customTransform = useDecorStore((s) =>
    selected?.kind === 'furniture' ? s.furnitureTransforms[selected.anchorId] : undefined
  )
  const transformMode = useDecorStore((s) => s.transformMode)
  const draggingFurnitureId = useDecorStore((s) => s.draggingFurnitureId)

  const setFurnitureTransform = useDecorStore((s) => s.setFurnitureTransform)
  const resetFurnitureTransform = useDecorStore((s) => s.resetFurnitureTransform)
  const deleteFurniture = useDecorStore((s) => s.deleteFurniture)
  const setTransformMode = useDecorStore((s) => s.setTransformMode)
  const setActiveTab = useDecorStore((s) => s.setActiveTab)
  const setSelected = useDecorStore((s) => s.setSelected)

  if (selected?.kind !== 'furniture') return null
  const anchor = getAnchorById(selected.anchorId)
  if (!anchor) return null

  const transform = customTransform ?? getDefaultFurnitureTransform(anchor.id)
  const deg = normalizeDegrees(transform.rotationY)
  const isDragging = draggingFurnitureId === anchor.id

  const rotateBy = (deltaDeg: number) => {
    setFurnitureTransform(anchor.id, {
      rotationY: transform.rotationY + (deltaDeg * Math.PI) / 180,
    })
  }

  const scaleBy = (delta: number) => {
    setFurnitureTransform(anchor.id, {
      scale: Math.round((transform.scale + delta) * 100) / 100,
    })
  }

  return (
    <div
      className={`quick-bar ${viewMode === 'vr' ? 'quick-bar--vr' : ''} ${dockOpen ? 'quick-bar--dock-open' : ''}`}
      role="toolbar"
      aria-label={`${anchor.label}快捷操作栏`}
    >
      <div className="quick-bar__title">
        <MoveIcon />
        <span className="quick-bar__name">{anchor.label}</span>
        <span className="quick-bar__tip">
          {isDragging ? '正在拖动移位…' : '按住直接拖动移位'}
        </span>
      </div>

      <div className="quick-bar__sep" aria-hidden="true" />

      <div className="quick-bar__actions">
        <button
          type="button"
          className="quick-btn"
          onClick={() => rotateBy(-45)}
          title="逆时针旋转 45°"
        >
          <RotateLeftIcon />
          <span>左转45°</span>
        </button>

        <button
          type="button"
          className="quick-btn"
          onClick={() => rotateBy(45)}
          title="顺时针旋转 45°"
        >
          <RotateIcon />
          <span>右转45°</span>
        </button>

        <button
          type="button"
          className="quick-btn"
          onClick={() => rotateBy(90)}
          title={`当前朝向 ${deg}°，点击旋转 90°`}
        >
          <span>转90°</span>
        </button>

        <button
          type="button"
          className={`quick-btn ${transformMode === 'rotate' ? 'is-active' : ''}`}
          aria-pressed={transformMode === 'rotate'}
          onClick={() => setTransformMode(transformMode === 'rotate' ? 'off' : 'rotate')}
          title="显示 3D 旋转圆环自由微调角度"
        >
          <span>自由转</span>
        </button>
      </div>

      <div className="quick-bar__sep" aria-hidden="true" />

      <div className="quick-bar__actions">
        <button
          type="button"
          className="quick-btn quick-btn--icon"
          disabled={transform.scale <= 0.61}
          onClick={() => scaleBy(-0.1)}
          aria-label="缩小家具"
          title="缩小 10%"
        >
          −
        </button>
        <span className="quick-bar__scale">{Math.round(transform.scale * 100)}%</span>
        <button
          type="button"
          className="quick-btn quick-btn--icon"
          disabled={transform.scale >= 1.49}
          onClick={() => scaleBy(0.1)}
          aria-label="放大家具"
          title="放大 10%"
        >
          +
        </button>
      </div>

      <div className="quick-bar__sep" aria-hidden="true" />

      <div className="quick-bar__actions">
        <button
          type="button"
          className="quick-btn"
          onClick={() => {
            setActiveTab('furniture')
            onOpenDock()
          }}
        >
          <span>换款式</span>
        </button>

        <button
          type="button"
          className="quick-btn"
          onClick={() => {
            setActiveTab('upload')
            onOpenDock()
          }}
        >
          <span>贴图</span>
        </button>

        <button
          type="button"
          className="quick-btn"
          disabled={!customTransform}
          onClick={() => resetFurnitureTransform(anchor.id)}
          title="恢复默认位置与角度"
        >
          <ResetIcon />
          <span>复位</span>
        </button>

        <button
          type="button"
          className="quick-btn quick-btn--danger"
          onClick={() => deleteFurniture(anchor.id)}
          title="从房间中删除此元素（可在面板随时恢复）"
        >
          <TrashIcon />
          <span>删除</span>
        </button>

        <button
          type="button"
          className="quick-btn quick-btn--close"
          onClick={() => setSelected(null)}
          aria-label="取消选中家具"
          title="关闭快捷栏 (Esc)"
        >
          <CloseIcon />
        </button>
      </div>
    </div>
  )
}
