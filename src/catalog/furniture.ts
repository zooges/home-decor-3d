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
  // 沙发（3 件，适配 34.7㎡ 大横厅真实尺度）
  {
    id: 'sofa-nordic-linen',
    name: '北欧亚麻直排大四人沙发',
    subtitle: '3.2m 宽体燕麦棉麻软包配白橡木脚与抱枕组',
    category: 'sofa',
    modelUrl: '/models/sofa-nordic-linen.glb',
    swatchColor: '#cfc5b4',
    secondaryColor: '#a6825b',
    replaceableMaterials: ['Fabric', 'Wood'],
    dimensions: '320 × 102 × 84 cm',
  },
  {
    id: 'sofa-modular-boucle',
    name: '意式云朵 L 型贵妃榻沙发',
    subtitle: '3.3m 宽幅奶白羊羔绒模块化大沙发，带南向贵妃榻',
    category: 'sofa',
    modelUrl: '/models/sofa-modular-boucle.glb',
    swatchColor: '#e6e0d6',
    secondaryColor: '#bdb5a8',
    replaceableMaterials: ['Fabric', 'Body'],
    dimensions: '330 × 172 × 78 cm',
  },
  {
    id: 'sofa-midcentury-leather',
    name: '中古鞍革宽体三人沙发',
    subtitle: '2.96m 焦糖暖棕座包配胡桃木框与黄铜脚套',
    category: 'sofa',
    modelUrl: '/models/sofa-midcentury-leather.glb',
    swatchColor: '#9c5b3b',
    secondaryColor: '#563928',
    replaceableMaterials: ['Fabric', 'Wood'],
    dimensions: '296 × 98 × 85 cm',
  },

  // 茶几与餐桌（4 件）
  {
    id: 'table-oak-oval',
    name: '大尺度原木椭圆茶几',
    subtitle: '1.48m 倒角白橡桌面配哑光黑钢腿与软装画册摆件',
    category: 'table',
    modelUrl: '/models/table-oak-oval.glb',
    swatchColor: '#c39c72',
    secondaryColor: '#2d2b2a',
    replaceableMaterials: ['Wood'],
    dimensions: '148 × 84 × 38 cm',
  },
  {
    id: 'table-walnut-slab',
    name: '胡桃木厚板矮方几',
    subtitle: '1.42m 北美黑胡桃宽板台面带下层储物托板',
    category: 'table',
    modelUrl: '/models/table-walnut-slab.glb',
    swatchColor: '#6b4a35',
    secondaryColor: '#483123',
    replaceableMaterials: ['Wood', 'Body'],
    dimensions: '142 × 86 × 36 cm',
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
  },
  {
    id: 'table-dining-oak',
    name: '北欧实木四人餐桌椅组',
    subtitle: '1.65m 白橡木大餐桌配四把宽体弯背软包餐椅',
    category: 'table',
    modelUrl: '/models/table-dining-oak.glb',
    swatchColor: '#c49d73',
    secondaryColor: '#d9d0c1',
    replaceableMaterials: ['Wood', 'Fabric'],
    dimensions: '165 × 92 × 75 cm',
  },

  // 单椅（2 件）
  {
    id: 'chair-lounge-cognac',
    name: '中古宽体扶手休闲椅',
    subtitle: '赤陶软包坐垫配实木弯臂骨架',
    category: 'chair',
    modelUrl: '/models/chair-lounge-cognac.glb',
    swatchColor: '#a86448',
    secondaryColor: '#7b5438',
    replaceableMaterials: ['Fabric', 'Wood'],
    dimensions: '86 × 88 × 82 cm',
  },
  {
    id: 'chair-sculpted-barrel',
    name: '弧背围合布艺单椅',
    subtitle: '雾绿绒布包裹，一体化圆柱底座',
    category: 'chair',
    modelUrl: '/models/chair-sculpted-barrel.glb',
    swatchColor: '#6d7e72',
    secondaryColor: '#4a574e',
    replaceableMaterials: ['Fabric', 'Body'],
    dimensions: '86 × 84 × 79 cm',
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
  },

  // 电视柜 / 边柜（2 件）
  {
    id: 'cabinet-oak-media',
    name: '原木格栅长电视柜 + 85寸屏',
    subtitle: '2.85m 真实 3D 橡木竖向格栅柜配 85 寸超薄 OLED 电视',
    category: 'cabinet',
    modelUrl: '/models/cabinet-oak-media.glb',
    swatchColor: '#be9568',
    secondaryColor: '#363330',
    replaceableMaterials: ['Wood', 'Body'],
    dimensions: '285 × 45 × 46 cm',
  },
  {
    id: 'cabinet-walnut-credenza',
    name: '胡桃木中古长电视柜 + 85寸屏',
    subtitle: '2.80m 深胡桃木四门柜配黄铜拉手与 85 寸电视',
    category: 'cabinet',
    modelUrl: '/models/cabinet-walnut-credenza.glb',
    swatchColor: '#684834',
    secondaryColor: '#c3a15d',
    replaceableMaterials: ['Wood', 'Body'],
    dimensions: '280 × 46 × 48 cm',
  },

  // 床具（2 件）
  {
    id: 'bed-nordic-oak',
    name: '原木软包大床（含双床头柜灯）',
    subtitle: '1.8m 标准大床配双侧实木床头柜与暖光氛围台灯',
    category: 'bed',
    modelUrl: '/models/bed-nordic-oak.glb',
    swatchColor: '#dcd4c6',
    secondaryColor: '#b38b61',
    replaceableMaterials: ['Fabric', 'Wood'],
    dimensions: '304 × 216 × 108 cm',
  },
  {
    id: 'bed-cloud-fabric',
    name: '奶油悬浮软包大床（含双床头柜灯）',
    subtitle: '圆润布艺大床配雾蓝拼色床品与双侧床头灯',
    category: 'bed',
    modelUrl: '/models/bed-cloud-fabric.glb',
    swatchColor: '#e5dfd5',
    secondaryColor: '#8d9ca2',
    replaceableMaterials: ['Fabric', 'Body'],
    dimensions: '304 × 218 × 106 cm',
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
