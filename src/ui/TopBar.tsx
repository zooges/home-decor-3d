import { CAMERA_PRESETS } from '../catalog/anchors'
import { useDecorStore } from '../store/useDecorStore'
import type { LightingPresetId } from '../types/decor'
import { copyTextToClipboard } from '../utils/shareState'
import { CubeIcon, PanelIcon, ResetIcon, ShareIcon, SunIcon } from './Icons'

const LIGHTING_ORDER: LightingPresetId[] = ['daylight', 'warm', 'studio']
const LIGHTING_LABELS: Record<LightingPresetId, string> = {
  daylight: '日光',
  warm: '暖昏',
  studio: '影棚',
}

export function TopBar({
  dockOpen,
  onToggleDock,
}: {
  dockOpen: boolean
  onToggleDock: () => void
}) {
  const cameraPreset = useDecorStore((s) => s.cameraPreset)
  const triggerCameraPreset = useDecorStore((s) => s.triggerCameraPreset)
  const wallMode = useDecorStore((s) => s.wallMode)
  const setWallMode = useDecorStore((s) => s.setWallMode)
  const lightingPreset = useDecorStore((s) => s.lightingPreset)
  const setLightingPreset = useDecorStore((s) => s.setLightingPreset)
  const showRoomLabels = useDecorStore((s) => s.showRoomLabels)
  const toggleRoomLabels = useDecorStore((s) => s.toggleRoomLabels)
  const buildShareUrl = useDecorStore((s) => s.buildShareUrl)
  const showToast = useDecorStore((s) => s.showToast)
  const resetAll = useDecorStore((s) => s.resetAll)

  const handleCycleLighting = () => {
    const idx = LIGHTING_ORDER.indexOf(lightingPreset)
    const next = LIGHTING_ORDER[(idx + 1) % LIGHTING_ORDER.length]
    setLightingPreset(next)
    showToast(`光影切换为「${LIGHTING_LABELS[next]}」模式`, 'info')
  }

  const handleShare = async () => {
    const { url, hasLocalSessionAssets } = buildShareUrl()
    const copied = await copyTextToClipboard(url)
    if (copied) {
      if (hasLocalSessionAssets) {
        showToast(
          '已复制方案链接（注：本地临时上传的图片/模型仅当前设备有效，公网分享建议先放入 public/）',
          'warning'
        )
      } else {
        showToast('已复制当前装修方案分享链接，发给他人打开即可查看并继续编辑', 'success')
      }
    } else {
      showToast('方案链接已写入浏览器地址栏，直接复制当前网址即可分享', 'info')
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
          <span className="brand-pill__sub">三室两厅实景户型</span>
        </div>

        <nav className="segmented" aria-label="相机视角">
          {CAMERA_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={`segmented__btn ${cameraPreset === preset.id ? 'is-active' : ''}`}
              onClick={() => triggerCameraPreset(preset.id)}
              aria-pressed={cameraPreset === preset.id}
            >
              {preset.label}
            </button>
          ))}
        </nav>

        <div className="segmented" role="group" aria-label="墙体显示模式">
          <button
            type="button"
            className={`segmented__btn ${wallMode === 'full' ? 'is-active' : ''}`}
            onClick={() => setWallMode('full')}
            aria-pressed={wallMode === 'full'}
          >
            完整层高
          </button>
          <button
            type="button"
            className={`segmented__btn ${wallMode === 'cutaway' ? 'is-active' : ''}`}
            onClick={() => setWallMode('cutaway')}
            aria-pressed={wallMode === 'cutaway'}
          >
            矮墙剖视
          </button>
        </div>
      </div>

      <div className="top-bar__group">
        <button
          type="button"
          className="btn"
          onClick={handleCycleLighting}
          title="切换晴朗日光 / 暖调黄昏 / 明亮影棚光照"
        >
          <SunIcon />
          <span>{LIGHTING_LABELS[lightingPreset]}</span>
        </button>

        <button
          type="button"
          className={`btn ${showRoomLabels ? 'is-toggled' : ''}`}
          onClick={toggleRoomLabels}
          aria-pressed={showRoomLabels}
        >
          <span>{showRoomLabels ? '隐藏标注' : '空间标注'}</span>
        </button>

        <button
          type="button"
          className="btn btn--primary"
          onClick={() => void handleShare()}
          title="复制当前材料搭配与家具摆位的分享链接"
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
          <span>{dockOpen ? '收起面板' : '打开面板'}</span>
        </button>
      </div>
    </header>
  )
}
