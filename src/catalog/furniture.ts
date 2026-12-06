import type { FurnitureAsset, FurnitureCategory } from '../types/decor'

export const CATEGORY_LABELS: Record<FurnitureCategory, string> = {
  sofa: '沙发',
  table: '桌几',
  chair: '单椅',
  lamp: '落地灯',
  cabinet: '柜体',
  bed: '床具',
}

export const FURNITURE: FurnitureAsset[] = [
  // 沙发（3 件）
  {
    id: 'sofa-nordic-linen',
    name: '北欧亚麻三人沙发',
    subtitle: '燕麦色棉麻软包配白橡木锥形脚',
    category: 'sofa',
    modelUrl: '/models/sofa-nordic-linen.glb',
    swatchColor: '#cfc5b4',
    secondaryColor: '#a6825b',
    replaceableMaterials: ['Fabric', 'Wood'],
    dimensions: '228 × 92 × 80 cm',
  },
  {
    id: 'sofa-modular-boucle',
    name: '意式云朵模块沙发',
    subtitle: '圆润低矮坐感，奶白羊羔绒包裹',
    category: 'sofa',
    modelUrl: '/models/sofa-modular-boucle.glb',
    swatchColor: '#e6e0d6',
    secondaryColor: '#bdb5a8',
    replaceableMaterials: ['Fabric', 'Body'],
    dimensions: '242 × 100 × 74 cm',
  },
  {
    id: 'sofa-midcentury-leather',
    name: '中古鞍革双人沙发',
    subtitle: '焦糖暖棕座包配胡桃木框架',
    category: 'sofa',
    modelUrl: '/models/sofa-midcentury-leather.glb',
    swatchColor: '#9c5b3b',
    secondaryColor: '#563928',
    replaceableMaterials: ['Fabric', 'Wood'],
    dimensions: '208 × 88 × 82 cm',
  },

  // 茶几与餐桌（4 件）
  {
    id: 'table-oak-oval',
    name: '原木椭圆茶几',
    subtitle: '倒角白橡桌面配哑光黑细腿',
    category: 'table',
    modelUrl: '/models/table-oak-oval.glb',
    swatchColor: '#c39c72',
    secondaryColor: '#2d2b2a',
    replaceableMaterials: ['Wood'],
    dimensions: '126 × 68 × 40 cm',
  },
  {
    id: 'table-walnut-slab',
    name: '胡桃木矮方几',
    subtitle: '厚板实木台面带下层储物托板',
    category: 'table',
    modelUrl: '/models/table-walnut-slab.glb',
    swatchColor: '#6b4a35',
    secondaryColor: '#483123',
    replaceableMaterials: ['Wood', 'Body'],
    dimensions: '112 × 76 × 36 cm',
  },
  {
    id: 'table-glass-chrome',
    name: '玻璃镀铬雕塑茶几',
    subtitle: '长虹玻璃台面配包豪斯弯管镀铬架（无布木材质，贴图将展示图片板）',
    category: 'table',
    modelUrl: '/models/table-glass-chrome.glb',
    swatchColor: '#c8d6d8',
    secondaryColor: '#aeb4b8',
    replaceableMaterials: [],
    dimensions: '118 × 66 × 40 cm',
  },
  {
    id: 'table-dining-oak',
    name: '北欧实木餐桌椅组',
    subtitle: '白橡木四人餐桌配弯背软包餐椅',
    category: 'table',
    modelUrl: '/models/table-dining-oak.glb',
    swatchColor: '#c49d73',
    secondaryColor: '#d9d0c1',
    replaceableMaterials: ['Wood', 'Fabric'],
    dimensions: '142 × 85 × 75 cm',
  },

  // 单椅（2 件）
  {
    id: 'chair-lounge-cognac',
    name: '中古扶手休闲椅',
    subtitle: '赤陶软包坐垫配实木弯臂骨架',
    category: 'chair',
    modelUrl: '/models/chair-lounge-cognac.glb',
    swatchColor: '#a86448',
    secondaryColor: '#7b5438',
    replaceableMaterials: ['Fabric', 'Wood'],
    dimensions: '76 × 80 × 78 cm',
  },
  {
    id: 'chair-sculpted-barrel',
    name: '弧背围合布艺椅',
    subtitle: '雾绿绒布包裹，一体化圆柱底座',
    category: 'chair',
    modelUrl: '/models/chair-sculpted-barrel.glb',
    swatchColor: '#6d7e72',
    secondaryColor: '#4a574e',
    replaceableMaterials: ['Fabric', 'Body'],
    dimensions: '78 × 76 × 75 cm',
  },

  // 落地灯（2 件）
  {
    id: 'lamp-arch-brass',
    name: '拱形黄铜落地灯',
    subtitle: '拉丝黄铜弯杆配米白织物灯罩',
    category: 'lamp',
    modelUrl: '/models/lamp-arch-brass.glb',
    swatchColor: '#c7a45a',
    secondaryColor: '#f2ece0',
    replaceableMaterials: ['Fabric', 'Body'],
    dimensions: '65 × 38 × 182 cm',
  },
  {
    id: 'lamp-cylinder-paper',
    name: '和纸木框落地灯',
    subtitle: '日式竖向光柱配胡桃木底座',
    category: 'lamp',
    modelUrl: '/models/lamp-cylinder-paper.glb',
    swatchColor: '#f0e7d8',
    secondaryColor: '#694a36',
    replaceableMaterials: ['Fabric', 'Wood'],
    dimensions: '36 × 36 × 156 cm',
  },

  // 电视柜 / 边柜（2 件）
  {
    id: 'cabinet-oak-media',
    name: '原木格栅电视柜',
    subtitle: '真实 3D 橡木竖向格栅配悬空细脚与 OLED 屏',
    category: 'cabinet',
    modelUrl: '/models/cabinet-oak-media.glb',
    swatchColor: '#be9568',
    secondaryColor: '#363330',
    replaceableMaterials: ['Wood', 'Body'],
    dimensions: '208 × 42 × 46 cm',
  },
  {
    id: 'cabinet-walnut-credenza',
    name: '胡桃木中古电视柜',
    subtitle: '深胡桃木对开移门配黄铜拉手',
    category: 'cabinet',
    modelUrl: '/models/cabinet-walnut-credenza.glb',
    swatchColor: '#684834',
    secondaryColor: '#c3a15d',
    replaceableMaterials: ['Wood', 'Body'],
    dimensions: '204 × 44 × 48 cm',
  },

  // 床具（2 件）
  {
    id: 'bed-nordic-oak',
    name: '原木软包双人床',
    subtitle: '实木床架配燕麦色软包床头与细腻褶皱床品',
    category: 'bed',
    modelUrl: '/models/bed-nordic-oak.glb',
    swatchColor: '#dcd4c6',
    secondaryColor: '#b38b61',
    replaceableMaterials: ['Fabric', 'Wood'],
    dimensions: '188 × 208 × 98 cm',
  },
  {
    id: 'bed-cloud-fabric',
    name: '奶油全软包悬浮床',
    subtitle: '圆润布艺围边与雾蓝拼色床品',
    category: 'bed',
    modelUrl: '/models/bed-cloud-fabric.glb',
    swatchColor: '#e5dfd5',
    secondaryColor: '#8d9ca2',
    replaceableMaterials: ['Fabric', 'Body'],
    dimensions: '186 × 210 × 94 cm',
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
