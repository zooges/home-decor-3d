import { useEffect, useState } from 'react'
import { RoomScene } from './scene/RoomScene'
import { useDecorStore } from './store/useDecorStore'
import { Dock } from './ui/Dock'
import { HintBar } from './ui/HintBar'
import { Toast } from './ui/Toast'
import { TopBar } from './ui/TopBar'

export function App() {
  const [dockOpen, setDockOpen] = useState(true)
  const selected = useDecorStore((s) => s.selected)
  const transformMode = useDecorStore((s) => s.transformMode)
  const setSelected = useDecorStore((s) => s.setSelected)
  const setTransformMode = useDecorStore((s) => s.setTransformMode)
  const triggerCameraPreset = useDecorStore((s) => s.triggerCameraPreset)

  useEffect(() => {
    if (selected !== null) {
      setDockOpen(true)
    }
  }, [selected])

  // 全局快捷键：W 移动家具、E 旋转家具、Esc 关闭控制柄/取消选中、R 复位鸟瞰视角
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
        } else {
          setSelected(null)
        }
      } else if (e.key === 'r' || e.key === 'R') {
        triggerCameraPreset('overview')
      } else if ((e.key === 'w' || e.key === 'W') && selected?.kind === 'furniture') {
        setTransformMode(transformMode === 'translate' ? 'off' : 'translate')
      } else if ((e.key === 'e' || e.key === 'E') && selected?.kind === 'furniture') {
        setTransformMode(transformMode === 'rotate' ? 'off' : 'rotate')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selected, setSelected, setTransformMode, transformMode, triggerCameraPreset])

  return (
    <main className="app-shell">
      <RoomScene />
      <TopBar dockOpen={dockOpen} onToggleDock={() => setDockOpen((v) => !v)} />
      <Dock open={dockOpen} />
      <HintBar />
      <Toast />
    </main>
  )
}

export default App
