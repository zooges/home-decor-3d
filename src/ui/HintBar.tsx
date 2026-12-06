export function HintBar() {
  return (
    <div className="hint-bar" aria-label="视图快捷键说明">
      <span className="hint-chip">
        <span className="hint-chip__key">左键拖拽</span>
        <span>旋转</span>
      </span>
      <span className="hint-chip">
        <span className="hint-chip__key">滚轮</span>
        <span>缩放</span>
      </span>
      <span className="hint-chip">
        <span className="hint-chip__key">W / E</span>
        <span>移动 / 旋转家具</span>
      </span>
      <span className="hint-chip">
        <span className="hint-chip__key">R</span>
        <span>复位视角</span>
      </span>
    </div>
  )
}
