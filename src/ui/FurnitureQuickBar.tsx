import { getAnchorById } from '../catalog/anchors'
import { getDefaultFurnitureTransform, useDecorStore } from '../store/useDecorStore'
import { CloseIcon, MoveIcon, ResetIcon, RotateIcon, RotateLeftIcon, TrashIcon } from './Icons'

/**
 * 选中任意家具后底部出现的极简快捷条：
 * 直接按住拖动位置，一键旋转、缩放、复位、删除
 */
export function FurnitureQuickBar({
  dockOpen,
}: {
  dockOpen: boolean
  onOpenDock?: () => void
}) {
  const selected = useDecorStore((s) => s.selected)
  const viewMode = useDecorStore((s) => s.viewMode)
  const customTransform = useDecorStore((s) =>
    selected?.kind === 'furniture' ? s.furnitureTransforms[selected.anchorId] : undefined
  )
  const draggingFurnitureId = useDecorStore((s) => s.draggingFurnitureId)

  const setFurnitureTransform = useDecorStore((s) => s.setFurnitureTransform)
  const resetFurnitureTransform = useDecorStore((s) => s.resetFurnitureTransform)
  const deleteFurniture = useDecorStore((s) => s.deleteFurniture)
  const setSelected = useDecorStore((s) => s.setSelected)

  if (selected?.kind !== 'furniture') return null
  const anchor = getAnchorById(selected.anchorId)
  if (!anchor) return null

  const transform = customTransform ?? getDefaultFurnitureTransform(anchor.id)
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
        <span className="quick-bar__tip">{isDragging ? '正在拖移…' : '按住直接拖动'}</span>
      </div>

      <div className="quick-bar__sep" aria-hidden="true" />

      <div className="quick-bar__actions">
        <button type="button" className="quick-btn" onClick={() => rotateBy(-45)} title="左转 45°">
          <RotateLeftIcon />
          <span>左转</span>
        </button>
        <button type="button" className="quick-btn" onClick={() => rotateBy(45)} title="右转 45°">
          <RotateIcon />
          <span>右转</span>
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
        >
          +
        </button>
      </div>

      <div className="quick-bar__sep" aria-hidden="true" />

      <div className="quick-bar__actions">
        <button
          type="button"
          className="quick-btn"
          disabled={!customTransform}
          onClick={() => resetFurnitureTransform(anchor.id)}
          title="恢复默认摆位"
        >
          <ResetIcon />
          <span>复位</span>
        </button>
        <button
          type="button"
          className="quick-btn quick-btn--danger"
          onClick={() => deleteFurniture(anchor.id)}
          title="删除此元素"
        >
          <TrashIcon />
          <span>删除</span>
        </button>
        <button
          type="button"
          className="quick-btn quick-btn--close"
          onClick={() => setSelected(null)}
          aria-label="取消选中"
        >
          <CloseIcon />
        </button>
      </div>
    </div>
  )
}
