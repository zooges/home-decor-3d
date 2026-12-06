import { type FormEvent, useState } from 'react'
import { BUILTIN_SCHEMES } from '../catalog/presets'
import { useDecorStore } from '../store/useDecorStore'
import { copyTextToClipboard } from '../utils/shareState'
import {
  BookmarkIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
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

export function SchemesPanel() {
  const savedSchemes = useDecorStore((s) => s.savedSchemes)
  const activeSchemeId = useDecorStore((s) => s.activeSchemeId)
  const applyScheme = useDecorStore((s) => s.applyScheme)
  const saveCurrentAsScheme = useDecorStore((s) => s.saveCurrentAsScheme)
  const updateSavedScheme = useDecorStore((s) => s.updateSavedScheme)
  const deleteSavedScheme = useDecorStore((s) => s.deleteSavedScheme)
  const cycleScheme = useDecorStore((s) => s.cycleScheme)
  const buildShareUrl = useDecorStore((s) => s.buildShareUrl)
  const showToast = useDecorStore((s) => s.showToast)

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
      showToast('已复制该配置方案的公网分享链接', 'success')
    }
  }

  return (
    <div className="dock__section">
      {/* 快速切换展示栏 */}
      <div className="scheme-showcase-bar" aria-label="方案一键轮播展示">
        <button
          type="button"
          className="scheme-step-btn"
          onClick={() => cycleScheme(-1)}
          aria-label="切换上一套配置"
          title="上一套配置"
        >
          <ChevronLeftIcon />
        </button>
        <div className="scheme-showcase-bar__center">
          <span className="scheme-showcase-bar__eyebrow">当前展示配置</span>
          <span className="scheme-showcase-bar__name">
            {activeScheme ? activeScheme.name : '自定义编辑中'}
          </span>
        </div>
        <button
          type="button"
          className="scheme-step-btn"
          onClick={() => cycleScheme(1)}
          aria-label="切换下一套配置"
          title="下一套配置"
        >
          <ChevronRightIcon />
        </button>
      </div>

      {/* 保存当前房间配置表单 */}
      <form className="scheme-save-box" onSubmit={handleSaveNew}>
        <div className="section-head">
          <h2 className="section-head__title">保存当前全屋配置</h2>
          <span className="section-head__meta">含材质/家具/删除/房间备注</span>
        </div>
        <input
          type="text"
          className="scheme-input"
          placeholder="配置名称，如：方案A · 餐桌沙发后方案"
          value={nameInput}
          maxLength={28}
          onChange={(e) => setNameInput(e.target.value)}
        />
        <input
          type="text"
          className="scheme-input scheme-input--sub"
          placeholder="可选备注（如：预算 25 万 / 奶油极简）"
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
              title={`将当前修改覆盖更新至「${activeScheme.name}」`}
            >
              <span>覆盖更新</span>
            </button>
          )}
        </div>
      </form>

      {/* 用户已保存的配置列表 */}
      <div className="section-head">
        <h2 className="section-head__title">我保存的配置（{savedSchemes.length}）</h2>
        <span className="section-head__meta">点击即刻展示</span>
      </div>

      {savedSchemes.length === 0 ? (
        <div className="scheme-empty">
          编辑任意房间材质、删除或摆放家具后，点击上方「另存为新配置」即可保存多套方案，方便快速切换向家人或设计师展示。
        </div>
      ) : (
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
                          <CheckIcon /> 展示中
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
                    title="复制该配置的公网分享链接"
                    aria-label={`分享${item.name}`}
                    onClick={() => void handleShareScheme(item.id)}
                  >
                    <ShareIcon />
                  </button>
                  <button
                    type="button"
                    className="scheme-tool-btn scheme-tool-btn--danger"
                    title="删除此保存配置"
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
      )}

      {/* 内置 3 套经典对比方案（含毛坯 2.9m 裸房一键前后对比） */}
      <div className="section-head">
        <h2 className="section-head__title">内置示范与毛坯对比</h2>
        <span className="section-head__meta">一键前后切换</span>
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
                        <CheckIcon /> 展示中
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
    </div>
  )
}
