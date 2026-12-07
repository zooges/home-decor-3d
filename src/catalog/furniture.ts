import type { FurnitureAsset, FurnitureCategory, TvSizeInches } from '../types/decor'

export interface TvSizeSpec {
  inches: TvSizeInches
  label: string
  widthCm: number
  heightCm: number
  scaleFactor: number
  idealDistance: string
  tag: string
}

export const TV_SIZE_OPTIONS: TvSizeSpec[] = [
  { inches: 55, label: '55寸', widthCm: 123, heightCm: 70, scaleFactor: 55 / 75, idealDistance: '2.0~2.6m', tag: '轻巧小巧' },
  { inches: 65, label: '65寸', widthCm: 145, heightCm: 83, scaleFactor: 65 / 75, idealDistance: '2.4~3.2m', tag: '紧凑卧室/客卧' },
  { inches: 75, label: '75寸', widthCm: 167, heightCm: 95, scaleFactor: 1.0, idealDistance: '2.8~3.8m', tag: '黄金主流' },
  { inches: 85, label: '85寸', widthCm: 189, heightCm: 108, scaleFactor: 85 / 75, idealDistance: '3.2~4.2m', tag: '横厅推荐' },
  { inches: 98, label: '98寸', widthCm: 218, heightCm: 124, scaleFactor: 98 / 75, idealDistance: '3.6~4.8m', tag: '家庭影院' },
]

export function getTvSizeSpec(inches: TvSizeInches): TvSizeSpec {
  return TV_SIZE_OPTIONS.find((item) => item.inches === inches) ?? TV_SIZE_OPTIONS[2]
}

export const CATEGORY_LABELS: Record<FurnitureCategory, string> = {
  sofa: '沙发',
  table: '桌几',
  chair: '单椅',
  lamp: '落地灯',
  cabinet: '电视柜 / 移动电视架',
  bed: '床具',
  plant: '盆栽绿植',
}

export const FURNITURE: FurnitureAsset[] = [
  // 沙发（3 件，严格 1:1 真实客厅人体工学尺寸，为 34.7㎡ 横厅保留宽敞过道与 4m 观影距）
  {
    id: 'sofa-nordic-linen',
    name: '北欧亚麻直排标准三人沙发',
    subtitle: '2.51m 精准尺度燕麦粗亚麻实拍织纹，Blender 布料模拟充气抱枕与滚边座垫',
    category: 'sofa',
    modelUrl: '/models/sofa-nordic-linen.glb',
    swatchColor: '#cfc5b4',
    secondaryColor: '#a6825b',
    replaceableMaterials: ['Fabric', 'Wood'],
    dimensions: '251 × 89 × 80 cm',
    baseDimensionsCm: [251, 89, 80],
  },
  {
    id: 'sofa-modular-boucle',
    name: '意式云朵 L 型贵妃榻沙发',
    subtitle: '2.76m 奶白羊羔绒模块化沙发，带物理充气褶皱抱枕与南向贵妃榻',
    category: 'sofa',
    modelUrl: '/models/sofa-modular-boucle.glb',
    swatchColor: '#e6e0d6',
    secondaryColor: '#bdb5a8',
    replaceableMaterials: ['Fabric', 'Body'],
    dimensions: '276 × 152 × 76 cm',
    baseDimensionsCm: [276, 152, 76],
  },
  {
    id: 'sofa-midcentury-leather',
    name: '中古头层真皮三人沙发',
    subtitle: '2.46m 焦糖头层牛皮实拍纹理座包，配胡桃木框架与黄铜脚套',
    category: 'sofa',
    modelUrl: '/models/sofa-midcentury-leather.glb',
    swatchColor: '#9c5b3b',
    secondaryColor: '#563928',
    replaceableMaterials: ['Fabric', 'Wood'],
    dimensions: '246 × 90 × 80 cm',
    baseDimensionsCm: [246, 90, 80],
  },

  // 茶几与餐桌（4 件 — 精准真实尺度 + Poly Haven 摄影级扫描高模）
  {
    id: 'table-oak-oval',
    name: '雕塑爵士白大理石圆茶几',
    subtitle: '88cm 天然大理石台面，同步晨读陈设：灰釉陶瓶橄榄枝、铁斑青瓷杯碟与布面书册',
    category: 'table',
    modelUrl: '/models/table-oak-oval.glb',
    swatchColor: '#e7e2da',
    secondaryColor: '#484542',
    replaceableMaterials: ['Body'],
    dimensions: '88 × 88 × 38 cm',
    baseDimensionsCm: [88, 88, 38],
  },
  {
    id: 'table-walnut-slab',
    name: '人字拼橡木嵌石方茶几',
    subtitle: '1.18m 实扫人字拼橡木与微水泥岩板双拼茶几，配手拉胚陶瓷花瓶',
    category: 'table',
    modelUrl: '/models/table-walnut-slab.glb',
    swatchColor: '#9b7b58',
    secondaryColor: '#cfc9be',
    replaceableMaterials: ['Wood', 'Body'],
    dimensions: '118 × 62 × 38 cm',
    baseDimensionsCm: [118, 62, 38],
  },
  {
    id: 'table-glass-chrome',
    name: '玻璃镀铬雕塑茶几',
    subtitle: '1.16m 钢化玻璃配包豪斯镀铬架（无布木材质，贴图将展示图片板）',
    category: 'table',
    modelUrl: '/models/table-glass-chrome.glb',
    swatchColor: '#c8d6d8',
    secondaryColor: '#aeb4b8',
    replaceableMaterials: [],
    dimensions: '116 × 64 × 36 cm',
    baseDimensionsCm: [116, 64, 36],
  },
  {
    id: 'table-dining-oak',
    name: '实木餐桌 + 实扫拉扣真皮四椅组',
    subtitle: '1.50m 白橡木四人餐桌配四椅，同步晨间摆设：亚麻桌旗、玻璃水壶、粗陶橘盘与双人餐具',
    category: 'table',
    modelUrl: '/models/table-dining-oak.glb',
    swatchColor: '#c49d73',
    secondaryColor: '#6d503a',
    replaceableMaterials: ['Wood', 'Fabric'],
    dimensions: '150 × 128 × 80 cm',
    baseDimensionsCm: [150, 128, 80],
  },

  // 单椅（2 件 — 严格标准 Eames 尺寸）
  {
    id: 'chair-lounge-cognac',
    name: '中古曲木头层皮旋转休闲椅',
    subtitle: '76×80×86cm 精准比例实扫焦糖真皮软包，配热弯曲木壳与星形转脚',
    category: 'chair',
    modelUrl: '/models/chair-lounge-cognac.glb',
    swatchColor: '#a86448',
    secondaryColor: '#6a462f',
    replaceableMaterials: ['Fabric', 'Wood'],
    dimensions: '76 × 80 × 86 cm',
    baseDimensionsCm: [76, 80, 86],
  },
  {
    id: 'chair-sculpted-barrel',
    name: '实木框架真皮扶手休闲椅',
    subtitle: '70×78×82cm 实扫原木框架搭真皮靠背坐垫，温润利落',
    category: 'chair',
    modelUrl: '/models/chair-sculpted-barrel.glb',
    swatchColor: '#7a5a44',
    secondaryColor: '#b9936a',
    replaceableMaterials: ['Fabric', 'Wood'],
    dimensions: '70 × 78 × 82 cm',
    baseDimensionsCm: [70, 78, 82],
  },

  // 落地灯（2 件）
  {
    id: 'lamp-arch-brass',
    name: '极简钓鱼黄铜落地灯',
    subtitle: '1.86m 纤细拉丝黄铜弯杆配 34cm 米白百褶灯罩与洞石底座',
    category: 'lamp',
    modelUrl: '/models/lamp-arch-brass.glb',
    swatchColor: '#c7a45a',
    secondaryColor: '#f2ece0',
    replaceableMaterials: ['Fabric', 'Body'],
    dimensions: '34 × 100 × 182 cm',
    baseDimensionsCm: [34, 100, 182],
  },
  {
    id: 'lamp-cylinder-paper',
    name: '和纸木框雕塑落地灯',
    subtitle: '1.58m 日式竖向光柱配胡桃木底座',
    category: 'lamp',
    modelUrl: '/models/lamp-cylinder-paper.glb',
    swatchColor: '#f0e7d8',
    secondaryColor: '#694a36',
    replaceableMaterials: ['Fabric', 'Wood'],
    dimensions: '32 × 32 × 158 cm',
    baseDimensionsCm: [32, 32, 158],
  },

  // 电视柜 / 可移动电视架 / 极简纯壁挂（6 件，全部支持 55/65/75/85/98 寸电视尺寸实时切换！）
  {
    id: 'cabinet-oak-media',
    name: '弧形卷帘格栅电视柜 + OLED 画框屏',
    subtitle: '2.20m 实扫曲木竖格栅圆角电视柜，支持 55~98 寸电视自由切换',
    category: 'cabinet',
    modelUrl: '/models/cabinet-oak-media.glb',
    swatchColor: '#be9568',
    secondaryColor: '#2d2b29',
    replaceableMaterials: ['Wood', 'Body'],
    dimensions: '220 × 42 × 160 cm',
    baseDimensionsCm: [220, 42, 160],
    supportsTvSize: true,
  },
  {
    id: 'cabinet-walnut-credenza',
    name: '胡桃木中古长电视柜 + OLED 画框屏',
    subtitle: '2.24m 深胡桃木四门柜配黄铜拉手，支持 55~98 寸电视尺寸切换',
    category: 'cabinet',
    modelUrl: '/models/cabinet-walnut-credenza.glb',
    swatchColor: '#684834',
    secondaryColor: '#c3a15d',
    replaceableMaterials: ['Wood', 'Body'],
    dimensions: '224 × 42 × 160 cm',
    baseDimensionsCm: [224, 42, 160],
    supportsTvSize: true,
  },
  {
    id: 'tv-stand-rolling-cream',
    name: '奶油白滑轮可移动电视架（网红推车）',
    subtitle: '96×52cm 钢制双立柱配 4 只 3D 万向静音轮与白橡托盘，全屋随处推拉摆放，支持 55~98 寸屏',
    category: 'cabinet',
    modelUrl: '/models/tv-stand-rolling-cream.glb',
    swatchColor: '#ede6dc',
    secondaryColor: '#c29b70',
    replaceableMaterials: ['Body', 'Wood'],
    dimensions: '167 × 48 × 166 cm（支架 96×48cm）',
    baseDimensionsCm: [167, 48, 166],
    supportsTvSize: true,
  },
  {
    id: 'tv-stand-rolling-black',
    name: '曜石黑滑轮可移动电视架',
    subtitle: '96×48cm 哑光黑钢双立柱配深胡桃木托盘与静音刹车轮，极简工业质感，支持 55~98 寸屏',
    category: 'cabinet',
    modelUrl: '/models/tv-stand-rolling-black.glb',
    swatchColor: '#2a2b2d',
    secondaryColor: '#6b4a35',
    replaceableMaterials: ['Body', 'Wood'],
    dimensions: '167 × 48 × 166 cm（支架 96×48cm）',
    baseDimensionsCm: [167, 48, 166],
    supportsTvSize: true,
  },
  {
    id: 'tv-stand-easel-walnut',
    name: '胡桃木三脚画架式移动电视架',
    subtitle: '92×46cm 雕塑感美式黑胡桃三脚架配拉丝黄铜脚套，去电视柜化轻盈艺术感，支持 55~98 寸屏',
    category: 'cabinet',
    modelUrl: '/models/tv-stand-easel-walnut.glb',
    swatchColor: '#5e402d',
    secondaryColor: '#c8a660',
    replaceableMaterials: ['Wood'],
    dimensions: '167 × 46 × 166 cm（三脚 92×46cm）',
    baseDimensionsCm: [167, 46, 166],
    supportsTvSize: true,
  },
  {
    id: 'tv-wall-mount-only',
    name: '极简零地柜纯壁挂悬浮电视',
    subtitle: '去电视柜化极简方案：超薄隐形壁挂架 + 悬浮回音壁，彻底释放客厅地面通道，支持 55~98 寸屏',
    category: 'cabinet',
    modelUrl: '/models/tv-wall-mount-only.glb',
    swatchColor: '#252629',
    secondaryColor: '#dcd5ca',
    replaceableMaterials: [],
    dimensions: '167 × 8 × 110 cm（壁挂距地 54~164cm）',
    baseDimensionsCm: [167, 8, 110],
    supportsTvSize: true,
  },

  // 床具（4 件 — 严格按各卧室实测净尺寸打造：主卧 1.8m / 次卧1 1.5m / 次卧2 1.35m）
  {
    id: 'bed-nordic-oak',
    name: '原木软包大床（含双床头柜灯）',
    subtitle: '标准 1.8m 床架（186×202cm）配双侧 40cm 纤细床头柜与暖光台灯，主卧留足 73cm 宽裕走道',
    category: 'bed',
    modelUrl: '/models/bed-nordic-oak.glb',
    swatchColor: '#dcd4c6',
    secondaryColor: '#b38b61',
    replaceableMaterials: ['Fabric', 'Wood'],
    dimensions: '274 × 202 × 115 cm',
    baseDimensionsCm: [274, 202, 115],
  },
  {
    id: 'bed-cloud-fabric',
    name: '奶油悬浮软包大床（含双床头柜灯）',
    subtitle: '标准 1.8m 圆润布艺大床配雾蓝拼色床品与双侧 40cm 纤细床头台灯',
    category: 'bed',
    modelUrl: '/models/bed-cloud-fabric.glb',
    swatchColor: '#e5dfd5',
    secondaryColor: '#8d9ca2',
    replaceableMaterials: ['Fabric', 'Body'],
    dimensions: '274 × 204 × 111 cm',
    baseDimensionsCm: [274, 204, 111],
  },
  {
    id: 'bed-guest-150',
    name: '次卧 1.5m 原木软包标准床',
    subtitle: '1.5m 标准床架（158×198cm），专为 8.6㎡ 次卧 1 精准适配，留足 64cm 衣柜通道与 96cm 窗前空间',
    category: 'bed',
    modelUrl: '/models/bed-guest-150.glb',
    swatchColor: '#d9d3c7',
    secondaryColor: '#8fa08c',
    replaceableMaterials: ['Fabric', 'Wood'],
    dimensions: '158 × 198 × 107 cm',
    baseDimensionsCm: [158, 198, 107],
  },
  {
    id: 'bed-guest-135',
    name: '次卧 1.35m 原木软包标准床',
    subtitle: '1.35m 精准尺寸次卧床（140×198cm），专为 8.3㎡ 次卧 2 打造，净留 77cm 衣柜通道与 129cm 开门位',
    category: 'bed',
    modelUrl: '/models/bed-guest-135.glb',
    swatchColor: '#ddd7cc',
    secondaryColor: '#98a695',
    replaceableMaterials: ['Fabric', 'Wood'],
    dimensions: '140 × 198 × 105 cm',
    baseDimensionsCm: [140, 198, 105],
  },

  // 盆栽绿植（3 件 — 精准室内 28~32cm 盆径比例，可独立拖动/缩放/删除）
  {
    id: 'plant-terracotta-tree',
    name: '陶盆观叶树（实扫高模）',
    subtitle: '1.38m 室内标准 32cm 陶盆配舒展观叶树，适配阳台与客厅转角',
    category: 'plant',
    modelUrl: '/models/plant-terracotta-tree.glb',
    swatchColor: '#4c7046',
    secondaryColor: '#b86b47',
    replaceableMaterials: ['Body'],
    dimensions: '56 × 56 × 138 cm',
    baseDimensionsCm: [56, 56, 138],
  },
  {
    id: 'plant-caladium-pot',
    name: '热带斑叶宽口陶盆栽（实扫高模）',
    subtitle: '88cm 室内精巧 28cm 陶盆热带彩叶植物，层次轻盈不压空间',
    category: 'plant',
    modelUrl: '/models/plant-caladium-pot.glb',
    swatchColor: '#587f52',
    secondaryColor: '#c9a684',
    replaceableMaterials: ['Body'],
    dimensions: '48 × 48 × 88 cm',
    baseDimensionsCm: [48, 48, 88],
  },
  {
    id: 'plant-succulent-ceramic',
    name: '原木高脚架白陶盆景（实扫高模）',
    subtitle: '78cm 北欧三脚白橡花架托举釉面陶瓷多肉盆景，极简清爽',
    category: 'plant',
    modelUrl: '/models/plant-succulent-ceramic.glb',
    swatchColor: '#6f8e64',
    secondaryColor: '#d9d2c5',
    replaceableMaterials: ['Wood', 'Body'],
    dimensions: '32 × 32 × 78 cm',
    baseDimensionsCm: [32, 32, 78],
  },
]

export const DEFAULT_FURNITURE_CHOICE: Record<string, string> = {
  sofa: 'sofa-nordic-linen',
  table: 'table-oak-oval',
  chair: 'chair-lounge-cognac',
  lamp: 'lamp-arch-brass',
  cabinet: 'cabinet-oak-media',
  dining: 'table-dining-oak',
  masterBed: 'bed-nordic-oak',
  guestBed1: 'bed-guest-150',
  guestBed2: 'bed-guest-135',
  plantBalcony: 'plant-terracotta-tree',
  plantLiving: 'plant-caladium-pot',
}

export interface FurnitureFinishOption {
  id: string
  name: string
  swatch: string
  color: string
  roughness: number
  metalness: number
  isFabric?: boolean
}

export const FURNITURE_FINISH_OPTIONS: FurnitureFinishOption[] = [
  { id: 'default', name: '模型原色', swatch: '#ebe5db', color: '', roughness: 0.9, metalness: 0 },
  { id: 'linen-oat', name: '燕麦亚麻', swatch: '#dfd6c8', color: '#e3dacb', roughness: 0.95, metalness: 0, isFabric: true },
  { id: 'linen-cream', name: '奶油羊羔绒', swatch: '#f1ece2', color: '#f3eee5', roughness: 0.96, metalness: 0, isFabric: true },
  { id: 'linen-greige', name: '高级暖灰布', swatch: '#aba59c', color: '#b4aea5', roughness: 0.95, metalness: 0, isFabric: true },
  { id: 'linen-sage', name: '莫兰迪雾绿', swatch: '#8b9987', color: '#94a390', roughness: 0.95, metalness: 0, isFabric: true },
  { id: 'leather-cognac', name: '焦糖鞍革', swatch: '#9c5b3b', color: '#a56342', roughness: 0.62, metalness: 0.02 },
  { id: 'wood-oak', name: '天然白橡', swatch: '#c6a27b', color: '#d4b28a', roughness: 0.56, metalness: 0.02 },
  { id: 'wood-walnut', name: '烟熏黑胡桃', swatch: '#624533', color: '#6f503c', roughness: 0.54, metalness: 0.02 },
  { id: 'matte-charcoal', name: '曜石炭黑', swatch: '#353432', color: '#3e3d3b', roughness: 0.68, metalness: 0.04 },
]

export function getFurnitureById(id: string): FurnitureAsset | undefined {
  return FURNITURE.find((item) => item.id === id)
}

export function getFurnitureByCategory(category: FurnitureCategory): FurnitureAsset[] {
  return FURNITURE.filter((item) => item.category === category)
}

export function getFurnitureOrFallback(anchorId: string, furnitureId: string): FurnitureAsset {
  const found = getFurnitureById(furnitureId)
  if (found) return found
  const defaultId = DEFAULT_FURNITURE_CHOICE[anchorId]
  return getFurnitureById(defaultId) ?? FURNITURE[0]
}
