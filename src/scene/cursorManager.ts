let hoverCount = 0

export function pushPointerCursor(): void {
  hoverCount += 1
  if (typeof document !== 'undefined') {
    document.body.style.cursor = 'pointer'
  }
}

export function popPointerCursor(): void {
  hoverCount = Math.max(0, hoverCount - 1)
  if (typeof document !== 'undefined' && hoverCount === 0) {
    document.body.style.cursor = 'auto'
  }
}

export function resetPointerCursor(): void {
  hoverCount = 0
  if (typeof document !== 'undefined') {
    document.body.style.cursor = 'auto'
  }
}
