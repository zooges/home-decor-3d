import type { FurnitureAsset, FurnitureCategory } from '../types/decor'

export const CATEGORY_LABELS: Record<FurnitureCategory, string> = {
  sofa: '沙发',
  table: '桌几',
  chair: '单椅',
  lamp: '落地灯',
  cabinet: '柜体',
  bed: '床具',
  plant: '盆栽绿植',
}

export const FURNITURE: FurnitureAsset[] = [
  // 沙发（3 件，物理充气软包褶皱 + 适配 34.7㎡ 大横厅真实尺度）
  {
    id: 'sofa-nordic-linen',
    name: '北欧亚麻直排大四人沙发',
    subtitle: '3.2m 宽体燕麦粗亚麻实拍织纹，Blender 布料模拟充气抱枕与滚边座垫',
    category: 'sofa',
    modelUrl: '/models/sofa-nordic-linen.glb',
    swatchColor: '#cfc5b4',
    secondaryColor: '#a6825b',
    replaceableMaterials: ['Fabric', 'Wood'],
    dimensions: '320 × 102 × 84 cm',
    baseDimensionsCm: [320, 102, 84],
  },
  {
    id: 'sofa-modular-boucle',
    name: '意式云朵 L 型贵妃榻沙发',
    subtitle: '3.3m 宽幅奶白羊羔绒模块化大沙发，带物理充气褶皱抱枕与南向贵妃榻',
    category: 'sofa',
    modelUrl: '/models/sofa-modular-boucle.glb',
    swatchColor: '#e6e0d6',
    secondaryColor: '#bdb5a8',
    replaceableMaterials: ['Fabric', 'Body'],
    dimensions: '330 × 172 × 78 cm',
    baseDimensionsCm: [330, 172, 78],
  },
  {
    id: 'sofa-midcentury-leather',
    name: '中古头层真皮宽体三人沙发',
    subtitle: '2.96m 焦糖头层牛皮实拍纹理座包，配胡桃木框架与黄铜脚套',
    category: 'sofa',
    modelUrl: '/models/sofa-midcentury-leather.glb',
    swatchColor: '#9c5b3b',
    secondaryColor: '#563928',
    replaceableMaterials: ['Fabric', 'Wood'],
    dimensions: '296 × 98 × 85 cm',
    baseDimensionsCm: [296, 98, 85],
  },

  // 茶几与餐桌（4 件 — 全面升级 Poly Haven 摄影级扫描高模）
  {
    id: 'table-oak-oval',
    name: '雕塑爵士白大理石圆茶几',
    subtitle: '1.28m 实扫天然大理石台面配拉丝钢缎带腿、釉面陶瓷花瓶与多肉盆景',
    category: 'table',
    modelUrl: '/models/table-oak-oval.glb',
    swatchColor: '#e7e2da',
    secondaryColor: '#484542',
    replaceableMaterials: ['Body'],
    dimensions: '128 × 128 × 42 cm',
    baseDimensionsCm: [128, 128, 42],
  },
  {
    id: 'table-walnut-slab',
    name: '人字拼橡木嵌石方茶几',
    subtitle: '1.42m 实扫人字拼橡木与微水泥岩板双拼茶几，配手拉胚陶瓷花瓶',
    category: 'table',
    modelUrl: '/models/table-walnut-slab.glb',
    swatchColor: '#9b7b58',
    secondaryColor: '#cfc9be',
    replaceableMaterials: ['Wood', 'Body'],
    dimensions: '142 × 72 × 40 cm',
    baseDimensionsCm: [142, 72, 40],
  },
  {
    id: 'table-glass-chrome',
    name: '玻璃镀铬雕塑茶几',
    subtitle: '1.44m 钢化玻璃配包豪斯镀铬架（无布木材质，贴图将展示图片板）',
    category: 'table',
    modelUrl: '/models/table-glass-chrome.glb',
    swatchColor: '#c8d6d8',
    secondaryColor: '#aeb4b8',
    replaceableMaterials: [],
    dimensions: '144 × 80 × 38 cm',
    baseDimensionsCm: [144, 80, 38],
  },
  {
    id: 'table-dining-oak',
    name: '实木餐桌 + 实扫拉扣真皮四椅组',
    subtitle: '1.68m 白橡木实木大餐桌配四把实扫真皮拉扣餐椅与釉面花瓶摆件',
    category: 'table',
    modelUrl: '/models/table-dining-oak.glb',
    swatchColor: '#c49d73',
    secondaryColor: '#6d503a',
    replaceableMaterials: ['Wood', 'Fabric'],
    dimensions: '168 × 92 × 75 cm',
    baseDimensionsCm: [168, 92, 75],
  },

  // 单椅（2 件 — Poly Haven 实扫影棚级高模）
  {
    id: 'chair-lounge-cognac',
    name: '中古曲木头层皮旋转休闲椅',
    subtitle: '实扫焦糖褶皱真皮软包配热弯曲木壳与星形转脚',
    category: 'chair',
    modelUrl: '/models/chair-lounge-cognac.glb',
    swatchColor: '#a86448',
    secondaryColor: '#6a462f',
    replaceableMaterials: ['Fabric', 'Wood'],
    dimensions: '87 × 102 × 100 cm',
    baseDimensionsCm: [87, 102, 100],
  },
  {
    id: 'chair-sculpted-barrel',
    name: '实木框架真皮扶手休闲椅',
    subtitle: '实扫原木框架搭真皮靠背坐垫，温润中古设计感',
    category: 'chair',
    modelUrl: '/models/chair-sculpted-barrel.glb',
    swatchColor: '#7a5a44',
    secondaryColor: '#b9936a',
    replaceableMaterials: ['Fabric', 'Wood'],
    dimensions: '76 × 91 × 94 cm',
    baseDimensionsCm: [76, 91, 94],
  },

  // 落地灯（2 件）
  {
    id: 'lamp-arch-brass',
    name: '大弧度钓鱼黄铜落地灯',
    subtitle: '2.06m 拉丝黄铜弯杆配米白暖光灯罩与洞石底座',
    category: 'lamp',
    modelUrl: '/models/lamp-arch-brass.glb',
    swatchColor: '#c7a45a',
    secondaryColor: '#f2ece0',
    replaceableMaterials: ['Fabric', 'Body'],
    dimensions: '82 × 44 × 206 cm',
    baseDimensionsCm: [82, 44, 206],
  },
  {
    id: 'lamp-cylinder-paper',
    name: '和纸木框雕塑落地灯',
    subtitle: '1.76m 日式竖向光柱配胡桃木底座',
    category: 'lamp',
    modelUrl: '/models/lamp-cylinder-paper.glb',
    swatchColor: '#f0e7d8',
    secondaryColor: '#694a36',
    replaceableMaterials: ['Fabric', 'Wood'],
    dimensions: '38 × 38 × 176 cm',
    baseDimensionsCm: [38, 38, 176],
  },

  // 电视柜 / 边柜（2 件）
  {
    id: 'cabinet-oak-media',
    name: '弧形卷帘格栅电视柜 + 85寸屏',
    subtitle: '2.74m 实扫曲木竖格栅圆角电视柜，配 85 寸超薄壁画 OLED 与釉面陶瓷摆件',
    category: 'cabinet',
    modelUrl: '/models/cabinet-oak-media.glb',
    swatchColor: '#be9568',
    secondaryColor: '#2d2b29',
    replaceableMaterials: ['Wood', 'Body'],
    dimensions: '274 × 48 × 178 cm',
    baseDimensionsCm: [274, 48, 178],
  },
  {
    id: 'cabinet-walnut-credenza',
    name: '胡桃木中古长电视柜 + 85寸屏',
    subtitle: '2.80m 深胡桃木四门柜配黄铜拉手与 85 寸壁画电视',
    category: 'cabinet',
    modelUrl: '/models/cabinet-walnut-credenza.glb',
    swatchColor: '#684834',
    secondaryColor: '#c3a15d',
    replaceableMaterials: ['Wood', 'Body'],
    dimensions: '280 × 46 × 178 cm',
    baseDimensionsCm: [280, 46, 178],
  },

  // 床具（2 件 — 物理充气五枕与蓬松羽绒被）
  {
    id: 'bed-nordic-oak',
    name: '原木软包大床（含双床头柜灯）',
    subtitle: '1.8m 标准大床，Blender 布料充气五枕组与蓬松羽绒被，配双侧实木床头台灯',
    category: 'bed',
    modelUrl: '/models/bed-nordic-oak.glb',
    swatchColor: '#dcd4c6',
    secondaryColor: '#b38b61',
    replaceableMaterials: ['Fabric', 'Wood'],
    dimensions: '304 × 216 × 108 cm',
    baseDimensionsCm: [304, 216, 108],
  },
  {
    id: 'bed-cloud-fabric',
    name: '奶油悬浮软包大床（含双床头柜灯）',
    subtitle: '圆润布艺大床配雾蓝拼色蓬松床品、充气靠枕与双侧暖光床头灯',
    category: 'bed',
    modelUrl: '/models/bed-cloud-fabric.glb',
    swatchColor: '#e5dfd5',
    secondaryColor: '#8d9ca2',
    replaceableMaterials: ['Fabric', 'Body'],
    dimensions: '304 × 218 × 106 cm',
    baseDimensionsCm: [304, 218, 106],
  },

  // 盆栽绿植（3 件 — 全部可独立点击、拖动摆位、旋转缩放与一键更换品种！）
  {
    id: 'plant-terracotta-tree',
    name: '高大陶盆观叶树（实扫高模）',
    subtitle: '1.62m 真实红陶土大花盆配高大茂密观叶树，叶脉细节清晰，适配阳台与客厅转角',
    category: 'plant',
    modelUrl: '/models/plant-terracotta-tree.glb',
    swatchColor: '#4c7046',
    secondaryColor: '#b86b47',
    replaceableMaterials: ['Body'],
    dimensions: '68 × 68 × 162 cm',
    baseDimensionsCm: [68, 68, 162],
  },
  {
    id: 'plant-caladium-pot',
    name: '热带斑叶宽口陶盆栽（实扫高模）',
    subtitle: '1.02m 热带彩叶斑纹观叶植物，搭手拉胚宽口素陶盆，层次丰富',
    category: 'plant',
    modelUrl: '/models/plant-caladium-pot.glb',
    swatchColor: '#587f52',
    secondaryColor: '#c9a684',
    replaceableMaterials: ['Body'],
    dimensions: '56 × 56 × 102 cm',
    baseDimensionsCm: [56, 56, 102],
  },
  {
    id: 'plant-succulent-ceramic',
    name: '原木高脚架白陶盆景（实扫高模）',
    subtitle: '0.88m 北欧三脚白橡花架托举釉面陶瓷多肉盆景，极简清爽',
    category: 'plant',
    modelUrl: '/models/plant-succulent-ceramic.glb',
    swatchColor: '#6f8e64',
    secondaryColor: '#d9d2c5',
    replaceableMaterials: ['Wood', 'Body'],
    dimensions: '36 × 36 × 88 cm',
    baseDimensionsCm: [36, 36, 88],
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
  guestBed1: 'bed-cloud-fabric',
  guestBed2: 'bed-nordic-oak',
  plantBalcony: 'plant-terracotta-tree',
  plantLiving: 'plant-caladium-pot',
}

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
