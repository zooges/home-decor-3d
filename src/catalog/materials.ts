import type { MaterialAsset, MaterialGroup, SurfaceId } from '../types/decor'

export const SURFACE_LABELS: Record<SurfaceId, string> = {
  wall: '全屋墙面',
  floor: '客餐厅地面',
  bedroomFloor: '卧室地面',
  wetFloor: '厨卫阳台',
  ceiling: '全屋天花',
}

export const SURFACE_IDS: SurfaceId[] = [
  'wall',
  'floor',
  'bedroomFloor',
  'wetFloor',
  'ceiling',
]

export function getSurfaceMaterialGroup(surface: SurfaceId): MaterialGroup {
  if (surface === 'wall') return 'wall'
  if (surface === 'ceiling') return 'ceiling'
  return 'floor'
}

export const MATERIALS: MaterialAsset[] = [
  // 墙面材料（5 种）
  {
    id: 'wall-alabaster',
    name: '暖白微水泥',
    subtitle: '哑光细腻抹纹，柔和反光',
    surface: 'wall',
    color: '#ede8df',
    accentColor: '#dcd4c8',
    pattern: 'microcement',
    roughness: 0.88,
    metalness: 0.02,
    bumpScale: 0.012,
    repeat: [1, 1],
  },
  {
    id: 'wall-cream-plaster',
    name: '奶油艺术漆',
    subtitle: '浅杏石灰基质感，温润通透',
    surface: 'wall',
    color: '#e6d8c3',
    accentColor: '#d1be9f',
    pattern: 'plaster',
    roughness: 0.82,
    metalness: 0.02,
    bumpScale: 0.016,
    repeat: [1, 1],
  },
  {
    id: 'wall-slate-lime',
    name: '雾灰硅藻泥',
    subtitle: '低饱和蓝灰矿物颗粒面',
    surface: 'wall',
    color: '#9aa4aa',
    accentColor: '#818c93',
    pattern: 'limewash',
    roughness: 0.92,
    metalness: 0.01,
    bumpScale: 0.018,
    repeat: [1, 1],
  },
  {
    id: 'wall-sage-panel',
    name: '莫兰迪绿护墙板',
    subtitle: '法式竖向装饰线板，半哑漆面',
    surface: 'wall',
    color: '#7a8c7e',
    accentColor: '#5c6e60',
    pattern: 'wainscoting',
    roughness: 0.62,
    metalness: 0.04,
    bumpScale: 0.032,
    repeat: [1.5, 1],
  },
  {
    id: 'wall-oak-slats',
    name: '原木声学格栅',
    subtitle: '浅橡木竖条配深灰吸音底衬',
    surface: 'wall',
    color: '#b88d61',
    accentColor: '#373431',
    pattern: 'oak-slats',
    roughness: 0.64,
    metalness: 0.03,
    bumpScale: 0.04,
    repeat: [1.8, 1],
  },

  // 地面材料（5 种，客餐厅 / 卧室 / 厨卫阳台通用）
  {
    id: 'floor-carrara-marble',
    name: '爵士白大理石砖',
    subtitle: '大板浅灰石纹，高光抛釉质感',
    surface: 'floor',
    color: '#ebe7de',
    accentColor: '#c3bbb0',
    pattern: 'marble-tile',
    roughness: 0.22,
    metalness: 0.06,
    bumpScale: 0.01,
    repeat: [1.5, 1.5],
  },
  {
    id: 'floor-herringbone-oak',
    name: '人字拼浅橡木',
    subtitle: '天然白橡木纹，经典人字拼花',
    surface: 'floor',
    color: '#c7a47c',
    accentColor: '#a47e54',
    pattern: 'herringbone-wood',
    roughness: 0.46,
    metalness: 0.03,
    bumpScale: 0.018,
    repeat: [1.6, 1.6],
  },
  {
    id: 'floor-walnut-plank',
    name: '胡桃木实木地板',
    subtitle: '北美黑胡桃直铺，丝绒木蜡油',
    surface: 'floor',
    color: '#6b4c38',
    accentColor: '#4c3424',
    pattern: 'plank-wood',
    roughness: 0.42,
    metalness: 0.04,
    bumpScale: 0.02,
    repeat: [1.5, 1.5],
  },
  {
    id: 'floor-terrazzo',
    name: '浅灰水磨石',
    subtitle: '暖白基底嵌矿物石粒，耐磨防滑',
    surface: 'floor',
    color: '#d8d5ce',
    accentColor: '#8d8880',
    pattern: 'terrazzo',
    roughness: 0.36,
    metalness: 0.05,
    bumpScale: 0.012,
    repeat: [1.8, 1.8],
  },
  {
    id: 'floor-warm-concrete',
    name: '暖灰微水泥地面',
    subtitle: '无缝一体地面，极简侘寂风',
    surface: 'floor',
    color: '#aba69c',
    accentColor: '#918c82',
    pattern: 'microcement',
    roughness: 0.62,
    metalness: 0.03,
    bumpScale: 0.015,
    repeat: [1.2, 1.2],
  },

  // 天花材料（3 种）
  {
    id: 'ceiling-pure-white',
    name: '纯白哑光乳胶漆',
    subtitle: '经典建筑顶面，柔和漫反射',
    surface: 'ceiling',
    color: '#f5f4f0',
    accentColor: '#e9e7e0',
    pattern: 'matte-paint',
    roughness: 0.94,
    metalness: 0,
    bumpScale: 0.005,
    repeat: [1, 1],
  },
  {
    id: 'ceiling-ivory-plaster',
    name: '暖杏艺术灰泥',
    subtitle: '与墙面一体的温暖顶面肌理',
    surface: 'ceiling',
    color: '#eae1d3',
    accentColor: '#d9cdb9',
    pattern: 'plaster',
    roughness: 0.88,
    metalness: 0.01,
    bumpScale: 0.01,
    repeat: [1, 1],
  },
  {
    id: 'ceiling-light-oak',
    name: '浅橡木饰面吊顶',
    subtitle: '温润通长木饰面，度假感顶面',
    surface: 'ceiling',
    color: '#caa781',
    accentColor: '#a6825b',
    pattern: 'timber-ceiling',
    roughness: 0.58,
    metalness: 0.02,
    bumpScale: 0.018,
    repeat: [1.4, 1.4],
  },
]

// 默认分区配材与户型图视觉分区高度呼应：客餐厅暖白大理石砖、三间卧室浅橡木地板、厨卫阳台水磨石
export const DEFAULT_SURFACE_MATERIAL: Record<SurfaceId, string> = {
  wall: 'wall-alabaster',
  floor: 'floor-carrara-marble',
  bedroomFloor: 'floor-herringbone-oak',
  wetFloor: 'floor-terrazzo',
  ceiling: 'ceiling-pure-white',
}

export const DEFAULT_SURFACE_REPEAT: Record<SurfaceId, [number, number]> = {
  wall: [...getMaterialOrFallback('wall-alabaster', 'wall').repeat] as [number, number],
  floor: [...getMaterialOrFallback('floor-carrara-marble', 'floor').repeat] as [number, number],
  bedroomFloor: [...getMaterialOrFallback('floor-herringbone-oak', 'bedroomFloor').repeat] as [
    number,
    number,
  ],
  wetFloor: [...getMaterialOrFallback('floor-terrazzo', 'wetFloor').repeat] as [number, number],
  ceiling: [...getMaterialOrFallback('ceiling-pure-white', 'ceiling').repeat] as [number, number],
}

export function getMaterialById(id: string): MaterialAsset | undefined {
  return MATERIALS.find((item) => item.id === id)
}

export function getMaterialOrFallback(id: string, surface?: SurfaceId): MaterialAsset {
  const found = getMaterialById(id)
  if (found && (!surface || found.surface === getSurfaceMaterialGroup(surface))) {
    return found
  }
  const fallbackId = surface ? DEFAULT_SURFACE_MATERIAL[surface] : DEFAULT_SURFACE_MATERIAL.wall
  return getMaterialById(fallbackId) ?? MATERIALS[0]
}

export function getMaterialsBySurface(surface: SurfaceId): MaterialAsset[] {
  const group = getSurfaceMaterialGroup(surface)
  return MATERIALS.filter((item) => item.surface === group)
}
