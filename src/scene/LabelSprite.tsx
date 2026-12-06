import { useEffect, useMemo } from 'react'
import * as THREE from 'three'

interface LabelSpriteProps {
  text: string
  subtext?: string
  position: [number, number, number]
  tone?: 'light' | 'dark'
  scale?: number
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + w - r, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + r)
  ctx.lineTo(x + w, y + h - r)
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  ctx.lineTo(x + r, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
}

/**
 * 纯 WebGL Sprite 标注组件：避免 drei <Html> 在 React 19 下卸载嵌套 Root 引发的同步卸载竞态报错
 */
export function LabelSprite({
  text,
  subtext,
  position,
  tone = 'light',
  scale = 1,
}: LabelSpriteProps) {
  const { texture, aspect } = useMemo(() => {
    const fontFamily =
      '"PingFang SC", "Hiragino Sans GB", "Noto Sans SC", system-ui, -apple-system, sans-serif'
    const padX = 24
    const height = 64
    const gap = subtext ? 12 : 0

    const measureCanvas = document.createElement('canvas')
    const mCtx = measureCanvas.getContext('2d')!
    mCtx.font = `600 28px ${fontFamily}`
    const mainW = mCtx.measureText(text).width
    let subW = 0
    if (subtext) {
      mCtx.font = `500 24px ${fontFamily}`
      subW = mCtx.measureText(subtext).width
    }

    const width = Math.ceil(padX * 2 + mainW + gap + subW)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')!

    const isDark = tone === 'dark'
    drawRoundedRect(ctx, 2, 2, width - 4, height - 4, isDark ? 30 : 14)
    ctx.fillStyle = isDark ? 'rgba(30, 28, 25, 0.90)' : 'rgba(251, 249, 245, 0.92)'
    ctx.fill()
    ctx.lineWidth = 2.5
    ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.16)' : '#c2b8a8'
    ctx.stroke()

    ctx.textBaseline = 'middle'
    ctx.font = `600 28px ${fontFamily}`
    ctx.fillStyle = isDark ? '#fbf9f5' : '#1e1c19'
    ctx.fillText(text, padX, height / 2 + 1)

    if (subtext) {
      ctx.font = `500 24px ${fontFamily}`
      ctx.fillStyle = isDark ? '#dcd5c8' : '#58524a'
      ctx.fillText(subtext, padX + mainW + gap, height / 2 + 1)
    }

    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.minFilter = THREE.LinearFilter
    tex.magFilter = THREE.LinearFilter
    tex.needsUpdate = true

    return { texture: tex, aspect: width / height }
  }, [subtext, text, tone])

  useEffect(() => {
    return () => {
      texture.dispose()
    }
  }, [texture])

  const spriteHeight = 0.28 * scale
  const spriteWidth = spriteHeight * aspect

  return (
    <sprite position={position} scale={[spriteWidth, spriteHeight, 1]} renderOrder={30}>
      <spriteMaterial
        map={texture}
        transparent
        depthTest={false}
        depthWrite={false}
      />
    </sprite>
  )
}
