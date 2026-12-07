import * as THREE from 'three'
import type { MaterialAsset } from '../types/decor'

export interface ProceduralTextureSet {
  map: THREE.CanvasTexture
  bumpMap: THREE.CanvasTexture
  previewDataUrl: string
}

const TEXTURE_SIZE = 1024
const textureCache = new Map<string, ProceduralTextureSet>()
const previewCache = new Map<string, string>()

function hashString(str: string): number {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function createRng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '')
  const num = parseInt(clean, 16)
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255]
}

function shiftRgb(
  rgb: [number, number, number],
  delta: number
): string {
  const r = Math.min(255, Math.max(0, Math.round(rgb[0] + delta)))
  const g = Math.min(255, Math.max(0, Math.round(rgb[1] + delta)))
  const b = Math.min(255, Math.max(0, Math.round(rgb[2] + delta)))
  return `rgb(${r},${g},${b})`
}

function drawWrappedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  size: number
) {
  for (const ox of [-size, 0, size]) {
    for (const oy of [-size, 0, size]) {
      if (x + ox + w >= 0 && x + ox <= size && y + oy + h >= 0 && y + oy <= size) {
        ctx.fillRect(x + ox, y + oy, w, h)
      }
    }
  }
}

function paintMineralNoise(
  ctx: CanvasRenderingContext2D,
  bumpCtx: CanvasRenderingContext2D,
  baseRgb: [number, number, number],
  rng: () => number,
  cloudCount: number,
  variance: number,
  speckCount: number
) {
  const s = TEXTURE_SIZE
  ctx.fillStyle = shiftRgb(baseRgb, 0)
  ctx.fillRect(0, 0, s, s)
  bumpCtx.fillStyle = 'rgb(128,128,128)'
  bumpCtx.fillRect(0, 0, s, s)

  for (let i = 0; i < cloudCount; i++) {
    const x = rng() * s
    const y = rng() * s
    const radius = 64 + rng() * 120
    const delta = (rng() - 0.5) * variance
    const cr = Math.min(255, Math.max(0, Math.round(baseRgb[0] + delta)))
    const cg = Math.min(255, Math.max(0, Math.round(baseRgb[1] + delta)))
    const cb = Math.min(255, Math.max(0, Math.round(baseRgb[2] + delta)))
    const bVal = Math.min(255, Math.max(0, Math.round(128 + delta * 1.1)))

    for (const ox of [-s, 0, s]) {
      for (const oy of [-s, 0, s]) {
        const cx = x + ox
        const cy = y + oy
        if (cx + radius < 0 || cx - radius > s || cy + radius < 0 || cy - radius > s) continue
        const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, radius)
        grad.addColorStop(0, `rgba(${cr},${cg},${cb},0.16)`)
        grad.addColorStop(1, `rgba(${cr},${cg},${cb},0)`)
        ctx.fillStyle = grad
        ctx.beginPath()
        ctx.arc(cx, cy, radius, 0, Math.PI * 2)
        ctx.fill()

        const bGrad = bumpCtx.createRadialGradient(cx, cy, 4, cx, cy, radius)
        bGrad.addColorStop(0, `rgba(${bVal},${bVal},${bVal},0.18)`)
        bGrad.addColorStop(1, `rgba(${bVal},${bVal},${bVal},0)`)
        bumpCtx.fillStyle = bGrad
        bumpCtx.beginPath()
        bumpCtx.arc(cx, cy, radius, 0, Math.PI * 2)
        bumpCtx.fill()
      }
    }
  }

  for (let i = 0; i < speckCount; i++) {
    const x = rng() * s
    const y = rng() * s
    const r = 0.7 + rng() * 1.6
    const d = (rng() - 0.5) * (variance * 0.9)
    ctx.fillStyle = shiftRgb(baseRgb, d)
    ctx.globalAlpha = 0.25
    ctx.fillRect(x, y, r, r)
    bumpCtx.fillStyle = `rgb(${Math.round(128 + d)},${Math.round(128 + d)},${Math.round(128 + d)})`
    bumpCtx.globalAlpha = 0.35
    bumpCtx.fillRect(x, y, r, r)
  }
  ctx.globalAlpha = 1
  bumpCtx.globalAlpha = 1
}

function drawWoodGrainLines(
  ctx: CanvasRenderingContext2D,
  bumpCtx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  baseRgb: [number, number, number],
  vertical: boolean,
  rng: () => number
) {
  ctx.save()
  bumpCtx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  bumpCtx.beginPath()
  bumpCtx.rect(x, y, w, h)
  bumpCtx.clip()

  const lines = 16
  for (let i = 0; i < lines; i++) {
    const t = i / lines
    const delta = (rng() - 0.52) * 26
    ctx.strokeStyle = shiftRgb(baseRgb, delta)
    ctx.globalAlpha = 0.28 + rng() * 0.2
    ctx.lineWidth = 0.8 + rng() * 2.1

    bumpCtx.strokeStyle = `rgb(${Math.round(128 + delta * 1.2)},${Math.round(128 + delta * 1.2)},${Math.round(128 + delta * 1.2)})`
    bumpCtx.globalAlpha = 0.35
    bumpCtx.lineWidth = ctx.lineWidth

    ctx.beginPath()
    bumpCtx.beginPath()
    if (vertical) {
      const gx = x + t * w
      const sway = (rng() - 0.5) * 6
      ctx.moveTo(gx, y)
      ctx.bezierCurveTo(gx + sway, y + h * 0.33, gx - sway, y + h * 0.66, gx, y + h)
      bumpCtx.moveTo(gx, y)
      bumpCtx.bezierCurveTo(gx + sway, y + h * 0.33, gx - sway, y + h * 0.66, gx, y + h)
    } else {
      const gy = y + t * h
      const sway = (rng() - 0.5) * 6
      ctx.moveTo(x, gy)
      ctx.bezierCurveTo(x + w * 0.33, gy + sway, x + w * 0.66, gy - sway, x + w, gy)
      bumpCtx.moveTo(x, gy)
      bumpCtx.bezierCurveTo(x + w * 0.33, gy + sway, x + w * 0.66, gy - sway, x + w, gy)
    }
    ctx.stroke()
    bumpCtx.stroke()
  }

  ctx.restore()
  bumpCtx.restore()
}

function renderMaterialCanvases(asset: MaterialAsset): {
  colorCanvas: HTMLCanvasElement
  bumpCanvas: HTMLCanvasElement
} {
  const s = TEXTURE_SIZE
  const colorCanvas = document.createElement('canvas')
  colorCanvas.width = s
  colorCanvas.height = s
  const ctx = colorCanvas.getContext('2d')!

  const bumpCanvas = document.createElement('canvas')
  bumpCanvas.width = s
  bumpCanvas.height = s
  const bumpCtx = bumpCanvas.getContext('2d')!

  const baseRgb = hexToRgb(asset.color)
  const accentRgb = hexToRgb(asset.accentColor ?? asset.color)
  const rng = createRng(hashString(asset.id))

  switch (asset.pattern) {
    case 'microcement': {
      paintMineralNoise(ctx, bumpCtx, baseRgb, rng, 46, 22, 2200)
      break
    }

    case 'plaster': {
      paintMineralNoise(ctx, bumpCtx, baseRgb, rng, 56, 28, 1600)
      // 柔和的抹刀斜向纹理
      for (let i = 0; i < 30; i++) {
        const x = rng() * s
        const y = rng() * s
        const len = 70 + rng() * 110
        const angle = -0.35 + (rng() - 0.5) * 0.5
        const delta = (rng() - 0.5) * 18
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(angle)
        ctx.fillStyle = shiftRgb(baseRgb, delta)
        ctx.globalAlpha = 0.14
        ctx.fillRect(-len / 2, -12, len, 24)
        ctx.restore()
      }
      break
    }

    case 'limewash': {
      paintMineralNoise(ctx, bumpCtx, baseRgb, rng, 40, 26, 2000)
      for (let i = 0; i < 75; i++) {
        const x = rng() * s
        const w = 10 + rng() * 28
        const delta = (rng() - 0.5) * 24
        ctx.fillStyle = shiftRgb(baseRgb, delta)
        ctx.globalAlpha = 0.12
        drawWrappedRect(ctx, x, 0, w, s, s)
      }
      ctx.globalAlpha = 1
      break
    }

    case 'matte-paint': {
      paintMineralNoise(ctx, bumpCtx, baseRgb, rng, 18, 8, 1200)
      break
    }

    case 'wainscoting': {
      paintMineralNoise(ctx, bumpCtx, baseRgb, rng, 18, 10, 600)
      const panelCount = 6
      const panelW = s / panelCount
      for (let i = 0; i < panelCount; i++) {
        const x = i * panelW
        // 轻微色差
        ctx.fillStyle = shiftRgb(baseRgb, (rng() - 0.5) * 8)
        ctx.globalAlpha = 0.3
        ctx.fillRect(x + 4, 0, panelW - 8, s)
        ctx.globalAlpha = 1

        // 凹槽暗影与高光倒角
        ctx.fillStyle = shiftRgb(accentRgb, -24)
        ctx.fillRect(x, 0, 5, s)
        ctx.fillStyle = shiftRgb(baseRgb, 22)
        ctx.fillRect(x + 5, 0, 3, s)
        ctx.fillStyle = shiftRgb(accentRgb, -10)
        ctx.fillRect(x + panelW - 3, 0, 3, s)

        // Bump 凹槽
        bumpCtx.fillStyle = 'rgb(45,45,45)'
        bumpCtx.fillRect(x, 0, 5, s)
        bumpCtx.fillStyle = 'rgb(205,205,205)'
        bumpCtx.fillRect(x + 5, 0, 4, s)
        bumpCtx.fillStyle = 'rgb(155,155,155)'
        bumpCtx.fillRect(x + 9, 0, panelW - 12, s)
      }
      break
    }

    case 'oak-slats': {
      // 深灰吸音毛毡底层
      ctx.fillStyle = shiftRgb(accentRgb, 0)
      ctx.fillRect(0, 0, s, s)
      bumpCtx.fillStyle = 'rgb(30,30,30)'
      bumpCtx.fillRect(0, 0, s, s)

      const slats = 12
      const unit = s / slats
      const slatW = unit * 0.66
      const gap = unit - slatW

      for (let i = 0; i < slats; i++) {
        const x = i * unit + gap * 0.5
        const delta = (rng() - 0.5) * 20
        const slatRgb: [number, number, number] = [
          Math.min(255, Math.max(0, baseRgb[0] + delta)),
          Math.min(255, Math.max(0, baseRgb[1] + delta)),
          Math.min(255, Math.max(0, baseRgb[2] + delta)),
        ]
        ctx.fillStyle = shiftRgb(slatRgb, 0)
        ctx.fillRect(x, 0, slatW, s)
        drawWoodGrainLines(ctx, bumpCtx, x, 0, slatW, s, slatRgb, true, rng)

        // 侧边立体过渡
        ctx.fillStyle = shiftRgb(slatRgb, 18)
        ctx.fillRect(x, 0, 2.5, s)
        ctx.fillStyle = shiftRgb(slatRgb, -28)
        ctx.fillRect(x + slatW - 3, 0, 3, s)

        bumpCtx.fillStyle = 'rgb(215,215,215)'
        bumpCtx.fillRect(x, 0, slatW, s)
      }
      break
    }

    case 'herringbone-wood': {
      ctx.fillStyle = shiftRgb(baseRgb, -18)
      ctx.fillRect(0, 0, s, s)
      bumpCtx.fillStyle = 'rgb(70,70,70)'
      bumpCtx.fillRect(0, 0, s, s)

      const step = 64 // 1024 / 64 = 16，16 为周期 8 的整数倍，严格无缝密铺
      const plankLen = step * 4
      const plankW = step
      const gridCount = s / step

      for (let gy = -4; gy < gridCount + 4; gy++) {
        for (let gx = -4; gx < gridCount + 4; gx++) {
          const mod = ((gx - gy) % 8 + 8) % 8
          const isHorizontal = mod === 0
          const isVertical = mod === 7
          if (!isHorizontal && !isVertical) continue

          const x = gx * step
          const y = gy * step
          const w = isHorizontal ? plankLen : plankW
          const h = isHorizontal ? plankW : plankLen
          const delta = (rng() - 0.5) * 28
          const plankRgb: [number, number, number] = [
            Math.min(255, Math.max(0, baseRgb[0] + delta)),
            Math.min(255, Math.max(0, baseRgb[1] + delta)),
            Math.min(255, Math.max(0, baseRgb[2] + delta)),
          ]

          for (const ox of [-s, 0, s]) {
            for (const oy of [-s, 0, s]) {
              const px = x + ox
              const py = y + oy
              if (px + w < 0 || px > s || py + h < 0 || py > s) continue

              ctx.fillStyle = shiftRgb(plankRgb, 0)
              ctx.fillRect(px + 1, py + 1, w - 2, h - 2)
              drawWoodGrainLines(
                ctx,
                bumpCtx,
                px + 1,
                py + 1,
                w - 2,
                h - 2,
                plankRgb,
                isVertical,
                rng
              )
              ctx.strokeStyle = shiftRgb(accentRgb, -30)
              ctx.lineWidth = 1.6
              ctx.strokeRect(px + 0.8, py + 0.8, w - 1.6, h - 1.6)

              bumpCtx.fillStyle = 'rgb(160,160,160)'
              bumpCtx.fillRect(px + 2, py + 2, w - 4, h - 4)
              bumpCtx.strokeStyle = 'rgb(52,52,52)'
              bumpCtx.lineWidth = 2
              bumpCtx.strokeRect(px + 1, py + 1, w - 2, h - 2)
            }
          }
        }
      }
      break
    }

    case 'plank-wood':
    case 'wood-tile':
    case 'timber-ceiling': {
      const rows = asset.pattern === 'timber-ceiling' ? 6 : 8
      const rowH = s / rows
      ctx.fillStyle = shiftRgb(baseRgb, -24)
      ctx.fillRect(0, 0, s, s)
      bumpCtx.fillStyle = 'rgb(55,55,55)'
      bumpCtx.fillRect(0, 0, s, s)

      for (let r = 0; r < rows; r++) {
        const y = r * rowH
        const splitX = Math.round(((r * 197 + 83) % s))
        const segments: Array<[number, number]> = [
          [0, splitX],
          [splitX, s - splitX],
        ]

        for (const [sx, sw] of segments) {
          if (sw <= 2) continue
          const delta = (rng() - 0.5) * 26
          const plankRgb: [number, number, number] = [
            Math.min(255, Math.max(0, baseRgb[0] + delta)),
            Math.min(255, Math.max(0, baseRgb[1] + delta)),
            Math.min(255, Math.max(0, baseRgb[2] + delta)),
          ]
          ctx.fillStyle = shiftRgb(plankRgb, 0)
          ctx.fillRect(sx + 1, y + 1, sw - 2, rowH - 2)
          drawWoodGrainLines(ctx, bumpCtx, sx + 1, y + 1, sw - 2, rowH - 2, plankRgb, false, rng)

          bumpCtx.fillStyle = 'rgb(165,165,165)'
          bumpCtx.fillRect(sx + 2, y + 2, sw - 4, rowH - 4)
        }

        // 板缝阴影
        ctx.fillStyle = shiftRgb(accentRgb, -32)
        ctx.fillRect(0, y, s, 2)
        ctx.fillRect(splitX, y, 2, rowH)

        bumpCtx.fillStyle = 'rgb(42,42,42)'
        bumpCtx.fillRect(0, y, s, 2.5)
        bumpCtx.fillRect(splitX, y, 2, rowH)
      }
      break
    }

    case 'terrazzo': {
      paintMineralNoise(ctx, bumpCtx, baseRgb, rng, 22, 12, 900)
      const chipColors = [
        '#7d756d',
        '#b28e6d',
        '#4b4844',
        '#f1eee8',
        '#9c6c56',
        '#c2bcb2',
      ]
      for (let i = 0; i < 420; i++) {
        const cx = rng() * s
        const cy = rng() * s
        const radius = 2.5 + rng() * 10
        const sides = 4 + Math.floor(rng() * 3)
        const rot = rng() * Math.PI * 2
        const fill = chipColors[Math.floor(rng() * chipColors.length)]

        const pts: Array<[number, number]> = []
        for (let k = 0; k < sides; k++) {
          const a = rot + (k / sides) * Math.PI * 2 + (rng() - 0.5) * 0.45
          const rr = radius * (0.65 + rng() * 0.45)
          pts.push([Math.cos(a) * rr, Math.sin(a) * rr])
        }

        for (const ox of [-s, 0, s]) {
          for (const oy of [-s, 0, s]) {
            const px = cx + ox
            const py = cy + oy
            if (px + radius < 0 || px - radius > s || py + radius < 0 || py - radius > s) continue

            ctx.fillStyle = fill
            ctx.beginPath()
            ctx.moveTo(px + pts[0][0], py + pts[0][1])
            for (let k = 1; k < pts.length; k++) {
              ctx.lineTo(px + pts[k][0], py + pts[k][1])
            }
            ctx.closePath()
            ctx.fill()

            bumpCtx.fillStyle = 'rgb(142,142,142)'
            bumpCtx.beginPath()
            bumpCtx.moveTo(px + pts[0][0], py + pts[0][1])
            for (let k = 1; k < pts.length; k++) {
              bumpCtx.lineTo(px + pts[k][0], py + pts[k][1])
            }
            bumpCtx.closePath()
            bumpCtx.fill()
          }
        }
      }
      break
    }

    case 'marble-tile':
    case 'soft-matte-tile': {
      paintMineralNoise(ctx, bumpCtx, baseRgb, rng, 30, 12, 400)
      // 有机大理石脉络
      for (let v = 0; v < 18; v++) {
        let x = rng() * s
        let y = rng() * s
        let angle = -0.7 + (rng() - 0.5) * 0.7
        const steps = 32 + Math.floor(rng() * 30)
        const baseWidth = 0.8 + rng() * 3.4
        ctx.strokeStyle = shiftRgb(accentRgb, (rng() - 0.5) * 20)
        ctx.lineCap = 'round'
        ctx.globalAlpha = 0.22 + rng() * 0.26

        for (let step = 0; step < steps; step++) {
          const nx = x + Math.cos(angle) * 14
          const ny = y + Math.sin(angle) * 14
          ctx.lineWidth = Math.max(0.5, baseWidth * (1 - step / (steps * 1.25)))
          for (const ox of [-s, 0, s]) {
            for (const oy of [-s, 0, s]) {
              ctx.beginPath()
              ctx.moveTo(x + ox, y + oy)
              ctx.lineTo(nx + ox, ny + oy)
              ctx.stroke()
            }
          }
          x = nx
          y = ny
          angle += (rng() - 0.5) * 0.45
        }
      }
      ctx.globalAlpha = 1

      // 2×2 大板微缝
      const grid = s / 2
      ctx.fillStyle = 'rgba(130, 128, 124, 0.35)'
      ctx.fillRect(0, 0, s, 2)
      ctx.fillRect(0, grid, s, 2)
      ctx.fillRect(0, 0, 2, s)
      ctx.fillRect(grid, 0, 2, s)

      bumpCtx.fillStyle = 'rgb(65,65,65)'
      bumpCtx.fillRect(0, 0, s, 3)
      bumpCtx.fillRect(0, grid, s, 3)
      bumpCtx.fillRect(0, 0, 3, s)
      bumpCtx.fillRect(grid, 0, 3, s)
      break
    }
  }

  return { colorCanvas, bumpCanvas }
}

export function getProceduralTextureSet(asset: MaterialAsset): ProceduralTextureSet {
  const cached = textureCache.get(asset.id)
  if (cached) return cached

  const { colorCanvas, bumpCanvas } = renderMaterialCanvases(asset)

  const map = new THREE.CanvasTexture(colorCanvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = THREE.RepeatWrapping
  map.wrapT = THREE.RepeatWrapping
  map.anisotropy = 16
  map.needsUpdate = true

  const bumpMap = new THREE.CanvasTexture(bumpCanvas)
  bumpMap.wrapS = THREE.RepeatWrapping
  bumpMap.wrapT = THREE.RepeatWrapping
  bumpMap.anisotropy = 8
  bumpMap.needsUpdate = true

  // 缩略图使用小尺寸 DataURL，避免占用过多内存
  const thumbCanvas = document.createElement('canvas')
  thumbCanvas.width = 96
  thumbCanvas.height = 96
  const tCtx = thumbCanvas.getContext('2d')!
  tCtx.drawImage(colorCanvas, 0, 0, 96, 96)
  const previewDataUrl = thumbCanvas.toDataURL('image/png')
  previewCache.set(asset.id, previewDataUrl)

  const result: ProceduralTextureSet = { map, bumpMap, previewDataUrl }
  textureCache.set(asset.id, result)
  return result
}

export function getMaterialSwatchPreview(asset: MaterialAsset): string {
  const cached = previewCache.get(asset.id)
  if (cached) return cached
  return getProceduralTextureSet(asset).previewDataUrl
}
