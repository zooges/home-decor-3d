import { useEffect, useState } from 'react'
import { RoomScene } from './scene/RoomScene'
import { useDecorStore } from './store/useDecorStore'
import { Dock } from './ui/Dock'
import { FurnitureQuickBar } from './ui/FurnitureQuickBar'
import { HintBar } from './ui/HintBar'
import { FloatingSpecPill } from './ui/SpecCard'
import { Toast } from './ui/Toast'
import { TopBar } from './ui/TopBar'
import { VrHud } from './ui/VrHud'

export function App() {
  const [dockOpen, setDockOpen] = useState(true)
  const selected = useDecorStore((s) => s.selected)
  const viewMode = useDecorStore((s) => s.viewMode)
  const transformMode = useDecorStore((s) => s.transformMode)
  const setSelected = useDecorStore((s) => s.setSelected)
  const setTransformMode = useDecorStore((s) => s.setTransformMode)
  const setViewMode = useDecorStore((s) => s.setViewMode)
  const triggerCameraPreset = useDecorStore((s) => s.triggerCameraPreset)

  // 选中表面、房间或软硬装元素时自动展开面板查看具体参数并编辑；VR 模式下不强行弹出遮挡视野
  useEffect(() => {
    if (
      viewMode !== 'vr' &&
      (selected?.kind === 'surface' || selected?.kind === 'decor' || selected?.kind === 'room')
    ) {
      setDockOpen(true)
    }
  }, [selected, viewMode])

  // 全局快捷键：Esc 取消选中/退出旋转环/退出 VR，R 复位视角（VR 下 WASD 专属行走，不抢占 W）
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return
      }
      if (e.key === 'Escape') {
        if (transformMode !== 'off') {
          setTransformMode('off')
        } else if (selected !== null) {
          setSelected(null)
        } else if (viewMode === 'vr') {
          setViewMode('orbit')
        }
      } else if (viewMode !== 'vr' && (e.key === 'r' || e.key === 'R')) {
        triggerCameraPreset('living')
      } else if (
        viewMode !== 'vr' &&
        (e.key === 'e' || e.key === 'E') &&
        selected?.kind === 'furniture'
      ) {
        setTransformMode(transformMode === 'rotate' ? 'off' : 'rotate')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selected, setSelected, setTransformMode, setViewMode, transformMode, triggerCameraPreset, viewMode])

  return (
    <main className="app-shell">
      <RoomScene />
      <TopBar dockOpen={dockOpen} onToggleDock={() => setDockOpen((v) => !v)} />
      <Dock open={dockOpen} />
      <FurnitureQuickBar dockOpen={dockOpen} onOpenDock={() => setDockOpen(true)} />
      <FloatingSpecPill dockOpen={dockOpen} onOpenDock={() => setDockOpen(true)} />
      <VrHud />
      <HintBar />
      <Toast />
    </main>
  )
}

export default App
