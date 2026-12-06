import * as THREE from 'three'
import { resolvePublicUrl } from './useOptionalGltf'

export interface RealPbrPack {
  map: THREE.Texture
  normalMap: THREE.Texture
  roughnessMap: THREE.Texture
}

const pbrPackCache = new Map<string, RealPbrPack>()
const loader = new THREE.TextureLoader()
let artTextureCache: THREE.CanvasTexture | null = null
let tvArtworkCache: THREE.CanvasTexture | null = null

function loadTiledTex(relPath: string, repeat: [number, number], isColor: boolean): THREE.Texture {
  const tex = loader.load(resolvePublicUrl(relPath))
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repeat[0], repeat[1])
  tex.anisotropy = 8
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace
  }
  return tex
}

function getRealPbrPack(folder: string, repeat: [number, number]): RealPbrPack {
  const key = `${folder}:${repeat[0]}x${repeat[1]}`
  const existing = pbrPackCache.get(key)
  if (existing) return existing

  const pack: RealPbrPack = {
    map: loadTiledTex(`/textures/pbr/${folder}/diff.jpg`, repeat, true),
    normalMap: loadTiledTex(`/textures/pbr/${folder}/nor.jpg`, repeat, false),
    roughnessMap: loadTiledTex(`/textures/pbr/${folder}/rough.jpg`, repeat, false),
  }
  pbrPackCache.set(key, pack)
  return pack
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

  ctx.fillStyle = '#c9a68a'
  ctx.beginPath()
  ctx.arc(s * 0.36, s * 0.56, s * 0.24, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = '#a85f42'
  ctx.beginPath()
  ctx.ellipse(s * 0.62, s * 0.44, s * 0.2, s * 0.26, -0.35, 0, Math.PI * 2)
  ctx.fill()

  ctx.strokeStyle = '#2d2925'
  ctx.lineWidth = 6
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(s * 0.18, s * 0.72)
  ctx.bezierCurveTo(s * 0.32, s * 0.28, s * 0.66, s * 0.78, s * 0.82, s * 0.3)
  ctx.stroke()

  ctx.strokeStyle = '#f5f1e8'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.arc(s * 0.52, s * 0.5, s * 0.15, 0.2, Math.PI * 1.4)
  ctx.stroke()

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.needsUpdate = true
  artTextureCache = tex
  return tex
}

/**
 * 画框艺术电视（Frame TV）优雅待机建筑艺术画贴图
 */
export function getTvArtworkTexture(): THREE.CanvasTexture {
  if (tvArtworkCache) return tvArtworkCache
  const w = 1024
  const h = 576
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = '#e7e1d6'
  ctx.fillRect(0, 0, w, h)

  const padX = 76
  const padY = 52
  const iw = w - padX * 2
  const ih = h - padY * 2
  ctx.fillStyle = '#d4cbbd'
  ctx.fillRect(padX - 4, padY - 4, iw + 8, ih + 8)

  const sky = ctx.createLinearGradient(0, padY, 0, padY + ih)
  sky.addColorStop(0, '#cfc5b7')
  sky.addColorStop(0.54, '#e3d5c2')
  sky.addColorStop(0.76, '#c7a98d')
  sky.addColorStop(1, '#5d544c')
  ctx.fillStyle = sky
  ctx.fillRect(padX, padY, iw, ih)

  ctx.fillStyle = 'rgba(247, 238, 224, 0.62)'
  ctx.beginPath()
  ctx.arc(w * 0.5, padY + ih * 0.52, ih * 0.34, Math.PI, 0)
  ctx.lineTo(w * 0.5 + ih * 0.34, padY + ih * 0.72)
  ctx.lineTo(w * 0.5 - ih * 0.34, padY + ih * 0.72)
  ctx.closePath()
  ctx.fill()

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

  ctx.fillStyle = 'rgba(240, 223, 198, 0.28)'
  for (let i = 0; i < 6; i++) {
    const ry = padY + ih * (0.78 + i * 0.032)
    const rw = iw * (0.38 - i * 0.04)
    ctx.fillRect(w * 0.5 - rw * 0.5, ry, rw, 3)
  }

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
 * 为尚未自带贴图的 Blender 模型材质绑定 Poly Haven CC0 实拍 PBR 法线、粗糙度与纹理
 * （已自带实拍扫描贴图的 Poly Haven 高模原样保留其原始 1K/2K 艺术贴图）
 */
export function enhanceModelMaterialsWithMicroPbr(root: THREE.Object3D): void {
  const linenPack = getRealPbrPack('rough_linen', [4.2, 4.2])
  const rugPack = getRealPbrPack('poly_wool_herringbone', [4.5, 4.5])
  const oakPack = getRealPbrPack('laminate_floor_03', [1.6, 1.6])
  const walnutPack = getRealPbrPack('mocha_oak_veneer', [1.8, 1.8])
  const leatherPack = getRealPbrPack('brown_leather', [2.8, 2.8])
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
      if (
        hasVertexColor &&
        !name.includes('screen') &&
        !name.includes('bulb') &&
        !name.includes('glass')
      ) {
        mat.vertexColors = true
      }

      // Poly Haven 导入的高模已自带完整实拍扫描 PBR 贴图，直接保留原貌！
      if (mat.map) {
        mat.envMapIntensity = 1.0
        continue
      }

      if (name.includes('screen')) {
        mat.map = tvTex
        mat.emissiveMap = tvTex
        mat.emissive.set('#fff5e6')
        mat.emissiveIntensity = 0.22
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
        mat.map = rugPack.map
        mat.normalMap = rugPack.normalMap
        mat.normalScale.set(0.85, 0.85)
        mat.roughnessMap = rugPack.roughnessMap
        mat.color.set('#f0ebe2')
        mat.roughness = 0.96
        mat.needsUpdate = true
      } else if (name.includes('leather')) {
        mat.normalMap = leatherPack.normalMap
        mat.normalScale.set(0.65, 0.65)
        mat.roughnessMap = leatherPack.roughnessMap
        mat.roughness = 0.72
        mat.needsUpdate = true
      } else if (name.includes('curtain')) {
        mat.normalMap = linenPack.normalMap
        mat.normalScale.set(0.55, 0.55)
        mat.roughnessMap = linenPack.roughnessMap
        mat.roughness = 0.95
        mat.needsUpdate = true
      } else if (name.includes('fabric')) {
        // 保留设计师米白/赤陶/雾绿色彩，同时注入实拍亚麻织物三维法线与粗糙度细节
        mat.normalMap = linenPack.normalMap
        mat.normalScale.set(0.72, 0.72)
        mat.roughnessMap = linenPack.roughnessMap
        mat.roughness = 0.94
        mat.needsUpdate = true
      } else if (name.includes('walnut') || name.includes('entry_door')) {
        mat.map = walnutPack.map
        mat.normalMap = walnutPack.normalMap
        mat.normalScale.set(0.5, 0.5)
        mat.roughnessMap = walnutPack.roughnessMap
        mat.color.set('#d8c4b0')
        mat.roughness = 0.86
        mat.needsUpdate = true
      } else if (name.includes('door_leaf')) {
        // 极简高定免漆哑光暖沙色室内房门（细腻木纹法线，拒绝发红偏色）
        mat.normalMap = oakPack.normalMap
        mat.normalScale.set(0.22, 0.22)
        mat.roughnessMap = oakPack.roughnessMap
        mat.color.set('#e5ddd1')
        mat.roughness = 0.62
        mat.needsUpdate = true
      } else if (name.includes('wood') || name.includes('oak') || name.includes('slat')) {
        mat.map = oakPack.map
        mat.normalMap = oakPack.normalMap
        mat.normalScale.set(0.42, 0.42)
        mat.roughnessMap = oakPack.roughnessMap
        mat.color.set('#f5eadc')
        mat.roughness = 0.78
        mat.needsUpdate = true
      }
    }
  })
}
