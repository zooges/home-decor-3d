import { BUILTIN_SCHEMES } from '../catalog/presets'
import { STUDIO_RENDERS } from '../catalog/renders'
import { useDecorStore } from '../store/useDecorStore'
import type { CameraPresetId } from '../types/decor'
import { copyTextToClipboard } from '../utils/shareState'
import {
  BookmarkIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CubeIcon,
  ImageFrameIcon,
  PanelIcon,
  ShareIcon,
  VrEyeIcon,
} from './Icons'

const QUICK_VIEWS: Array<{ id: CameraPresetId; label: string }> = [
  { id: 'living', label: '客厅' },
  { id: 'kitchen', label: '厨房' },
  { id: 'balcony', label: '阳台' },
  { id: 'master', label: '主卧' },
  { id: 'bedrooms', label: '次卧' },
  { id: 'top', label: '平面图' },
]

export function TopBar({
  dockOpen,
  onToggleDock,
  onOpenSchemes,
  onOpenRenders,
}: {
  dockOpen: boolean
  onToggleDock: () => void
  onOpenSchemes: () => void
  onOpenRenders: () => void
}) {
  const viewMode = useDecorStore((s) => s.viewMode)
  const setViewMode = useDecorStore((s) => s.setViewMode)
  const cameraPreset = useDecorStore((s) => s.cameraPreset)
  const triggerCameraPreset = useDecorStore((s) => s.triggerCameraPreset)
  const wallMode = useDecorStore((s) => s.wallMode)
  const setWallMode = useDecorStore((s) => s.setWallMode)
  const savedSchemes = useDecorStore((s) => s.savedSchemes)
  const activeSchemeId = useDecorStore((s) => s.activeSchemeId)
  const cycleScheme = useDecorStore((s) => s.cycleScheme)
  const buildShareUrl = useDecorStore((s) => s.buildShareUrl)
  const showToast = useDecorStore((s) => s.showToast)

  const allSchemes = [...BUILTIN_SCHEMES, ...savedSchemes]
  const activeScheme = allSchemes.find((s) => s.id === activeSchemeId)

  const handleToggleVr = () => {
    if (viewMode === 'vr') {
      setViewMode('orbit')
      showToast('已退出 VR 漫游，返回自由视角', 'info')
    } else {
      setViewMode('vr')
      showToast('已进入 VR 漫游：点地板走动，拖拽环顾四周', 'success')
    }
  }

  const handleShare = async () => {
    const { url, hasLocalSessionAssets } = buildShareUrl()
    const copied = await copyTextToClipboard(url)
    if (copied) {
      showToast(
        hasLocalSessionAssets
          ? '已复制方案链接（注：本地上传图片/模型仅本机有效）'
          : '已复制当前方案链接，发给家人打开即可查看',
        hasLocalSessionAssets ? 'warning' : 'success'
      )
    } else {
      showToast('方案链接已写入地址栏，复制网址即可分享', 'info')
    }
  }

  return (
    <header className="top-bar">
      <div className="top-bar__group top-bar__group--primary">
        <div className="brand-pill" title="建筑面积约 136㎡ · 套内净面积 101.2㎡ · 毛坯层高 2.90m">
          <span className="brand-pill__mark">
            <CubeIcon />
          </span>
          <h1 className="brand-pill__title">栖室</h1>
          <span className="brand-pill__sub">136㎡</span>
        </div>

        <div className="scheme-pill" role="group" aria-label="快速切换方案">
          <button
            type="button"
            className="scheme-pill__arrow"
            onClick={() => cycleScheme(-1)}
            aria-label="上一套方案"
            title="上一套方案"
          >
            <ChevronLeftIcon />
          </button>
          <button
            type="button"
            className="scheme-pill__main"
            onClick={onOpenSchemes}
            title="点击管理或保存装修方案"
          >
            <BookmarkIcon />
            <span className="scheme-pill__name">
              {activeScheme ? activeScheme.name : '自定义方案'}
            </span>
          </button>
          <button
            type="button"
            className="scheme-pill__arrow"
            onClick={() => cycleScheme(1)}
            aria-label="下一套方案"
            title="下一套方案"
          >
            <ChevronRightIcon />
          </button>
        </div>

        <button
          type="button"
          className={`btn btn--vr ${viewMode === 'vr' ? 'is-active' : ''}`}
          onClick={handleToggleVr}
          aria-pressed={viewMode === 'vr'}
          title="以真实人眼视角进屋漫游"
        >
          <VrEyeIcon />
          <span className="btn__label-vr">{viewMode === 'vr' ? '退出 VR' : 'VR 漫游'}</span>
        </button>
      </div>

      <div className="top-bar__group top-bar__group--views">
        <nav className="segmented" aria-label="房间视角切换">
          {QUICK_VIEWS.map((view) => {
            const active = viewMode === 'orbit' && cameraPreset === view.id
            return (
              <button
                key={view.id}
                type="button"
                className={`segmented__btn ${active ? 'is-active' : ''}`}
                onClick={() => triggerCameraPreset(view.id)}
                aria-pressed={active}
              >
                {view.label}
              </button>
            )
          })}
        </nav>

        {viewMode === 'orbit' && (
          <button
            type="button"
            className={`btn btn--cutaway ${wallMode === 'cutaway' ? 'is-toggled' : ''}`}
            onClick={() => setWallMode(wallMode === 'full' ? 'cutaway' : 'full')}
            aria-pressed={wallMode === 'cutaway'}
            title="切换 2.9m 全高墙面或 1.38m 矮墙剖视"
          >
            <span>{wallMode === 'cutaway' ? '恢复全高' : '剖视'}</span>
          </button>
        )}
      </div>

      <div className="top-bar__group top-bar__group--actions">
        <button
          type="button"
          className="btn btn--renders"
          onClick={onOpenRenders}
          title="查看最新 Cycles 实景渲染效果图（5 张）"
          aria-label="查看实景渲染效果图"
        >
          <ImageFrameIcon />
          <span className="hide-xs">效果图</span>
          <span className="btn__count-badge">{STUDIO_RENDERS.length}</span>
        </button>

        <button
          type="button"
          className="btn btn--primary"
          onClick={() => void handleShare()}
          title="复制当前装修方案的分享链接"
        >
          <ShareIcon />
          <span className="hide-xs">分享</span>
        </button>

        <button
          type="button"
          className="btn btn--dock-toggle"
          onClick={onToggleDock}
          aria-expanded={dockOpen}
          aria-controls="studio-dock"
        >
          <PanelIcon />
          <span>{dockOpen ? '收起' : '装修'}</span>
        </button>
      </div>
    </header>
  )
}
