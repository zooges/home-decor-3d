import * as THREE from 'three'

export interface MicroPbrMaps {
  map: THREE.CanvasTexture
  bumpMap: THREE.CanvasTexture
}

const mapCache = new Map<string, MicroPbrMaps>()
let artTextureCache: THREE.CanvasTexture | null = null
let tvArtworkCache: THREE.CanvasTexture | null = null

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

function makeTexturePair(
  key: string,
  size: number,
  repeat: [number, number],
  draw: (ctx: CanvasRenderingContext2D, bCtx: CanvasRenderingContext2D, s: number) => void
): MicroPbrMaps {
  const existing = mapCache.get(key)
  if (existing) return existing

  const cCanvas = document.createElement('canvas')
  cCanvas.width = size
  cCanvas.height = size
  const ctx = cCanvas.getContext('2d')!

  const bCanvas = document.createElement('canvas')
  bCanvas.width = size
  bCanvas.height = size
  const bCtx = bCanvas.getContext('2d')!

  draw(ctx, bCtx, size)

  const map = new THREE.CanvasTexture(cCanvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = THREE.RepeatWrapping
  map.wrapT = THREE.RepeatWrapping
  map.repeat.set(repeat[0], repeat[1])
  map.anisotropy = 8
  map.needsUpdate = true

  const bumpMap = new THREE.CanvasTexture(bCanvas)
  bumpMap.wrapS = THREE.RepeatWrapping
  bumpMap.wrapT = THREE.RepeatWrapping
  bumpMap.repeat.set(repeat[0], repeat[1])
  bumpMap.anisotropy = 4
  bumpMap.needsUpdate = true

  const result = { map, bumpMap }
  mapCache.set(key, result)
  return result
}

/**
 * 中性高亮棉麻/羊羔绒织物微纹理（与材质自身 BaseColor 相乘，保留原色相同时赋予真实织物触感）
 */
export function getFabricMicroPbr(): MicroPbrMaps {
  return makeTexturePair('micro-fabric', 512, [4.5, 4.5], (ctx, bCtx, s) => {
    const rng = createRng(104729)
    ctx.fillStyle = 'rgb(244,244,244)'
    ctx.fillRect(0, 0, s, s)
    bCtx.fillStyle = 'rgb(128,128,128)'
    bCtx.fillRect(0, 0, s, s)

    const step = 4
    for (let y = 0; y < s; y += step) {
      const rowShade = Math.round(234 + (rng() - 0.5) * 18)
      ctx.fillStyle = `rgb(${rowShade},${rowShade},${rowShade})`
      ctx.fillRect(0, y, s, 2)
      const bShade = Math.round(136 + (rng() - 0.5) * 28)
      bCtx.fillStyle = `rgb(${bShade},${bShade},${bShade})`
      bCtx.fillRect(0, y, s, 2)
    }
    for (let x = 0; x < s; x += step) {
      const colShade = Math.round(236 + (rng() - 0.5) * 20)
      ctx.fillStyle = `rgba(${colShade},${colShade},${colShade},0.55)`
      ctx.fillRect(x, 0, 2, s)
      const bShade = Math.round(118 + (rng() - 0.5) * 32)
      bCtx.fillStyle = `rgba(${bShade},${bShade},${bShade},0.6)`
      bCtx.fillRect(x, 0, 2, s)
    }
    // 细微亚麻纤维竹节感
    for (let i = 0; i < 600; i++) {
      const x = rng() * s
      const y = rng() * s
      const len = 6 + rng() * 18
      const d = rng() > 0.5 ? 250 : 216
      ctx.fillStyle = `rgba(${d},${d},${d},0.32)`
      ctx.fillRect(x, y, len, 1.5)
    }
  })
}

/**
 * 中性实木木纹微纹理（与橡木/胡桃木 BaseColor 相乘后呈现逼真天然木纤维）
 */
export function getWoodMicroPbr(): MicroPbrMaps {
  return makeTexturePair('micro-wood', 512, [2.2, 2.2], (ctx, bCtx, s) => {
    const rng = createRng(82341)
    ctx.fillStyle = 'rgb(242,242,242)'
    ctx.fillRect(0, 0, s, s)
    bCtx.fillStyle = 'rgb(128,128,128)'
    bCtx.fillRect(0, 0, s, s)

    for (let i = 0; i < 120; i++) {
      const y = (i / 120) * s
      const shade = Math.round(226 + (rng() - 0.5) * 38)
      const sway = (rng() - 0.5) * 14
      const lw = 1 + rng() * 3.5

      ctx.strokeStyle = `rgba(${shade},${shade},${shade},0.48)`
      ctx.lineWidth = lw
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.bezierCurveTo(s * 0.33, y + sway, s * 0.66, y - sway, s, y)
      ctx.stroke()

      const bVal = Math.round(128 + (shade - 226) * 1.4)
      bCtx.strokeStyle = `rgba(${bVal},${bVal},${bVal},0.55)`
      bCtx.lineWidth = lw
      bCtx.beginPath()
      bCtx.moveTo(0, y)
      bCtx.bezierCurveTo(s * 0.33, y + sway, s * 0.66, y - sway, s, y)
      bCtx.stroke()
    }
  })
}

/**
 * 羊毛圈绒编织地毯纹理（粗颗粒手工编织质感 + 柔和几何边界暗纹）
 */
export function getWoolRugPbr(): MicroPbrMaps {
  return makeTexturePair('micro-wool-rug', 512, [5, 5], (ctx, bCtx, s) => {
    const rng = createRng(33219)
    ctx.fillStyle = 'rgb(238,236,232)'
    ctx.fillRect(0, 0, s, s)
    bCtx.fillStyle = 'rgb(124,124,124)'
    bCtx.fillRect(0, 0, s, s)

    const cell = 6
    for (let y = 0; y < s; y += cell) {
      for (let x = 0; x < s; x += cell) {
        const v = Math.round(222 + (rng() - 0.5) * 34)
        ctx.fillStyle = `rgb(${v},${v - 1},${v - 3})`
        ctx.fillRect(x, y, cell - 1, cell - 1)
        const b = Math.round(128 + (v - 222) * 2.2)
        bCtx.fillStyle = `rgb(${b},${b},${b})`
        bCtx.fillRect(x, y, cell - 1, cell - 1)
      }
    }
    // 淡淡的经纬粗织线
    for (let y = 0; y < s; y += 32) {
      ctx.fillStyle = 'rgba(188,180,168,0.22)'
      ctx.fillRect(0, y, s, 2)
    }
  })
}

/**
 * 极简当代美术馆肌理装饰画贴图（用于餐厅与客厅西墙挂画）
 */
export function getGalleryArtworkTexture(): THREE.CanvasTexture {
  if (artTextureCache) return artTextureCache
  const s = 512
  const canvas = document.createElement('canvas')
  canvas.width = s
  canvas.height = s
  const ctx = canvas.getContext('2d')!

  // 暖米亚麻肌理画布底色
  ctx.fillStyle = '#ece6db'
  ctx.fillRect(0, 0, s, s)

  const rng = createRng(7711)
  for (let i = 0; i < 1800; i++) {
    const x = rng() * s
    const y = rng() * s
    const v = 228 + Math.round((rng() - 0.5) * 18)
    ctx.fillStyle = `rgba(${v},${v - 4},${v - 10},0.35)`
    ctx.fillRect(x, y, 2, 2)
  }

  // 柔和赤陶大地色块与弧形构图
  ctx.fillStyle = '#c9a68a'
  ctx.beginPath()
  ctx.arc(s * 0.36, s * 0.56, s * 0.24, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = '#a85f42'
  ctx.beginPath()
  ctx.ellipse(s * 0.62, s * 0.44, s * 0.20, s * 0.26, -0.35, 0, Math.PI * 2)
  ctx.fill()

  // 建筑极简炭墨线条
  ctx.strokeStyle = '#2d2925'
  ctx.lineWidth = 6
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(s * 0.18, s * 0.72)
  ctx.bezierCurveTo(s * 0.32, s * 0.28, s * 0.66, s * 0.78, s * 0.82, s * 0.30)
  ctx.stroke()

  ctx.strokeStyle = '#f5f1e8'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.arc(s * 0.52, s * 0.50, s * 0.15, 0.2, Math.PI * 1.4)
  ctx.stroke()

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.needsUpdate = true
  artTextureCache = tex
  return tex
}

/**
 * 画框艺术电视（Frame TV）优雅待机建筑艺术画贴图，取代死黑屏幕
 */
export function getTvArtworkTexture(): THREE.CanvasTexture {
  if (tvArtworkCache) return tvArtworkCache
  const w = 1024
  const h = 576
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!

  // 哑光博物馆卡纸外衬
  ctx.fillStyle = '#e7e1d6'
  ctx.fillRect(0, 0, w, h)

  // 内框微阴影线
  const padX = 76
  const padY = 52
  const iw = w - padX * 2
  const ih = h - padY * 2
  ctx.fillStyle = '#d4cbbd'
  ctx.fillRect(padX - 4, padY - 4, iw + 8, ih + 8)

  // 画面渐变：暖砂黄昏与远山湖面极简建筑摄影感
  const sky = ctx.createLinearGradient(0, padY, 0, padY + ih)
  sky.addColorStop(0, '#cfc5b7')
  sky.addColorStop(0.54, '#e3d5c2')
  sky.addColorStop(0.76, '#c7a98d')
  sky.addColorStop(1, '#5d544c')
  ctx.fillStyle = sky
  ctx.fillRect(padX, padY, iw, ih)

  // 柔和建筑光拱剪影
  ctx.fillStyle = 'rgba(247, 238, 224, 0.62)'
  ctx.beginPath()
  ctx.arc(w * 0.5, padY + ih * 0.52, ih * 0.34, Math.PI, 0)
  ctx.lineTo(w * 0.5 + ih * 0.34, padY + ih * 0.72)
  ctx.lineTo(w * 0.5 - ih * 0.34, padY + ih * 0.72)
  ctx.closePath()
  ctx.fill()

  // 远山与极简倒影地平线
  ctx.fillStyle = '#8b7968'
  ctx.beginPath()
  ctx.moveTo(padX, padY + ih * 0.72)
  ctx.quadraticCurveTo(w * 0.32, padY + ih * 0.58, w * 0.56, padY + ih * 0.69)
  ctx.quadraticCurveTo(w * 0.78, padY + ih * 0.78, padX + iw, padY + ih * 0.64)
  ctx.lineTo(padX + iw, padY + ih)
  ctx.lineTo(padX, padY + ih)
  ctx.closePath()
  ctx.fill()

  ctx.fillStyle = '#3f3832'
  ctx.fillRect(padX, padY + ih * 0.74, iw, ih * 0.26)

  // 细腻水波高光条
  ctx.fillStyle = 'rgba(240, 223, 198, 0.28)'
  for (let i = 0; i < 6; i++) {
    const ry = padY + ih * (0.78 + i * 0.032)
    const rw = iw * (0.38 - i * 0.04)
    ctx.fillRect(w * 0.5 - rw * 0.5, ry, rw, 3)
  }

  // 极细宣纸颗粒质感
  const rng = createRng(9931)
  for (let i = 0; i < 3200; i++) {
    const x = rng() * w
    const y = rng() * h
    const v = rng() > 0.5 ? 255 : 40
    ctx.fillStyle = `rgba(${v},${v},${v},0.03)`
    ctx.fillRect(x, y, 2, 2)
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.flipY = false
  tex.anisotropy = 8
  tex.needsUpdate = true
  tvArtworkCache = tex
  return tex
}

/**
 * 自动为 Blender GLB 中尚无贴图的内置材质叠加真实 PBR 微纹理
 */
export function enhanceModelMaterialsWithMicroPbr(root: THREE.Object3D): void {
  const fabricPbr = getFabricMicroPbr()
  const woodPbr = getWoodMicroPbr()
  const rugPbr = getWoolRugPbr()
  const artTex = getGalleryArtworkTexture()
  const tvTex = getTvArtworkTexture()

  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return
    const hasVertexColor = Boolean(node.geometry?.getAttribute('color'))
    const mats = Array.isArray(node.material) ? node.material : [node.material]
    for (const mat of mats) {
      if (!(mat instanceof THREE.MeshStandardMaterial)) continue
      const name = (mat.name || '').toLowerCase()

      if (mat.emissiveIntensity >= 0.8) {
        mat.toneMapped = false
      }
      // 启用 Blender Cycles 烘焙至 COLOR_0 的柔和暖调环境光遮蔽
      if (hasVertexColor && !name.includes('screen') && !name.includes('bulb') && !name.includes('glass')) {
        mat.vertexColors = true
      }

      if (mat.map) continue // 已有自带贴图时不覆盖

      if (name.includes('screen')) {
        mat.map = tvTex
        mat.emissiveMap = tvTex
        mat.emissive.set('#fff5e6')
        mat.emissiveIntensity = 0.24
        mat.color.set('#ffffff')
        mat.roughness = 0.16
        mat.metalness = 0.08
        mat.needsUpdate = true
      } else if (name.includes('art_canvas')) {
        mat.map = artTex
        mat.color.set('#ffffff')
        mat.roughness = 0.86
        mat.needsUpdate = true
      } else if (name.includes('rug')) {
        mat.map = rugPbr.map
        mat.bumpMap = rugPbr.bumpMap
        mat.bumpScale = 0.016
        mat.roughness = 0.96
        mat.needsUpdate = true
      } else if (name.includes('curtain')) {
        mat.map = fabricPbr.map
        mat.bumpMap = fabricPbr.bumpMap
        mat.bumpScale = 0.006
        mat.needsUpdate = true
      } else if (name.includes('fabric')) {
        mat.map = fabricPbr.map
        mat.bumpMap = fabricPbr.bumpMap
        mat.bumpScale = 0.009
        mat.needsUpdate = true
      } else if (
        name.includes('wood') ||
        name.includes('oak') ||
        name.includes('walnut') ||
        name.includes('door_leaf') ||
        name.includes('slat')
      ) {
        mat.map = woodPbr.map
        mat.bumpMap = woodPbr.bumpMap
        mat.bumpScale = 0.007
        mat.needsUpdate = true
      }
    }
  })
}
