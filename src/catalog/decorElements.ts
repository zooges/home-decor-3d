import type { BuiltInDecorId, DecorFinishState } from '../types/decor'

export interface DecorFinishOption {
  id: string
  name: string
  subtitle: string
  swatch: string
  color: string
  roughness: number
  metalness: number
  /** 可选实拍 PBR 纹理目录，如 /textures/pbr/marble_01 */
  pbrDir?: string
  /** 仅注入实拍法线与粗糙度贴图（用于织物/纯色面，保留精准色卡色彩） */
  normalOnly?: boolean
  repeat?: [number, number]
  hidden?: boolean
}

export interface BuiltInDecorSpec {
  id: BuiltInDecorId
  name: string
  shortName: string
  roomName: string
  dimensionsText: string
  areaText: string
  elevationText: string
  structureDesc: string
  supportsUpload?: boolean
}

export const DEFAULT_DECOR_FINISH: DecorFinishState = {
  tvWallPanel: 'tv-marble-warm',
  tvWallSlats: 'slat-oak',
  tvWallLedOn: true,
  curtainStyle: 'curtain-oat',
  rugStyle: 'rug-wool-oat',
  wardrobeStyle: 'wardrobe-ivory',
  sideboardStyle: 'sideboard-oak',
  artworkStyle: 'art-terracotta',
}

export const BUILTIN_DECOR_IDS: BuiltInDecorId[] = [
  'tvWall',
  'curtain',
  'rug',
  'wardrobe',
  'sideboard',
  'artwork',
  'chandelier',
]

export const BUILTIN_DECOR_SPECS: Record<BuiltInDecorId, BuiltInDecorSpec> = {
  tvWall: {
    id: 'tvWall',
    name: '客厅电视背景墙',
    shortName: '电视墙',
    roomName: '客厅（西主墙）',
    dimensionsText: '总宽 324 × 高 267 cm（中岩板 214 × 267 cm）',
    areaText: '8.65 ㎡（含两侧实木格栅 2.94 ㎡）',
    elevationText: '距地 8 cm 起至边吊下沿 275 cm（适配 2.90m 毛坯层高）',
    structureDesc: '西墙居中岩板饰面板 + 两侧竖向实木格栅 + 双侧嵌入式洗墙灯带（正对居中沙发）',
    supportsUpload: true,
  },
  curtain: {
    id: 'curtain',
    name: '全屋落地窗帘（客厅+主卧）',
    shortName: '落地窗帘',
    roomName: '阳台全景窗 · 主卧宽景窗',
    dimensionsText: '客厅宽 632 × 高 276 cm · 主卧宽 328 × 高 276 cm',
    areaText: '双倍褶皱总用布量约 19.2 米',
    elevationText: '暗藏于 2.76~2.90 m 顶装窗帘盒内（离地缝 2 cm）',
    structureDesc: '双层配置：外层高密遮光布帘 + 内层半透白纱帘，可换色或收起隐藏',
  },
  rug: {
    id: 'rug',
    name: '客厅与主卧软装地毯',
    shortName: '软装地毯',
    roomName: '客厅沙发区 · 主卧床尾区',
    dimensionsText: '客厅 320 × 230 cm · 主卧 240 × 170 cm',
    areaText: '合计铺设 11.44 ㎡',
    elevationText: '毯厚 1.6 cm，短绒防滑静音底背',
    structureDesc: '手工编织短绒羊毛地毯，实拍织纹法线，可一键切换花色或隐藏',
  },
  wardrobe: {
    id: 'wardrobe',
    name: '全屋定制通顶衣柜与厨卫柜',
    shortName: '衣柜橱柜',
    roomName: '主卧 · 次卧1 · 次卧2 · 厨房 · 双卫',
    dimensionsText: '通顶高 274 cm × 进深 60 cm（齐平 2.76 m 卧室边吊）',
    areaText: '全屋柜体投影面积约 25.5 ㎡',
    elevationText: '免拉手/极简古铜长拉手，适配 2.90 m 毛坯层高',
    structureDesc: '含三间卧室通顶衣柜、U 型厨房地柜吊柜及双卫悬空浴室柜门板',
  },
  sideboard: {
    id: 'sideboard',
    name: '客厅东墙悬浮餐边水吧柜',
    shortName: '餐边水吧柜',
    roomName: '客餐厅（沙发后东墙）',
    dimensionsText: '宽 280 × 深 42 × 高 84 cm',
    areaText: '台面操作面积 1.18 ㎡',
    elevationText: '离地 18 cm 悬浮设计，紧邻沙发后餐桌动线',
    structureDesc: '实木柜体配天然石材台面与咖啡水吧摆件，可换色或删除',
  },
  artwork: {
    id: 'artwork',
    name: '客餐厅墙面装饰挂画',
    shortName: '墙面挂画',
    roomName: '客厅沙发背景墙 · 餐厅主墙',
    dimensionsText: '客厅双联画 90×120 cm · 餐厅单幅 75×100 cm',
    areaText: '共 3 幅实木窄框装裱画作',
    elevationText: '画芯中心距地 155 cm（黄金视平线）',
    structureDesc: '细黑金属/橡木外框配棉麻肌理画布，支持换内置画作或上传自定义照片',
    supportsUpload: true,
  },
  chandelier: {
    id: 'chandelier',
    name: '全屋主吊灯与建筑顶灯',
    shortName: '顶灯吊灯',
    roomName: '客厅 · 餐厅 · 主卧',
    dimensionsText: '适配 2.90 m 毛坯层高 · 餐厅吊灯距地 208 cm · 客厅主灯距顶 3~46 cm',
    areaText: '3 组联动主灯（含无主灯磁吸方案）',
    elevationText: '楼板底 2.90 m 预埋加固底盒，色温 2700K~5500K 可调',
    structureDesc: '支持在线性黄铜、悬浮双环、中古分子球、极简磁吸轨道 4 套灯具间即时切换',
  },
}

export const TV_WALL_PANEL_OPTIONS: DecorFinishOption[] = [
  {
    id: 'tv-marble-warm',
    name: '暖米洞石大岩板',
    subtitle: '实拍天然米白莱姆石柔抛面',
    swatch: '#dfd6c8',
    color: '#faf6ee',
    roughness: 0.34,
    metalness: 0.04,
    pbrDir: 'textures/pbr/marble_01',
    repeat: [1.3, 1.5],
  },
  {
    id: 'tv-marble-carrara',
    name: '雪花白亮岩板',
    subtitle: '极简纯白高亮奢石岩板',
    swatch: '#f3f3f0',
    color: '#f6f5f2',
    roughness: 0.18,
    metalness: 0.06,
  },
  {
    id: 'tv-microcement',
    name: '静谧暖灰微水泥',
    subtitle: '实拍哑光艺术抹灰肌理',
    swatch: '#c8c3ba',
    color: '#d4cfc6',
    roughness: 0.84,
    metalness: 0.02,
    pbrDir: 'textures/pbr/plaster_grey_04',
    repeat: [1.8, 2.0],
  },
  {
    id: 'tv-walnut',
    name: '烟熏胡桃木饰面',
    subtitle: '实拍深胡桃天然直木纹',
    swatch: '#6b4d39',
    color: '#8f6e56',
    roughness: 0.48,
    metalness: 0.03,
    pbrDir: 'textures/pbr/mocha_oak_veneer',
    repeat: [1.6, 1.8],
  },
  {
    id: 'tv-slate-dark',
    name: '曜石深灰岩板',
    subtitle: '轻奢深岩板高对比影院感',
    swatch: '#3c3e40',
    color: '#46494c',
    roughness: 0.36,
    metalness: 0.08,
    pbrDir: 'textures/pbr/plaster_grey_04',
    repeat: [1.5, 1.8],
  },
  {
    id: 'tv-sage',
    name: '鼠尾草艺术漆',
    subtitle: '低饱和莫兰迪灰绿质感',
    swatch: '#9ca899',
    color: '#9eaa9b',
    roughness: 0.82,
    metalness: 0.01,
    pbrDir: 'textures/pbr/clay_plaster',
    repeat: [1.6, 1.8],
  },
]

export const TV_WALL_SLAT_OPTIONS: DecorFinishOption[] = [
  {
    id: 'slat-oak',
    name: '天然白橡木格栅',
    subtitle: '原木温润竖线条',
    swatch: '#c4a076',
    color: '#f5ece0',
    roughness: 0.5,
    metalness: 0.02,
    pbrDir: 'textures/pbr/laminate_floor_03',
    repeat: [1.4, 1.8],
  },
  {
    id: 'slat-walnut',
    name: '黑胡桃格栅',
    subtitle: '沉稳深棕竖格栅',
    swatch: '#5e412f',
    color: '#d4bea8',
    roughness: 0.48,
    metalness: 0.03,
    pbrDir: 'textures/pbr/mocha_oak_veneer',
    repeat: [1.5, 2.0],
  },
  {
    id: 'slat-charcoal',
    name: '哑光炭黑格栅',
    subtitle: '现代意式极简收边',
    swatch: '#2c2c2b',
    color: '#343433',
    roughness: 0.55,
    metalness: 0.08,
  },
  {
    id: 'slat-hidden',
    name: '隐藏两侧格栅',
    subtitle: '仅保留居中整面岩板',
    swatch: '#e8e4dc',
    color: '#e8e4dc',
    roughness: 0.8,
    metalness: 0,
    hidden: true,
  },
]

export const CURTAIN_OPTIONS: DecorFinishOption[] = [
  {
    id: 'curtain-oat',
    name: '燕麦棉麻垂感帘',
    subtitle: '百搭奶油原木风',
    swatch: '#d6cdc0',
    color: '#ded6c9',
    roughness: 0.92,
    metalness: 0.0,
    pbrDir: 'textures/pbr/rough_linen',
    normalOnly: true,
    repeat: [3.2, 3.2],
  },
  {
    id: 'curtain-grey',
    name: '云岩暖灰遮光帘',
    subtitle: '高密物理遮光 90%',
    swatch: '#9c9993',
    color: '#a8a59f',
    roughness: 0.9,
    metalness: 0.0,
    pbrDir: 'textures/pbr/rough_linen',
    normalOnly: true,
    repeat: [3.2, 3.2],
  },
  {
    id: 'curtain-caramel',
    name: '焦糖丝绒窗帘',
    subtitle: '法式复古浓郁氛围',
    swatch: '#9a684b',
    color: '#a36e4f',
    roughness: 0.82,
    metalness: 0.02,
    pbrDir: 'textures/pbr/rough_linen',
    normalOnly: true,
    repeat: [3.2, 3.2],
  },
  {
    id: 'curtain-sage',
    name: '苔藓灰绿亚麻帘',
    subtitle: '呼应阳台绿植自然色',
    swatch: '#8b9987',
    color: '#93a28f',
    roughness: 0.92,
    metalness: 0.0,
    pbrDir: 'textures/pbr/rough_linen',
    normalOnly: true,
    repeat: [3.2, 3.2],
  },
  {
    id: 'curtain-cream',
    name: '柔光奶油白布帘',
    subtitle: '明亮极简清透采光',
    swatch: '#f2eee6',
    color: '#f5f1ea',
    roughness: 0.9,
    metalness: 0.0,
    pbrDir: 'textures/pbr/rough_linen',
    normalOnly: true,
    repeat: [3.2, 3.2],
  },
  {
    id: 'curtain-hidden',
    name: '收起隐藏布帘',
    subtitle: '全开全景落地窗采光',
    swatch: '#eef2f5',
    color: '#eef2f5',
    roughness: 0.8,
    metalness: 0,
    hidden: true,
  },
]

export const RUG_OPTIONS: DecorFinishOption[] = [
  {
    id: 'rug-wool-oat',
    name: '燕麦米白羊毛毯',
    subtitle: '明亮粗织短绒质感，提亮客餐厅',
    swatch: '#e5ddd0',
    color: '#e8e1d5',
    roughness: 0.96,
    metalness: 0.0,
    pbrDir: 'textures/pbr/rough_linen',
    normalOnly: true,
    repeat: [4.2, 4.2],
  },
  {
    id: 'rug-greige',
    name: '高级暖灰人字毯',
    subtitle: '实拍人字编织，耐脏沉稳现代风',
    swatch: '#a6a097',
    color: '#b8b2a9',
    roughness: 0.95,
    metalness: 0.0,
    pbrDir: 'textures/pbr/poly_wool_herringbone',
    normalOnly: true,
    repeat: [4.5, 4.5],
  },
  {
    id: 'rug-sand',
    name: '摩洛哥暖沙地毯',
    subtitle: '赤陶大地色系呼应木地板',
    swatch: '#c7ae8e',
    color: '#ceb595',
    roughness: 0.95,
    metalness: 0.0,
    pbrDir: 'textures/pbr/rough_linen',
    normalOnly: true,
    repeat: [4.0, 4.0],
  },
  {
    id: 'rug-charcoal',
    name: '深炭极简短绒毯',
    subtitle: '突出浅色沙发与大理石茶几',
    swatch: '#4a4a48',
    color: '#4f4e4c',
    roughness: 0.95,
    metalness: 0.0,
    pbrDir: 'textures/pbr/poly_wool_herringbone',
    normalOnly: true,
    repeat: [4.5, 4.5],
  },
  {
    id: 'rug-hidden',
    name: '移除隐藏地毯',
    subtitle: '完整露出客餐厅与卧室地板',
    swatch: '#ece8e0',
    color: '#ece8e0',
    roughness: 0.9,
    metalness: 0,
    hidden: true,
  },
]

export const WARDROBE_OPTIONS: DecorFinishOption[] = [
  {
    id: 'wardrobe-ivory',
    name: '肤感象牙白烤漆',
    subtitle: '经典极简肤感哑光门板',
    swatch: '#ece7df',
    color: '#eeeae2',
    roughness: 0.42,
    metalness: 0.02,
  },
  {
    id: 'wardrobe-oak',
    name: '天然白橡木纹柜门',
    subtitle: '实拍浅橡直纹温润一体',
    swatch: '#c7a47e',
    color: '#f4eadc',
    roughness: 0.5,
    metalness: 0.02,
    pbrDir: 'textures/pbr/laminate_floor_03',
    repeat: [2.0, 2.0],
  },
  {
    id: 'wardrobe-walnut',
    name: '烟熏胡桃高定柜门',
    subtitle: '实拍胡桃木高级意式质感',
    swatch: '#694d3a',
    color: '#d4bea8',
    roughness: 0.46,
    metalness: 0.03,
    pbrDir: 'textures/pbr/mocha_oak_veneer',
    repeat: [2.2, 2.2],
  },
  {
    id: 'wardrobe-greige',
    name: '珍珠暖灰肤感门',
    subtitle: '低饱和侘寂灰高级收口',
    swatch: '#bdb7ae',
    color: '#c4beb5',
    roughness: 0.44,
    metalness: 0.02,
  },
]

export const SIDEBOARD_OPTIONS: DecorFinishOption[] = [
  {
    id: 'sideboard-oak',
    name: '天然白橡实木柜',
    subtitle: '实拍白橡原木贴皮',
    swatch: '#c49d73',
    color: '#f4eadc',
    roughness: 0.48,
    metalness: 0.02,
    pbrDir: 'textures/pbr/laminate_floor_03',
    repeat: [1.8, 1.8],
  },
  {
    id: 'sideboard-walnut',
    name: '黑胡桃中古边柜',
    subtitle: '深胡桃木配天然石台面',
    swatch: '#684a36',
    color: '#d4bea8',
    roughness: 0.45,
    metalness: 0.03,
    pbrDir: 'textures/pbr/mocha_oak_veneer',
    repeat: [2.0, 2.0],
  },
  {
    id: 'sideboard-ivory',
    name: '奶油哑光悬浮柜',
    subtitle: '与墙面融为一体的轻盈感',
    swatch: '#eae4da',
    color: '#eee9e0',
    roughness: 0.4,
    metalness: 0.02,
  },
  {
    id: 'sideboard-charcoal',
    name: '曜石炭黑木纹柜',
    subtitle: '意式轻奢高对比点缀',
    swatch: '#323230',
    color: '#3c3b39',
    roughness: 0.44,
    metalness: 0.06,
  },
]

export const ARTWORK_OPTIONS: Array<{
  id: string
  name: string
  subtitle: string
  swatch: string
  palette: [string, string, string, string]
}> = [
  {
    id: 'art-terracotta',
    name: '陶土几何肌理画',
    subtitle: '暖白底配赤陶弧形色块',
    swatch: '#c47a57',
    palette: ['#efe8dc', '#c47a57', '#d8b796', '#3c3631'],
  },
  {
    id: 'art-arch',
    name: '极简建筑光影拱门',
    subtitle: '侘寂沙色与深棕立体构图',
    swatch: '#b89f82',
    palette: ['#f2ede4', '#c5b097', '#7b6855', '#2f2b27'],
  },
  {
    id: 'art-ink',
    name: '新中式烟雨远山',
    subtitle: '留白宣纸叠层淡墨山峦',
    swatch: '#7b878c',
    palette: ['#f3f1eb', '#aeb8bc', '#667378', '#2a3338'],
  },
  {
    id: 'art-botanical',
    name: '静谧绿植亚麻画',
    subtitle: '鼠尾草枝叶剪影与暖米底',
    swatch: '#7c9077',
    palette: ['#f1ece2', '#95a88f', '#596e55', '#3c4939'],
  },
]

export function findOptionOrFirst(
  options: DecorFinishOption[],
  id: string
): DecorFinishOption {
  return options.find((o) => o.id === id) ?? options[0]
}
