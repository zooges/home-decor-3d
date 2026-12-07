import { type TouchEvent, useEffect, useMemo, useRef, useState } from 'react'
import {
  RENDER_SERIES_FILTERS,
  type RenderSeriesId,
  STUDIO_RENDERS,
} from '../catalog/renders'
import { resolvePublicUrl } from '../scene/useOptionalGltf'
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon } from './Icons'

export function RenderGalleryModal({
  open,
  initialRenderId,
  onClose,
}: {
  open: boolean
  initialRenderId?: string
  onClose: () => void
}) {
  const [series, setSeries] = useState<'all' | RenderSeriesId>('all')
  const [activeId, setActiveId] = useState<string>(STUDIO_RENDERS[0].id)
  const [zoomed, setZoomed] = useState(false)
  const touchStartX = useRef<number | null>(null)

  useEffect(() => {
    if (!open) return
    setSeries('all')
    setZoomed(false)
    if (initialRenderId && STUDIO_RENDERS.some((r) => r.id === initialRenderId)) {
      setActiveId(initialRenderId)
    } else {
      setActiveId(STUDIO_RENDERS[0].id)
    }
  }, [open, initialRenderId])

  const filtered = useMemo(
    () => (series === 'all' ? STUDIO_RENDERS : STUDIO_RENDERS.filter((r) => r.series === series)),
    [series]
  )

  const currentIndex = useMemo(() => {
    const idx = filtered.findIndex((r) => r.id === activeId)
    return idx >= 0 ? idx : 0
  }, [filtered, activeId])

  const current = filtered[currentIndex] ?? filtered[0] ?? STUDIO_RENDERS[0]

  const goStep = (delta: number) => {
    if (filtered.length <= 1) return
    const nextIdx = (currentIndex + delta + filtered.length) % filtered.length
    setActiveId(filtered[nextIdx].id)
    setZoomed(false)
  }

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        goStep(-1)
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        goStep(1)
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [open, currentIndex, filtered, onClose])

  if (!open) return null

  const fullImageUrl = resolvePublicUrl(current.url)

  const handleTouchStart = (e: TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null
  }

  const handleTouchEnd = (e: TouchEvent) => {
    if (touchStartX.current === null || zoomed) return
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current
    const dx = endX - touchStartX.current
    touchStartX.current = null
    if (Math.abs(dx) > 48) {
      goStep(dx > 0 ? -1 : 1)
    }
  }

  return (
    <div
      className="render-modal"
      role="dialog"
      aria-modal="true"
      aria-label="实景渲染效果图画廊"
      onClick={onClose}
    >
      <div className="render-modal__dialog" onClick={(e) => e.stopPropagation()}>
        <header className="render-modal__head">
          <div className="render-modal__title-wrap">
            <h2 className="render-modal__title">实景渲染效果图</h2>
            <span className="render-modal__count">
              {currentIndex + 1} / {filtered.length}
            </span>
          </div>

          <div className="render-modal__filters" role="group" aria-label="渲染系列筛选">
            {RENDER_SERIES_FILTERS.map((f) => {
              const active = series === f.id
              return (
                <button
                  key={f.id}
                  type="button"
                  className={`render-filter-btn ${active ? 'is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => {
                    setSeries(f.id)
                    setZoomed(false)
                    const nextList =
                      f.id === 'all'
                        ? STUDIO_RENDERS
                        : STUDIO_RENDERS.filter((item) => item.series === f.id)
                    if (nextList.length > 0 && !nextList.some((item) => item.id === activeId)) {
                      setActiveId(nextList[0].id)
                    }
                  }}
                >
                  {f.label}
                </button>
              )
            })}
          </div>

          <div className="render-modal__head-actions">
            <a
              href={fullImageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="render-modal__open-raw"
              title="在新标签页查看高清原图"
            >
              高清原图
            </a>
            <button
              type="button"
              className="render-modal__close"
              onClick={onClose}
              aria-label="关闭效果图画廊"
            >
              <CloseIcon />
            </button>
          </div>
        </header>

        <div
          className={`render-modal__stage ${zoomed ? 'is-zoomed' : ''}`}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          {filtered.length > 1 && (
            <button
              type="button"
              className="render-modal__nav render-modal__nav--prev"
              onClick={() => goStep(-1)}
              aria-label="上一张渲染图"
            >
              <ChevronLeftIcon />
            </button>
          )}

          <div className="render-modal__img-wrap" onClick={() => setZoomed((z) => !z)}>
            <img
              key={current.id}
              src={fullImageUrl}
              alt={current.title}
              className="render-modal__img"
              title={zoomed ? '点击还原适配视图' : '点击放大查看细节'}
            />
          </div>

          {filtered.length > 1 && (
            <button
              type="button"
              className="render-modal__nav render-modal__nav--next"
              onClick={() => goStep(1)}
              aria-label="下一张渲染图"
            >
              <ChevronRightIcon />
            </button>
          )}
        </div>

        <footer className="render-modal__foot">
          <div className="render-modal__caption">
            <div className="render-modal__caption-top">
              <span className="render-modal__badge">{current.seriesLabel}</span>
              <strong className="render-modal__name">{current.title}</strong>
              <span className="render-modal__meta">{current.meta}</span>
            </div>
            <p className="render-modal__subtitle">{current.subtitle}</p>
          </div>

          <div className="render-modal__thumbs" role="list" aria-label="渲染图缩略列表">
            {filtered.map((item) => {
              const isAct = item.id === current.id
              return (
                <button
                  key={item.id}
                  type="button"
                  role="listitem"
                  className={`render-thumb ${isAct ? 'is-active' : ''}`}
                  aria-pressed={isAct}
                  onClick={() => {
                    setActiveId(item.id)
                    setZoomed(false)
                  }}
                >
                  <img
                    src={resolvePublicUrl(item.thumbUrl)}
                    alt={item.title}
                    className="render-thumb__img"
                  />
                  <span className="render-thumb__label">{item.title}</span>
                </button>
              )
            })}
          </div>
        </footer>
      </div>
    </div>
  )
}
