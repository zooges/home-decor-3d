import { useDecorStore } from '../store/useDecorStore'

export function HintBar() {
  const viewMode = useDecorStore((s) => s.viewMode)
  const selected = useDecorStore((s) => s.selected)

  // VR 漫游或选中家具弹出快捷栏时自动隐藏底部提示，避免任何遮挡重叠
  if (viewMode === 'vr' || selected?.kind === 'furniture') {
    return null
  }

  return (
    <div className="hint-bar" aria-label="操作提示">
      <span className="hint-chip">
        <span className="hint-chip__key">拖拽画面</span>
        <span>旋转视角</span>
      </span>
      <span className="hint-chip">
        <span className="hint-chip__key">点击家具</span>
        <span>直接拖动移位与旋转</span>
      </span>
      <span className="hint-chip">
        <span className="hint-chip__key">VR 漫游</span>
        <span>进屋自由走动</span>
      </span>
    </div>
  )
}
