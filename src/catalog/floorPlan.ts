import type { SurfaceId } from '../types/decor'

/**
 * 真实户型几何数据（依据户型图 IMG_8898.jpg，单位：米 m）
 * 方向：上北(-Z) 下南(+Z) 左西(-X) 右东(+X)
 * 总尺寸：宽 10.13m (2960+2870+1550+2750 = 6700+3430) × 深 11.67m (1890+1150+2340+4740+1550)
 * 室内净高：2.80m
 */
export const APARTMENT_DIMENSIONS = {
  width: 10.13,
  depth: 11.67,
  height: 2.8,
  cutawayHeight: 1.38,
  tileUnit: 2.8,
} as const

export function toWorldX(bpX: number): number {
  return bpX - APARTMENT_DIMENSIONS.width / 2
}

export function toWorldZ(bpZ: number): number {
  return bpZ - APARTMENT_DIMENSIONS.depth / 2
}

export interface FloorZoneSpec {
  id: string
  roomName: string
  surface: Extract<SurfaceId, 'floor' | 'bedroomFloor' | 'wetFloor'>
  x1: number
  z1: number
  x2: number
  z2: number
}

export interface CeilingZoneSpec {
  id: string
  x1: number
  z1: number
  x2: number
  z2: number
}

export interface RoomLabelSpec {
  id: string
  name: string
  area: string
  bpX: number
  bpZ: number
}

export interface WallOpeningSpec {
  type: 'window' | 'door' | 'arch'
  start: number
  end: number
  bottom: number
  top: number
  southPanoramic?: boolean
  isEntry?: boolean
}

export interface WallSpec {
  id: string
  x1: number
  z1: number
  x2: number
  z2: number
  thickness: number
  kind: 'exterior' | 'interior'
  /** 外墙朝室内的法线方向（用于朝内单面渲染，旋转观察自动背面剔除） */
  inwardNormal?: [number, number]
  openings?: WallOpeningSpec[]
}

export const FLOOR_ZONES: FloorZoneSpec[] = [
  // 客餐厅 + 玄关 + 过道（公共主地面）
  { id: 'foyer', roomName: '玄关', surface: 'floor', x1: 0, z1: 1.89, x2: 2.96, z2: 3.04 },
  { id: 'dining', roomName: '餐厅', surface: 'floor', x1: 0, z1: 3.04, x2: 2.96, z2: 5.38 },
  { id: 'living', roomName: '客厅', surface: 'floor', x1: 0, z1: 5.38, x2: 6.7, z2: 10.12 },
  { id: 'hall-north', roomName: '过道', surface: 'floor', x1: 5.83, z1: 4.32, x2: 7.38, z2: 5.38 },
  { id: 'hall-east', roomName: '过道', surface: 'floor', x1: 6.7, z1: 5.38, x2: 7.8, z2: 6.45 },

  // 三间卧室（卧室地面）
  { id: 'bed1', roomName: '次卧1', surface: 'bedroomFloor', x1: 2.96, z1: 2.37, x2: 5.83, z2: 5.38 },
  { id: 'bed2', roomName: '次卧2', surface: 'bedroomFloor', x1: 7.38, z1: 2.37, x2: 10.13, z2: 5.38 },
  { id: 'master-main', roomName: '主卧', surface: 'bedroomFloor', x1: 6.7, z1: 7.61, x2: 10.13, z2: 11.67 },
  { id: 'master-entry', roomName: '主卧入口', surface: 'bedroomFloor', x1: 6.7, z1: 6.45, x2: 7.8, z2: 7.61 },

  // 厨房、双卫与南向大阳台（厨卫阳台地砖）
  { id: 'kitchen', roomName: '厨房', surface: 'wetFloor', x1: 0, z1: 0, x2: 2.96, z2: 1.89 },
  { id: 'guest-bath', roomName: '客卫', surface: 'wetFloor', x1: 5.83, z1: 2.37, x2: 7.38, z2: 4.32 },
  { id: 'master-bath', roomName: '主卫', surface: 'wetFloor', x1: 7.8, z1: 5.38, x2: 10.13, z2: 7.61 },
  { id: 'balcony', roomName: '阳台', surface: 'wetFloor', x1: 0, z1: 10.12, x2: 6.7, z2: 11.67 },
]

export const CEILING_ZONES: CeilingZoneSpec[] = [
  { id: 'ceil-nw', x1: 0, z1: 0, x2: 2.96, z2: 2.37 },
  { id: 'ceil-main', x1: 0, z1: 2.37, x2: 10.13, z2: 11.67 },
]

export const ROOM_LABELS: RoomLabelSpec[] = [
  { id: 'lbl-kitchen', name: '厨房', area: '5.6㎡', bpX: 1.48, bpZ: 0.95 },
  { id: 'lbl-foyer', name: '玄关', area: '3.4㎡', bpX: 1.48, bpZ: 2.46 },
  { id: 'lbl-dining', name: '餐厅', area: '6.9㎡', bpX: 1.48, bpZ: 4.18 },
  { id: 'lbl-living', name: '客厅', area: '34.7㎡', bpX: 3.35, bpZ: 7.75 },
  { id: 'lbl-balcony', name: '阳台', area: '10.3㎡', bpX: 3.35, bpZ: 10.92 },
  { id: 'lbl-bed1', name: '次卧1', area: '8.6㎡', bpX: 4.4, bpZ: 3.88 },
  { id: 'lbl-gbath', name: '客卫', area: '3.0㎡', bpX: 6.6, bpZ: 3.35 },
  { id: 'lbl-bed2', name: '次卧2', area: '8.3㎡', bpX: 8.75, bpZ: 3.88 },
  { id: 'lbl-mbath', name: '主卫', area: '5.2㎡', bpX: 8.96, bpZ: 6.48 },
  { id: 'lbl-master', name: '主卧', area: '15.2㎡', bpX: 8.42, bpZ: 9.65 },
]

export const APARTMENT_WALLS: WallSpec[] = [
  // ===== 外墙（朝室内单面显示，旋转观察自动隐形不挡视线） =====
  {
    id: 'ext-west',
    x1: 0,
    z1: 0,
    x2: 0,
    z2: 11.67,
    thickness: 0.18,
    kind: 'exterior',
    inwardNormal: [1, 0],
    openings: [
      { type: 'door', start: 1.98, end: 2.94, bottom: 0, top: 2.15, isEntry: true },
    ],
  },
  {
    id: 'ext-kitchen-north',
    x1: 0,
    z1: 0,
    x2: 2.96,
    z2: 0,
    thickness: 0.18,
    kind: 'exterior',
    inwardNormal: [0, 1],
    openings: [
      { type: 'window', start: 0.88, end: 2.08, bottom: 0.96, top: 2.24 },
    ],
  },
  {
    id: 'ext-kitchen-east',
    x1: 2.96,
    z1: 0,
    x2: 2.96,
    z2: 2.37,
    thickness: 0.18,
    kind: 'exterior',
    inwardNormal: [-1, 0],
  },
  {
    id: 'ext-main-north',
    x1: 2.96,
    z1: 2.37,
    x2: 10.13,
    z2: 2.37,
    thickness: 0.18,
    kind: 'exterior',
    inwardNormal: [0, 1],
    openings: [
      // 次卧1 北窗
      { type: 'window', start: 0.68, end: 2.16, bottom: 0.72, top: 2.32 },
      // 客卫 北窗
      { type: 'window', start: 3.22, end: 4.02, bottom: 1.15, top: 2.25 },
      // 次卧2 北窗
      { type: 'window', start: 5.02, end: 6.54, bottom: 0.72, top: 2.32 },
    ],
  },
  {
    id: 'ext-east',
    x1: 10.13,
    z1: 2.37,
    x2: 10.13,
    z2: 11.67,
    thickness: 0.18,
    kind: 'exterior',
    inwardNormal: [-1, 0],
    openings: [
      // 主卫 东侧采光窗
      { type: 'window', start: 3.74, end: 4.5, bottom: 1.15, top: 2.25 },
    ],
  },
  {
    id: 'ext-south',
    x1: 0,
    z1: 11.67,
    x2: 10.13,
    z2: 11.67,
    thickness: 0.18,
    kind: 'exterior',
    inwardNormal: [0, -1],
    openings: [
      // 南向大阳台全景落地窗
      { type: 'window', start: 0.78, end: 6.56, bottom: 0.35, top: 2.52, southPanoramic: true },
      // 主卧南向宽景落地窗
      { type: 'window', start: 6.92, end: 9.88, bottom: 0.45, top: 2.48, southPanoramic: true },
    ],
  },

  // ===== 室内隔墙（双面饰面 + 顶面收口） =====
  {
    id: 'int-kitchen-south',
    x1: 0.06,
    z1: 1.89,
    x2: 2.9,
    z2: 1.89,
    thickness: 0.12,
    kind: 'interior',
    openings: [
      { type: 'arch', start: 0.56, end: 2.16, bottom: 0, top: 2.2 },
    ],
  },
  {
    id: 'int-bed1-west',
    x1: 2.96,
    z1: 2.37,
    x2: 2.96,
    z2: 5.38,
    thickness: 0.12,
    kind: 'interior',
  },
  {
    id: 'int-bed1-south',
    x1: 2.96,
    z1: 5.38,
    x2: 5.83,
    z2: 5.38,
    thickness: 0.12,
    kind: 'interior',
    openings: [
      { type: 'door', start: 1.76, end: 2.68, bottom: 0, top: 2.12 },
    ],
  },
  {
    id: 'int-bed1-east',
    x1: 5.83,
    z1: 2.42,
    x2: 5.83,
    z2: 5.38,
    thickness: 0.12,
    kind: 'interior',
  },
  {
    id: 'int-gbath-south',
    x1: 5.83,
    z1: 4.32,
    x2: 7.38,
    z2: 4.32,
    thickness: 0.12,
    kind: 'interior',
    openings: [
      { type: 'door', start: 0.66, end: 1.42, bottom: 0, top: 2.1 },
    ],
  },
  {
    id: 'int-gbath-east',
    x1: 7.38,
    z1: 2.42,
    x2: 7.38,
    z2: 4.32,
    thickness: 0.12,
    kind: 'interior',
  },
  {
    id: 'int-bed2-south',
    x1: 7.38,
    z1: 5.38,
    x2: 10.06,
    z2: 5.38,
    thickness: 0.12,
    kind: 'interior',
  },
  {
    id: 'int-mbath-west',
    x1: 7.8,
    z1: 5.38,
    x2: 7.8,
    z2: 7.61,
    thickness: 0.12,
    kind: 'interior',
    openings: [
      { type: 'door', start: 1.24, end: 2.06, bottom: 0, top: 2.1 },
    ],
  },
  {
    id: 'int-mbath-south',
    x1: 7.8,
    z1: 7.61,
    x2: 10.06,
    z2: 7.61,
    thickness: 0.12,
    kind: 'interior',
  },
  {
    id: 'int-master-west',
    x1: 6.7,
    z1: 6.45,
    x2: 6.7,
    z2: 11.61,
    thickness: 0.14,
    kind: 'interior',
  },
  {
    id: 'int-balcony-left',
    x1: 0.06,
    z1: 10.12,
    x2: 0.86,
    z2: 10.12,
    thickness: 0.14,
    kind: 'interior',
  },
  {
    id: 'int-balcony-right',
    x1: 6.24,
    z1: 10.12,
    x2: 6.7,
    z2: 10.12,
    thickness: 0.14,
    kind: 'interior',
  },
]
