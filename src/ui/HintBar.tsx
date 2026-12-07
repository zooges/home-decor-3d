import { useDecorStore } from '../store/useDecorStore'

export function HintBar() {
  const viewMode = useDecorStore((s) => s.viewMode)
  const selected = useDecorStore((s) => s.selected)

  if (viewMode === 'vr' || selected?.kind === 'furniture') {
    return null
  }

  return (
    <div className="hint-bar" aria-label="快捷操作提示">
      <span className="hint-chip">
        <span className="hint-chip__key">直接点击房间/房门/家具</span>
        <span>即可换材、拖移、缩放或删除</span>
      </span>
    </div>
  )
}
