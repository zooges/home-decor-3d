import { useEffect, useState } from 'react'
import { RoomScene } from './scene/RoomScene'
import { useDecorStore } from './store/useDecorStore'
import { Dock } from './ui/Dock'
import { FurnitureQuickBar } from './ui/FurnitureQuickBar'
import { HintBar } from './ui/HintBar'
import { FloatingSpecPill } from './ui/SpecCard'
import { RenderGalleryModal } from './ui/RenderGalleryModal'
import { Toast } from './ui/Toast'
import { TopBar } from './ui/TopBar'
import { VrHud } from './ui/VrHud'

function getInitialDockOpen(): boolean {
  if (typeof window === 'undefined') return true
  return window.innerWidth > 768
}

export function App() {
  const [dockOpen, setDockOpen] = useState(getInitialDockOpen)
  const [galleryOpen, setGalleryOpen] = useState(false)
  const [galleryRenderId, setGalleryRenderId] = useState<string | undefined>(undefined)
  const selected = useDecorStore((s) => s.selected)
  const viewMode = useDecorStore((s) => s.viewMode)
  const transformMode = useDecorStore((s) => s.transformMode)
  const setSelected = useDecorStore((s) => s.setSelected)
  const setActiveTab = useDecorStore((s) => s.setActiveTab)
  const setTransformMode = useDecorStore((s) => s.setTransformMode)
  const setViewMode = useDecorStore((s) => s.setViewMode)
  const deleteFurniture = useDecorStore((s) => s.deleteFurniture)
  const deleteDecor = useDecorStore((s) => s.deleteDecor)
  const triggerCameraPreset = useDecorStore((s) => s.triggerCameraPreset)

  // 桌面端选中表面/房间/软硬装自动展开右侧栏；移动端仅在点选详情编辑时展开底部抽屉，不遮挡 3D 操作
  useEffect(() => {
    if (
      viewMode !== 'vr' &&
      window.innerWidth > 768 &&
      (selected?.kind === 'surface' || selected?.kind === 'decor' || selected?.kind === 'room')
    ) {
      setDockOpen(true)
    }
  }, [selected, viewMode])

  // 全局快捷键：Esc 取消选中/退出旋转环/退出 VR，Delete/Backspace 删除选中元素，R 复位视角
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
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selected?.kind === 'furniture') {
          e.preventDefault()
          deleteFurniture(selected.anchorId)
        } else if (selected?.kind === 'decor') {
          e.preventDefault()
          deleteDecor(selected.id)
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
  }, [
    deleteDecor,
    deleteFurniture,
    selected,
    setSelected,
    setTransformMode,
    setViewMode,
    transformMode,
    triggerCameraPreset,
    viewMode,
  ])

  const handleOpenSchemes = () => {
    setActiveTab('schemes')
    setDockOpen(true)
  }

  const handleOpenRenders = (renderId?: string) => {
    setGalleryRenderId(renderId)
    setGalleryOpen(true)
  }

  return (
    <main className="app-shell">
      <RoomScene />
      <TopBar
        dockOpen={dockOpen}
        onToggleDock={() => setDockOpen((v) => !v)}
        onOpenSchemes={handleOpenSchemes}
        onOpenRenders={() => handleOpenRenders()}
      />
      <Dock
        open={dockOpen}
        onClose={() => setDockOpen(false)}
        onOpenRenders={handleOpenRenders}
      />
      <FurnitureQuickBar dockOpen={dockOpen} onOpenDock={() => setDockOpen(true)} />
      <FloatingSpecPill dockOpen={dockOpen} onOpenDock={() => setDockOpen(true)} />
      <RenderGalleryModal
        open={galleryOpen}
        initialRenderId={galleryRenderId}
        onClose={() => setGalleryOpen(false)}
      />
      <VrHud />
      <HintBar />
      <Toast />
    </main>
  )
}

export default App
