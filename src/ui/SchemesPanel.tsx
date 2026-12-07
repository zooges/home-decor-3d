import { type FormEvent, useState } from 'react'
import { APARTMENT_AREA_SUMMARY, APARTMENT_DIMENSIONS } from '../catalog/floorPlan'
import { BUILTIN_SCHEMES } from '../catalog/presets'
import { STUDIO_RENDERS } from '../catalog/renders'
import { resolvePublicUrl } from '../scene/useOptionalGltf'
import { useDecorStore } from '../store/useDecorStore'
import { copyTextToClipboard } from '../utils/shareState'
import {
  BookmarkIcon,
  CheckIcon,
  ImageFrameIcon,
  ResetIcon,
  ShareIcon,
  TrashIcon,
} from './Icons'

function formatTime(ts: number): string {
  const d = new Date(ts)
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  return `${mm}-${dd} ${hh}:${min}`
}

export function SchemesPanel({
  onOpenRenders,
}: {
  onOpenRenders: (renderId?: string) => void
}) {
  const savedSchemes = useDecorStore((s) => s.savedSchemes)
  const activeSchemeId = useDecorStore((s) => s.activeSchemeId)
  const applyScheme = useDecorStore((s) => s.applyScheme)
  const saveCurrentAsScheme = useDecorStore((s) => s.saveCurrentAsScheme)
  const updateSavedScheme = useDecorStore((s) => s.updateSavedScheme)
  const deleteSavedScheme = useDecorStore((s) => s.deleteSavedScheme)
  const buildShareUrl = useDecorStore((s) => s.buildShareUrl)
  const showToast = useDecorStore((s) => s.showToast)
  const resetAll = useDecorStore((s) => s.resetAll)

  const [nameInput, setNameInput] = useState('')
  const [noteInput, setNoteInput] = useState('')

  const allSchemes = [...BUILTIN_SCHEMES, ...savedSchemes]
  const activeScheme = allSchemes.find((s) => s.id === activeSchemeId)
  const activeIsUserScheme = Boolean(activeScheme && !activeScheme.isBuiltIn)

  const handleSaveNew = (e: FormEvent) => {
    e.preventDefault()
    saveCurrentAsScheme(nameInput, noteInput)
    setNameInput('')
    setNoteInput('')
  }

  const handleShareScheme = async (schemeId: string) => {
    applyScheme(schemeId)
    const { url } = buildShareUrl()
    const ok = await copyTextToClipboard(url)
    if (ok) {
      showToast('已复制该配置方案的分享链接', 'success')
    }
  }

  return (
    <div className="dock__section">
      {/* 最新 Cycles 实景渲染效果图入口 */}
      <div className="render-showcase">
        <div className="section-head">
          <h2 className="section-head__title">最新实景渲染效果图</h2>
          <button
            type="button"
            className="render-showcase__all-btn"
            onClick={() => onOpenRenders()}
          >
            <ImageFrameIcon />
            <span>全屏查看 {STUDIO_RENDERS.length} 张</span>
          </button>
        </div>
        <div className="render-showcase__grid">
          {STUDIO_RENDERS.slice(0, 4).map((item, idx) => (
            <button
              key={item.id}
              type="button"
              className={`render-showcase__card ${idx === 0 ? 'render-showcase__card--hero' : ''}`}
              onClick={() => onOpenRenders(item.id)}
              title={`查看大图：${item.title}`}
            >
              <img
                src={resolvePublicUrl(item.thumbUrl)}
                alt={item.title}
                className="render-showcase__img"
              />
              <span className="render-showcase__overlay">
                <span className="render-showcase__tag">{item.seriesLabel}</span>
                <span className="render-showcase__name">{item.title}</span>
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* 内置 4 套一键效果与毛坯对比（置顶，点击即刻切换） */}
      <div className="section-head">
        <h2 className="section-head__title">一键切换示范方案</h2>
        <span className="section-head__meta">点击即刻应用</span>
      </div>

      <div className="scheme-list">
        {BUILTIN_SCHEMES.map((item) => {
          const active = activeSchemeId === item.id
          return (
            <div key={item.id} className={`scheme-card ${active ? 'is-selected' : ''}`}>
              <button
                type="button"
                className="scheme-card__main"
                aria-pressed={active}
                onClick={() => applyScheme(item.id)}
              >
                <span
                  className="scheme-card__dot"
                  style={{ backgroundColor: item.accentColor }}
                  aria-hidden="true"
                />
                <span className="scheme-card__info">
                  <span className="scheme-card__top">
                    <span className="scheme-card__name">{item.name}</span>
                    {active && (
                      <span className="scheme-card__active-tag">
                        <CheckIcon /> 当前
                      </span>
                    )}
                  </span>
                  <span className="scheme-card__desc">{item.description}</span>
                </span>
              </button>
            </div>
          )
        })}
      </div>

      {/* 保存当前房间配置 */}
      <form className="scheme-save-box" onSubmit={handleSaveNew}>
        <div className="section-head">
          <h2 className="section-head__title">保存我的装修配置</h2>
          <span className="section-head__meta">随时切换对比</span>
        </div>
        <input
          type="text"
          className="scheme-input"
          placeholder="输入配置名称，如：方案A · 奶油木纹砖"
          value={nameInput}
          maxLength={28}
          onChange={(e) => setNameInput(e.target.value)}
        />
        <input
          type="text"
          className="scheme-input scheme-input--sub"
          placeholder="可选备注（如：85寸滑轮电视 + 柔光砖）"
          value={noteInput}
          maxLength={80}
          onChange={(e) => setNoteInput(e.target.value)}
        />
        <div className="scheme-save-actions">
          <button type="submit" className="btn btn--primary scheme-save-btn">
            <BookmarkIcon />
            <span>另存为新配置</span>
          </button>
          {activeIsUserScheme && activeScheme && (
            <button
              type="button"
              className="btn"
              onClick={() => updateSavedScheme(activeScheme.id)}
            >
              <span>覆盖更新</span>
            </button>
          )}
        </div>
      </form>

      {savedSchemes.length > 0 && (
        <>
          <div className="section-head">
            <h2 className="section-head__title">我保存的配置（{savedSchemes.length}）</h2>
            <span className="section-head__meta">点击切换展示</span>
          </div>
          <div className="scheme-list">
            {savedSchemes.map((item) => {
              const active = activeSchemeId === item.id
              return (
                <div key={item.id} className={`scheme-card ${active ? 'is-selected' : ''}`}>
                  <button
                    type="button"
                    className="scheme-card__main"
                    aria-pressed={active}
                    onClick={() => applyScheme(item.id)}
                  >
                    <span
                      className="scheme-card__dot"
                      style={{ backgroundColor: item.accentColor }}
                      aria-hidden="true"
                    />
                    <span className="scheme-card__info">
                      <span className="scheme-card__top">
                        <span className="scheme-card__name">{item.name}</span>
                        {active && (
                          <span className="scheme-card__active-tag">
                            <CheckIcon /> 当前
                          </span>
                        )}
                      </span>
                      <span className="scheme-card__desc">
                        {item.description || `保存于 ${formatTime(item.updatedAt)}`}
                      </span>
                    </span>
                  </button>
                  <div className="scheme-card__tools">
                    <button
                      type="button"
                      className="scheme-tool-btn"
                      title="复制分享链接"
                      aria-label={`分享${item.name}`}
                      onClick={() => void handleShareScheme(item.id)}
                    >
                      <ShareIcon />
                    </button>
                    <button
                      type="button"
                      className="scheme-tool-btn scheme-tool-btn--danger"
                      title="删除此方案"
                      aria-label={`删除${item.name}`}
                      onClick={() => deleteSavedScheme(item.id)}
                    >
                      <TrashIcon />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </>
      )}

      {/* 户型实测尺寸摘要与一键恢复默认 */}
      <div className="house-summary-card">
        <div className="house-summary-card__row">
          <span>建面约 {APARTMENT_AREA_SUMMARY.grossSqm}㎡ · 套内 {APARTMENT_AREA_SUMMARY.netSqm}㎡</span>
          <span>层高 {APARTMENT_DIMENSIONS.height.toFixed(2)}m</span>
        </div>
        <div className="house-summary-card__row house-summary-card__row--sub">
          <span>外廓 {APARTMENT_DIMENSIONS.width} × {APARTMENT_DIMENSIONS.depth} m · 得房率 {APARTMENT_AREA_SUMMARY.efficiencyPct}%</span>
          <button type="button" className="btn btn--subtle" onClick={() => resetAll()}>
            <ResetIcon />
            <span>恢复默认</span>
          </button>
        </div>
      </div>
    </div>
  )
}
