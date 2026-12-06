import type { SurfaceId } from '../types/decor'

/**
 * 真实户型几何数据（依据户型图 IMG_8898.jpg，单位：米 m）
 * 建筑面积：约 136㎡（户型图各房间实测套内净使用面积合计 101.2㎡，按标准高层约 74.4% 得房率折合 136㎡ 三室两厅）
 * 方向：上北(-Z) 下南(+Z) 左西(-X) 右东(+X)
 * 总尺寸：宽 10.13m (2960+2870+1550+2750 = 6700+3430) × 深 11.67m (1890+1150+2340+4740+1550)
 * 毛坯层高：2.90m（结构净高，铺设地砖/地暖及局部吊顶后实装净高约 2.74~2.82m）
 */
export const APARTMENT_AREA_SUMMARY = {
  grossSqm: 136,
  netSqm: 101.2,
  efficiencyPct: 74.4,
  ceilingHeightM: 2.9,
} as const
export const APARTMENT_DIMENSIONS = {
  width: 10.13,
  depth: 11.67,
  height: 2.9,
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

export interface RoomSpec {
  id: string
  name: string
  areaSqm: number
  widthM: number
  depthM: number
  heightM: number
  perimeterM: number
  surface: Extract<SurfaceId, 'floor' | 'bedroomFloor' | 'wetFloor'>
  orientation: string
  highlights: string
  vrBpX: number
  vrBpZ: number
  vrYaw: number
  /** 户型图坐标区间 [x1, z1, x2, z2]，用于点击地板时精确匹配所在房间 */
  zones: Array<[number, number, number, number]>
}

export const ROOM_SPECS: RoomSpec[] = [
  {
    id: 'living',
    name: '客厅（含过道）',
    areaSqm: 34.7,
    widthM: 6.7,
    depthM: 4.74,
    heightM: 2.9,
    perimeterM: 22.88,
    surface: 'floor',
    orientation: '南向宽景大横厅',
    highlights: '6.70m 超宽开间直连南阳台，配 3.26m 岩板格栅电视墙与悬浮水吧柜',
    vrBpX: 1.65,
    vrBpZ: 10.35,
    vrYaw: -0.68,
    zones: [
      [0, 5.38, 6.7, 10.12],
      [5.83, 4.32, 7.38, 5.38],
      [6.7, 5.38, 7.8, 6.45],
    ],
  },
  {
    id: 'balcony',
    name: '南向大阳台',
    areaSqm: 10.3,
    widthM: 6.7,
    depthM: 1.55,
    heightM: 2.9,
    perimeterM: 16.5,
    surface: 'wetFloor',
    orientation: '正南向全景落地窗',
    highlights: '6.70m 全景采光面，含洗衣机家政位与大型盆栽绿植区',
    vrBpX: 3.6,
    vrBpZ: 10.85,
    vrYaw: 0.25,
    zones: [[0, 10.12, 6.7, 11.67]],
  },
  {
    id: 'dining',
    name: '餐厅',
    areaSqm: 6.9,
    widthM: 2.96,
    depthM: 2.34,
    heightM: 2.9,
    perimeterM: 10.6,
    surface: 'floor',
    orientation: '客餐厅南北通透',
    highlights: '紧邻厨房与客厅动线，可摆 1.68m 实木餐桌四至六人位',
    vrBpX: 1.65,
    vrBpZ: 6.15,
    vrYaw: 0.08,
    zones: [[0, 3.04, 2.96, 5.38]],
  },
  {
    id: 'foyer',
    name: '入户玄关',
    areaSqm: 3.4,
    widthM: 2.96,
    depthM: 1.15,
    heightM: 2.9,
    perimeterM: 8.22,
    surface: 'floor',
    orientation: '西侧入户动线',
    highlights: '独立过渡玄关区，可做通顶鞋柜与换鞋凳收纳',
    vrBpX: 1.48,
    vrBpZ: 2.55,
    vrYaw: Math.PI,
    zones: [[0, 1.89, 2.96, 3.04]],
  },
  {
    id: 'kitchen',
    name: '厨房',
    areaSqm: 5.6,
    widthM: 2.96,
    depthM: 1.89,
    heightM: 2.9,
    perimeterM: 9.7,
    surface: 'wetFloor',
    orientation: '北向明窗',
    highlights: 'U/L 型明厨操作台，配双门嵌入式冰箱位与独立采光窗',
    vrBpX: 1.48,
    vrBpZ: 1.52,
    vrYaw: 0.12,
    zones: [[0, 0, 2.96, 1.89]],
  },
  {
    id: 'master',
    name: '主卧套间',
    areaSqm: 15.2,
    widthM: 3.43,
    depthM: 4.06,
    heightM: 2.9,
    perimeterM: 14.98,
    surface: 'bedroomFloor',
    orientation: '南向宽景飘窗',
    highlights: '自带独卫与通顶大衣柜，可舒展摆放 1.8m 双人床及双床头柜',
    vrBpX: 7.58,
    vrBpZ: 11.08,
    vrYaw: -0.58,
    zones: [
      [6.7, 7.61, 10.13, 11.67],
      [6.7, 6.45, 7.8, 7.61],
    ],
  },
  {
    id: 'masterBath',
    name: '主卧卫浴',
    areaSqm: 5.2,
    widthM: 2.33,
    depthM: 2.23,
    heightM: 2.9,
    perimeterM: 9.12,
    surface: 'wetFloor',
    orientation: '东向明窗',
    highlights: '干湿分离独立淋浴间 + 宽台面浴室柜，采光通风俱佳',
    vrBpX: 8.2,
    vrBpZ: 6.75,
    vrYaw: -1.1,
    zones: [[7.8, 5.38, 10.13, 7.61]],
  },
  {
    id: 'bed1',
    name: '北向次卧 1',
    areaSqm: 8.6,
    widthM: 2.87,
    depthM: 3.02,
    heightM: 2.9,
    perimeterM: 11.78,
    surface: 'bedroomFloor',
    orientation: '北向明窗',
    highlights: '方正实用格局，配嵌入式通顶衣柜，适合作为儿童房或客房',
    vrBpX: 5.0,
    vrBpZ: 4.85,
    vrYaw: 0.65,
    zones: [[2.96, 2.37, 5.83, 5.38]],
  },
  {
    id: 'guestBath',
    name: '公共客卫',
    areaSqm: 3.0,
    widthM: 1.55,
    depthM: 1.95,
    heightM: 2.9,
    perimeterM: 7.0,
    surface: 'wetFloor',
    orientation: '北向明窗',
    highlights: '干湿分离明卫，紧邻两个北向次卧与客厅公区',
    vrBpX: 6.6,
    vrBpZ: 3.72,
    vrYaw: 0,
    zones: [[5.83, 2.37, 7.38, 4.32]],
  },
  {
    id: 'bed2',
    name: '北向次卧 2',
    areaSqm: 8.3,
    widthM: 2.75,
    depthM: 3.02,
    heightM: 2.9,
    perimeterM: 11.54,
    surface: 'bedroomFloor',
    orientation: '北向明窗',
    highlights: '安静独立东北角次卧，可作书房兼次卧多功能房',
    vrBpX: 7.75,
    vrBpZ: 4.85,
    vrYaw: -0.65,
    zones: [[7.38, 2.37, 10.13, 5.38]],
  },
]

export function getRoomById(roomId: string): RoomSpec | undefined {
  return ROOM_SPECS.find((room) => room.id === roomId)
}

export function getRoomAtWorldPos(worldX: number, worldZ: number): RoomSpec | null {
  const bpX = worldX + APARTMENT_DIMENSIONS.width / 2
  const bpZ = worldZ + APARTMENT_DIMENSIONS.depth / 2
  for (const room of ROOM_SPECS) {
    for (const [x1, z1, x2, z2] of room.zones) {
      if (bpX >= x1 - 0.05 && bpX <= x2 + 0.05 && bpZ >= z1 - 0.05 && bpZ <= z2 + 0.05) {
        return room
      }
    }
  }
  return null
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
      { type: 'window', start: 0.68, end: 2.16, bottom: 0.72, top: 2.4 },
      // 客卫 北窗
      { type: 'window', start: 3.22, end: 4.02, bottom: 1.15, top: 2.3 },
      // 次卧2 北窗
      { type: 'window', start: 5.02, end: 6.54, bottom: 0.72, top: 2.4 },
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
      { type: 'window', start: 3.74, end: 4.5, bottom: 1.15, top: 2.3 },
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
      { type: 'window', start: 0.78, end: 6.56, bottom: 0.35, top: 2.62, southPanoramic: true },
      // 主卧南向宽景落地窗
      { type: 'window', start: 6.92, end: 9.88, bottom: 0.45, top: 2.58, southPanoramic: true },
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
