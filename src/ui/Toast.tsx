import { useEffect } from 'react'
import { useDecorStore } from '../store/useDecorStore'

export function Toast() {
  const toast = useDecorStore((s) => s.toast)
  const clearToast = useDecorStore((s) => s.clearToast)

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => {
      clearToast()
    }, 3200)
    return () => window.clearTimeout(timer)
  }, [clearToast, toast])

  if (!toast) return null

  return (
    <div
      className={`toast toast--${toast.tone}`}
      role="status"
      aria-live="polite"
    >
      {toast.message}
    </div>
  )
}
