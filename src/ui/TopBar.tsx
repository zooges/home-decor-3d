import { BUILTIN_SCHEMES } from '../catalog/presets'
import { useDecorStore } from '../store/useDecorStore'
import type { CameraLensId, CameraPresetId } from '../types/decor'
import { copyTextToClipboard } from '../utils/shareState'
import {
  BookmarkIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CubeIcon,
  PanelIcon,
  ResetIcon,
  ShareIcon,
  VrEyeIcon,
} from './Icons'

const QUICK_VIEWS: Array<{ id: CameraPresetId; label: string }> = [
  { id: 'living', label: '客餐厅' },
  { id: 'southView', label: '大横厅' },
  { id: 'kitchen', label: '厨房' },
  { id: 'balcony', label: '阳台' },
  { id: 'master', label: '主卧' },
  { id: 'bedrooms', label: '次卧' },
  { id: 'overview', label: '鸟瞰' },
  { id: 'top', label: '平面图' },
]

const LENS_CYCLE: Array<{ id: CameraLensId; label: string; tip: string }> = [
  { id: 'wide', label: '21mm广角', tip: '建筑广角镜头（64°，手机竖屏自动加宽，真实展现 6.7m 大横厅）' },
  { id: 'standard', label: '28mm标准', tip: '标准建筑镜头（54°）' },
  { id: 'eye', label: '35mm人眼', tip: '人眼自然透视镜头（46°）' },
]

export function TopBar({
  dockOpen,
  onToggleDock,
  onOpenSchemes,
}: {
  dockOpen: boolean
  onToggleDock: () => void
  onOpenSchemes: () => void
}) {
  const viewMode = useDecorStore((s) => s.viewMode)
  const setViewMode = useDecorStore((s) => s.setViewMode)
  const cameraPreset = useDecorStore((s) => s.cameraPreset)
  const triggerCameraPreset = useDecorStore((s) => s.triggerCameraPreset)
  const cameraLens = useDecorStore((s) => s.cameraLens)
  const setCameraLens = useDecorStore((s) => s.setCameraLens)
  const wallMode = useDecorStore((s) => s.wallMode)
  const setWallMode = useDecorStore((s) => s.setWallMode)
  const savedSchemes = useDecorStore((s) => s.savedSchemes)
  const activeSchemeId = useDecorStore((s) => s.activeSchemeId)
  const cycleScheme = useDecorStore((s) => s.cycleScheme)
  const buildShareUrl = useDecorStore((s) => s.buildShareUrl)
  const showToast = useDecorStore((s) => s.showToast)
  const resetAll = useDecorStore((s) => s.resetAll)

  const allSchemes = [...BUILTIN_SCHEMES, ...savedSchemes]
  const activeScheme = allSchemes.find((s) => s.id === activeSchemeId)
  const activeLensIdx = Math.max(
    0,
    LENS_CYCLE.findIndex((l) => l.id === cameraLens)
  )
  const activeLens = LENS_CYCLE[activeLensIdx]

  const handleCycleLens = () => {
    const next = LENS_CYCLE[(activeLensIdx + 1) % LENS_CYCLE.length]
    setCameraLens(next.id)
    showToast(`已切换镜头焦段：${next.label}`, 'info')
  }

  const handleToggleVr = () => {
    if (viewMode === 'vr') {
      setViewMode('orbit')
      showToast('已退出 VR 漫游，返回自由轨道视角', 'info')
    } else {
      setViewMode('vr')
      showToast('已进入 VR 漫游：点地板走过去，单指拖拽 360° 环顾四周', 'success')
    }
  }

  const handleShare = async () => {
    const { url, hasLocalSessionAssets } = buildShareUrl()
    const copied = await copyTextToClipboard(url)
    if (copied) {
      if (hasLocalSessionAssets) {
        showToast(
          '已复制方案链接（注：本地临时上传的图片/模型仅当前设备有效）',
          'warning'
        )
      } else {
        showToast('已复制当前装修、灯光与家具摆位链接，他人打开即可查看与编辑', 'success')
      }
    } else {
      showToast('方案链接已写入地址栏，直接复制当前网址即可分享', 'info')
    }
  }

  return (
    <header className="top-bar">
      <div className="top-bar__group top-bar__group--primary">
        <div className="brand-pill">
          <span className="brand-pill__mark">
            <CubeIcon />
          </span>
          <h1 className="brand-pill__title">栖室</h1>
          <span
            className="brand-pill__sub"
            title="建筑面积约 136㎡ · 户型图实测套内净面积 101.2㎡ · 毛坯层高 2.90m"
          >
            136㎡ · 毛坯2.9m
          </span>
        </div>

        {/* 一键方案快速切换展示器 */}
        <div className="scheme-pill" role="group" aria-label="快速切换保存的配置方案">
          <button
            type="button"
            className="scheme-pill__arrow"
            onClick={() => cycleScheme(-1)}
            aria-label="上一套配置"
            title="上一套配置"
          >
            <ChevronLeftIcon />
          </button>
          <button
            type="button"
            className="scheme-pill__main"
            onClick={onOpenSchemes}
            title="点击打开配置方案库，保存或快速选中展示"
          >
            <BookmarkIcon />
            <span className="scheme-pill__name">
              {activeScheme ? activeScheme.name : '自定义配置'}
            </span>
          </button>
          <button
            type="button"
            className="scheme-pill__arrow"
            onClick={() => cycleScheme(1)}
            aria-label="下一套配置"
            title="下一套配置"
          >
            <ChevronRightIcon />
          </button>
        </div>

        <button
          type="button"
          className={`btn btn--vr ${viewMode === 'vr' ? 'is-active' : ''}`}
          onClick={handleToggleVr}
          aria-pressed={viewMode === 'vr'}
          title="以真实人眼高度进入房间，自由行走与环顾每个角落"
        >
          <VrEyeIcon />
          <span className="btn__label-vr">{viewMode === 'vr' ? '退出 VR' : 'VR 漫游'}</span>
        </button>
      </div>

      <div className="top-bar__group top-bar__group--views">
        <nav className="segmented" aria-label="视角切换">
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
          <>
            <button
              type="button"
              className="btn btn--cutaway"
              onClick={handleCycleLens}
              title={activeLens.tip}
            >
              <span>{activeLens.label}</span>
            </button>
            <button
              type="button"
              className={`btn btn--cutaway ${wallMode === 'cutaway' ? 'is-toggled' : ''}`}
              onClick={() => setWallMode(wallMode === 'full' ? 'cutaway' : 'full')}
              aria-pressed={wallMode === 'cutaway'}
              title="切换完整 2.9m 毛坯层高或 1.38m 矮墙剖视"
            >
              <span>{wallMode === 'cutaway' ? '恢复全高' : '矮墙剖视'}</span>
            </button>
          </>
        )}
      </div>

      <div className="top-bar__group top-bar__group--actions">
        <button
          type="button"
          className="btn btn--primary"
          onClick={() => void handleShare()}
          title="复制当前材料搭配、灯光与家具摆位的分享链接"
        >
          <ShareIcon />
          <span className="hide-xs">分享链接</span>
        </button>

        <button
          type="button"
          className="btn hide-mobile"
          onClick={() => resetAll()}
          title="清除所有更改与上传贴图，回到初始全屋搭配"
        >
          <ResetIcon />
          <span>恢复默认</span>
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
