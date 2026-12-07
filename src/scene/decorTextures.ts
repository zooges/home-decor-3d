import * as THREE from 'three'
import { ARTWORK_OPTIONS } from '../catalog/decorElements'
import { resolvePublicUrl } from './useOptionalGltf'

export interface DecorPbrSet {
  map: THREE.Texture
  normalMap: THREE.Texture
  roughnessMap: THREE.Texture
}

const loader = new THREE.TextureLoader()
const pbrCache = new Map<string, DecorPbrSet>()
const artCache = new Map<string, THREE.CanvasTexture>()

function loadTiledTex(
  relPath: string,
  colorSpace: THREE.ColorSpace,
  repeat: [number, number]
): THREE.Texture {
  const tex = loader.load(resolvePublicUrl(relPath))
  tex.colorSpace = colorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repeat[0], repeat[1])
  tex.anisotropy = 16
  tex.needsUpdate = true
  return tex
}

const CALIBRATED_DIFF_MAP: Record<string, string> = {
  'textures/pbr/rough_linen': 'diff_light.jpg',
  'textures/pbr/poly_wool_herringbone': 'diff_light.jpg',
  'textures/pbr/white_plaster_02': 'diff_bright.jpg',
  'textures/pbr/clay_plaster': 'diff_bright.jpg',
}

const CALIBRATED_ROUGH_MAP: Record<string, string> = {
  'textures/pbr/rough_linen': 'rough_matte.jpg',
  'textures/pbr/poly_wool_herringbone': 'rough_matte.jpg',
  'textures/pbr/herringbone_parquet': 'rough_satin.jpg',
  'textures/pbr/laminate_floor_02': 'rough_satin.jpg',
  'textures/pbr/terrazzo_tiles': 'rough_honed.jpg',
  'textures/pbr/brown_leather': 'rough_satin.jpg',
  'textures/pbr/marble_01': 'rough_honed.jpg',
}

export function getDecorPbrSet(
  pbrDir: string,
  repeat: [number, number] = [2, 2]
): DecorPbrSet {
  const key = `${pbrDir}|${repeat[0]}x${repeat[1]}`
  const cached = pbrCache.get(key)
  if (cached) return cached

  const diffFile = CALIBRATED_DIFF_MAP[pbrDir] ?? 'diff.jpg'
  const roughFile = CALIBRATED_ROUGH_MAP[pbrDir] ?? 'rough.jpg'
  const set: DecorPbrSet = {
    map: loadTiledTex(`${pbrDir}/${diffFile}`, THREE.SRGBColorSpace, repeat),
    normalMap: loadTiledTex(`${pbrDir}/nor.jpg`, THREE.NoColorSpace, repeat),
    roughnessMap: loadTiledTex(`${pbrDir}/${roughFile}`, THREE.NoColorSpace, repeat),
  }
  pbrCache.set(key, set)
  return set
}

/**
 * 为未预展 UV 的内置精装网格补齐真实世界比例盒式 UV，确保实拍 PBR 纹理与法线精准平铺
 */
export function ensureWorldBoxUv(geometry: THREE.BufferGeometry, tileMeters = 1.8): void {
  if (geometry.getAttribute('uv')) return
  const pos = geometry.getAttribute('position')
  if (!pos) return
  if (!geometry.getAttribute('normal')) {
    geometry.computeVertexNormals()
  }
  const norm = geometry.getAttribute('normal')
  const uvs = new Float32Array(pos.count * 2)

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const nx = Math.abs(norm.getX(i))
    const ny = Math.abs(norm.getY(i))
    const nz = Math.abs(norm.getZ(i))

    let u = 0
    let v = 0
    if (ny >= nx && ny >= nz) {
      u = x / tileMeters
      v = z / tileMeters
    } else if (nx >= ny && nx >= nz) {
      u = z / tileMeters
      v = y / tileMeters
    } else {
      u = x / tileMeters
      v = y / tileMeters
    }
    uvs[i * 2] = u
    uvs[i * 2 + 1] = v
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
}

/**
 * 为电视背景墙面板生成 0..1 端到端 UV，既兼容自定义照片整幅满铺，也兼容岩板/大理石 PBR 纹理
 */
export function ensureNormalizedPanelUv(geometry: THREE.BufferGeometry): void {
  const pos = geometry.getAttribute('position')
  if (!pos) return
  geometry.computeBoundingBox()
  const bb = geometry.boundingBox
  if (!bb) return

  const spanX = Math.max(0.001, bb.max.x - bb.min.x)
  const spanY = Math.max(0.001, bb.max.y - bb.min.y)
  const spanZ = Math.max(0.001, bb.max.z - bb.min.z)
  const useZAsWidth = spanZ >= spanX

  const uvs = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const u = useZAsWidth ? 1 - (z - bb.min.z) / spanZ : (x - bb.min.x) / spanX
    const v = (y - bb.min.y) / spanY
    uvs[i * 2] = u
    uvs[i * 2 + 1] = v
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
}

/**
 * 为合并在同一网格中的多幅装饰画分别按独立连通块生成 0..1 居中画布 UV，每幅画完整呈现构图
 */
export function ensurePerIslandArtUv(geometry: THREE.BufferGeometry): void {
  const pos = geometry.getAttribute('position')
  if (!pos) return
  const index = geometry.getIndex()
  const count = pos.count

  // 按空间邻近把属于同一幅画的顶点归为同一组（每幅画之间相距 > 0.15m）
  const parent = new Int32Array(count)
  for (let i = 0; i < count; i++) parent[i] = i
  const find = (a: number): number => {
    while (parent[a] !== a) {
      parent[a] = parent[parent[a]]
      a = parent[a]
    }
    return a
  }
  const union = (a: number, b: number) => {
    const ra = find(a)
    const rb = find(b)
    if (ra !== rb) parent[ra] = rb
  }

  if (index) {
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i)
      const b = index.getX(i + 1)
      const c = index.getX(i + 2)
      union(a, b)
      union(b, c)
    }
  } else {
    for (let i = 0; i + 2 < count; i += 3) {
      union(i, i + 1)
      union(i + 1, i + 2)
    }
  }

  // 合并同位置但拆分了法线的顶点（同一幅画盒子的相邻面）
  const keyMap = new Map<string, number>()
  for (let i = 0; i < count; i++) {
    const k = `${Math.round(pos.getX(i) * 200)}_${Math.round(pos.getY(i) * 200)}_${Math.round(pos.getZ(i) * 200)}`
    const prev = keyMap.get(k)
    if (prev !== undefined) union(prev, i)
    else keyMap.set(k, i)
  }

  // 计算每幅独立画布的包围盒
  const boxes = new Map<
    number,
    { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number }
  >()
  for (let i = 0; i < count; i++) {
    const root = find(i)
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const b = boxes.get(root)
    if (!b) {
      boxes.set(root, { minX: x, maxX: x, minY: y, maxY: y, minZ: z, maxZ: z })
    } else {
      if (x < b.minX) b.minX = x
      if (x > b.maxX) b.maxX = x
      if (y < b.minY) b.minY = y
      if (y > b.maxY) b.maxY = y
      if (z < b.minZ) b.minZ = z
      if (z > b.maxZ) b.maxZ = z
    }
  }

  const uvs = new Float32Array(count * 2)
  for (let i = 0; i < count; i++) {
    const b = boxes.get(find(i))!
    const spanX = Math.max(0.001, b.maxX - b.minX)
    const spanY = Math.max(0.001, b.maxY - b.minY)
    const spanZ = Math.max(0.001, b.maxZ - b.minZ)
    const useZ = spanZ >= spanX
    const u = useZ
      ? (pos.getZ(i) - b.minZ) / spanZ
      : (pos.getX(i) - b.minX) / spanX
    const v = (pos.getY(i) - b.minY) / spanY
    uvs[i * 2] = u
    uvs[i * 2 + 1] = v
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
}

/**
 * 生成 4 套美术馆级高精装饰画纹理（带卡纸留白与细腻棉麻肌理）
 */
export function getBuiltInArtworkTexture(artworkId: string): THREE.CanvasTexture {
  const cached = artCache.get(artworkId)
  if (cached) return cached

  const opt = ARTWORK_OPTIONS.find((a) => a.id === artworkId) ?? ARTWORK_OPTIONS[0]
  const [bg, c1, c2, ink] = opt.palette

  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 1024
  const ctx = canvas.getContext('2d')!

  // 画廊级暖白卡纸底边
  ctx.fillStyle = '#f5f1e9'
  ctx.fillRect(0, 0, 768, 1024)

  // 画芯底色
  const padX = 76
  const padY = 92
  const innerW = 768 - padX * 2
  const innerH = 1024 - padY * 2
  ctx.fillStyle = bg
  ctx.fillRect(padX, padY, innerW, innerH)

  ctx.save()
  ctx.beginPath()
  ctx.rect(padX, padY, innerW, innerH)
  ctx.clip()

  if (opt.id === 'art-arch') {
    // 极简建筑光影拱门
    ctx.fillStyle = c1
    ctx.fillRect(padX, padY + innerH * 0.56, innerW, innerH * 0.44)
    ctx.fillStyle = c2
    ctx.beginPath()
    ctx.arc(384, padY + innerH * 0.46, 175, Math.PI, 0)
    ctx.lineTo(559, padY + innerH)
    ctx.lineTo(209, padY + innerH)
    ctx.closePath()
    ctx.fill()
    // 内拱高光切面
    ctx.fillStyle = bg
    ctx.beginPath()
    ctx.arc(412, padY + innerH * 0.52, 118, Math.PI, 0)
    ctx.lineTo(530, padY + innerH)
    ctx.lineTo(294, padY + innerH)
    ctx.closePath()
    ctx.fill()
    // 太阳微圆
    ctx.fillStyle = ink
    ctx.beginPath()
    ctx.arc(240, padY + 150, 34, 0, Math.PI * 2)
    ctx.fill()
  } else if (opt.id === 'art-ink') {
    // 新中式烟雨远山叠层
    const drawMountain = (yBase: number, amp: number, phase: number, fill: string) => {
      ctx.fillStyle = fill
      ctx.beginPath()
      ctx.moveTo(padX, padY + innerH)
      for (let x = padX; x <= padX + innerW; x += 12) {
        const t = (x - padX) / innerW
        const y =
          yBase -
          Math.sin(t * Math.PI * 1.45 + phase) * amp -
          Math.cos(t * Math.PI * 3.1 + phase * 1.7) * (amp * 0.34)
        ctx.lineTo(x, y)
      }
      ctx.lineTo(padX + innerW, padY + innerH)
      ctx.closePath()
      ctx.fill()
    }
    drawMountain(padY + innerH * 0.48, 86, 0.3, c1)
    drawMountain(padY + innerH * 0.64, 110, 1.5, c2)
    drawMountain(padY + innerH * 0.80, 92, 2.7, ink)
    // 暖红印章点缀
    ctx.fillStyle = '#b44f34'
    ctx.fillRect(padX + innerW - 74, padY + 72, 28, 28)
  } else if (opt.id === 'art-botanical') {
    // 静谧植物枝叶剪影
    ctx.fillStyle = c1
    ctx.beginPath()
    ctx.arc(410, padY + innerH * 0.44, 196, 0, Math.PI * 2)
    ctx.fill()

    ctx.strokeStyle = ink
    ctx.lineWidth = 7
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(260, padY + innerH - 36)
    ctx.quadraticCurveTo(370, padY + innerH * 0.56, 468, padY + 135)
    ctx.stroke()

    const leaves: Array<[number, number, number, number]> = [
      [335, 670, -0.75, 76],
      [378, 560, 0.55, 84],
      [395, 455, -0.68, 80],
      [430, 355, 0.48, 74],
      [446, 255, -0.58, 66],
      [468, 175, 0.28, 54],
    ]
    ctx.fillStyle = c2
    for (const [lx, ly, ang, len] of leaves) {
      ctx.save()
      ctx.translate(lx, ly)
      ctx.rotate(ang)
      ctx.beginPath()
      ctx.ellipse(len * 0.5, 0, len * 0.55, len * 0.24, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
  } else {
    // 默认：陶土抽象现代画
    ctx.fillStyle = c2
    ctx.beginPath()
    ctx.arc(335, padY + innerH * 0.36, 178, 0, Math.PI * 2)
    ctx.fill()

    ctx.fillStyle = c1
    ctx.beginPath()
    ctx.roundRect(236, padY + innerH * 0.46, 308, 345, [154, 154, 18, 18])
    ctx.fill()

    ctx.strokeStyle = ink
    ctx.lineWidth = 10
    ctx.beginPath()
    ctx.arc(420, padY + innerH * 0.50, 148, 0.2, Math.PI * 1.42)
    ctx.stroke()
  }

  ctx.restore()

  // 细微棉麻画布质感颗粒
  ctx.fillStyle = 'rgba(80, 68, 56, 0.025)'
  for (let y = 0; y < 1024; y += 6) {
    ctx.fillRect(0, y, 768, 1)
  }

  // 卡纸内压痕细线
  ctx.strokeStyle = 'rgba(60, 52, 44, 0.14)'
  ctx.lineWidth = 2
  ctx.strokeRect(padX, padY, innerW, innerH)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 16
  tex.needsUpdate = true
  artCache.set(artworkId, tex)
  return tex
}
