import { useDecorStore } from '../store/useDecorStore'
import type { CameraPresetId } from '../types/decor'
import { copyTextToClipboard } from '../utils/shareState'
import { CubeIcon, PanelIcon, ResetIcon, ShareIcon, VrEyeIcon } from './Icons'

const QUICK_VIEWS: Array<{ id: CameraPresetId; label: string }> = [
  { id: 'living', label: '客餐厅' },
  { id: 'master', label: '主卧' },
  { id: 'overview', label: '全屋鸟瞰' },
  { id: 'top', label: '平面图' },
]

export function TopBar({
  dockOpen,
  onToggleDock,
}: {
  dockOpen: boolean
  onToggleDock: () => void
}) {
  const viewMode = useDecorStore((s) => s.viewMode)
  const setViewMode = useDecorStore((s) => s.setViewMode)
  const cameraPreset = useDecorStore((s) => s.cameraPreset)
  const triggerCameraPreset = useDecorStore((s) => s.triggerCameraPreset)
  const wallMode = useDecorStore((s) => s.wallMode)
  const setWallMode = useDecorStore((s) => s.setWallMode)
  const buildShareUrl = useDecorStore((s) => s.buildShareUrl)
  const showToast = useDecorStore((s) => s.showToast)
  const resetAll = useDecorStore((s) => s.resetAll)

  const handleToggleVr = () => {
    if (viewMode === 'vr') {
      setViewMode('orbit')
      showToast('已退出 VR 漫游，返回自由轨道视角', 'info')
    } else {
      setViewMode('vr')
      showToast('已进入 VR 漫游：点击任意地板可平滑走过去，拖拽画面 360° 环顾四周', 'success')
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
      <div className="top-bar__group">
        <div className="brand-pill">
          <span className="brand-pill__mark">
            <CubeIcon />
          </span>
          <h1 className="brand-pill__title">栖室</h1>
          <span
            className="brand-pill__sub"
            title="建筑面积约 136㎡ · 户型图实测套内净面积 101.2㎡（标准高层得房率约 74.4%）"
          >
            136㎡ · 套内101.2㎡
          </span>
        </div>

        <button
          type="button"
          className={`btn btn--vr ${viewMode === 'vr' ? 'is-active' : ''}`}
          onClick={handleToggleVr}
          aria-pressed={viewMode === 'vr'}
          title="以真实人眼高度进入房间，自由行走与环顾每个角落"
        >
          <VrEyeIcon />
          <span>{viewMode === 'vr' ? '退出 VR 漫游' : 'VR 漫游'}</span>
        </button>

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
      </div>

      <div className="top-bar__group">
        {viewMode === 'orbit' && (
          <button
            type="button"
            className={`btn ${wallMode === 'cutaway' ? 'is-toggled' : ''}`}
            onClick={() => setWallMode(wallMode === 'full' ? 'cutaway' : 'full')}
            aria-pressed={wallMode === 'cutaway'}
            title="切换完整 2.8m 层高或 1.38m 矮墙剖视"
          >
            <span>{wallMode === 'cutaway' ? '恢复全高墙' : '矮墙剖视'}</span>
          </button>
        )}

        <button
          type="button"
          className="btn btn--primary"
          onClick={() => void handleShare()}
          title="复制当前材料搭配、灯光与家具摆位的分享链接"
        >
          <ShareIcon />
          <span>分享链接</span>
        </button>

        <button
          type="button"
          className="btn"
          onClick={() => resetAll()}
          title="清除所有更改与上传贴图，回到初始全屋搭配"
        >
          <ResetIcon />
          <span>恢复默认</span>
        </button>

        <button
          type="button"
          className="btn"
          onClick={onToggleDock}
          aria-expanded={dockOpen}
          aria-controls="studio-dock"
        >
          <PanelIcon />
          <span>{dockOpen ? '收起' : '装修面板'}</span>
        </button>
      </div>
    </header>
  )
}
