import type { BuiltInDecorId, SavedScheme } from '../types/decor'
import { ANCHORS } from './anchors'
import { BUILTIN_DECOR_IDS, DEFAULT_DECOR_FINISH } from './decorElements'
import { DEFAULT_FURNITURE_CHOICE } from './furniture'
import { DEFAULT_SURFACE_MATERIAL, DEFAULT_SURFACE_REPEAT } from './materials'

function createAllHiddenFurniture() {
  const map: Record<string, { x: number; z: number; rotationY: number; scale: number; hidden: boolean }> = {}
  for (const a of ANCHORS) {
    map[a.id] = {
      x: a.position[0],
      z: a.position[2],
      rotationY: a.rotationY,
      scale: 1,
      hidden: true,
    }
  }
  return map
}

function createAllHiddenDecor(): Partial<Record<BuiltInDecorId, boolean>> {
  const map: Partial<Record<BuiltInDecorId, boolean>> = {}
  for (const id of BUILTIN_DECOR_IDS) {
    if (id !== 'doors') {
      map[id] = true
    }
  }
  return map
}

export const BUILTIN_SCHEMES: SavedScheme[] = [
  {
    id: 'builtin-nordic-wood',
    name: '现代原木精装',
    description: '暖白莱姆石墙 + 洞石大砖 + 人字拼橡木 + 晴日午后柔光',
    accentColor: '#c9a37a',
    createdAt: 1,
    updatedAt: 1,
    isBuiltIn: true,
    snapshot: {
      surfaceMaterial: { ...DEFAULT_SURFACE_MATERIAL },
      surfaceRepeat: {
        wall: [...DEFAULT_SURFACE_REPEAT.wall],
        floor: [...DEFAULT_SURFACE_REPEAT.floor],
        bedroomFloor: [...DEFAULT_SURFACE_REPEAT.bedroomFloor],
        wetFloor: [...DEFAULT_SURFACE_REPEAT.wetFloor],
        ceiling: [...DEFAULT_SURFACE_REPEAT.ceiling],
      },
      roomFloorOverrides: {},
      furnitureChoice: { ...DEFAULT_FURNITURE_CHOICE },
      furnitureTransforms: {},
      furnitureFinishOverrides: {},
      tvSizeInches: 75,
      wallMode: 'full',
      lightingPreset: 'daylight',
      customLighting: {
        ceilingStyle: 'linear-brass',
        kelvin: 3300,
        interiorBrightness: 0.92,
        sunBrightness: 1.05,
        coveLedOn: true,
        mainLightsOn: true,
        accentLampsOn: true,
      },
      decorFinish: { ...DEFAULT_DECOR_FINISH },
      decorFinishOverrides: {},
      hiddenDecor: {},
      roomOverrides: {},
    },
  },
  {
    id: 'builtin-luxury-night',
    name: '意式轻奢夜景',
    description: '侘寂灰微水泥 + 烟熏人字橡木 + 曜石电视墙 + 悬浮双环灯',
    accentColor: '#484846',
    createdAt: 2,
    updatedAt: 2,
    isBuiltIn: true,
    snapshot: {
      surfaceMaterial: {
        wall: 'wall-slate-lime',
        floor: 'floor-herringbone-smoked',
        bedroomFloor: 'floor-walnut-plank',
        wetFloor: 'floor-warm-concrete',
        ceiling: 'ceiling-pure-white',
      },
      surfaceRepeat: {
        wall: [1.3, 1.3],
        floor: [1.5, 1.5],
        bedroomFloor: [1.4, 1.4],
        wetFloor: [1.3, 1.3],
        ceiling: [1.5, 1.5],
      },
      roomFloorOverrides: {},
      furnitureChoice: {
        ...DEFAULT_FURNITURE_CHOICE,
        sofa: 'sofa-midcentury-leather',
        table: 'table-walnut-slab',
        cabinet: 'cabinet-walnut-credenza',
        plantLiving: 'plant-terracotta-tree',
      },
      furnitureTransforms: {},
      furnitureFinishOverrides: {},
      tvSizeInches: 85,
      wallMode: 'full',
      lightingPreset: 'night',
      customLighting: {
        ceilingStyle: 'ring-halo',
        kelvin: 2750,
        interiorBrightness: 1.38,
        sunBrightness: 0.0,
        coveLedOn: true,
        mainLightsOn: true,
        accentLampsOn: true,
      },
      decorFinish: {
        ...DEFAULT_DECOR_FINISH,
        tvWallPanel: 'tv-slate-dark',
        tvWallSlats: 'slat-walnut',
        tvWallLedOn: true,
        curtainStyle: 'curtain-caramel',
        rugStyle: 'rug-sand',
        wardrobeStyle: 'wardrobe-walnut',
        sideboardStyle: 'sideboard-walnut',
        artworkStyle: 'art-arch',
        doorStyle: 'door-walnut',
      },
      decorFinishOverrides: {},
      hiddenDecor: {},
      roomOverrides: {},
    },
  },
  {
    id: 'builtin-raw-shell',
    name: '毛坯 2.9m 裸房',
    description: '清水水泥墙地 · 清空软装家具，直观感受 136㎡ 与 2.90m 真实层高',
    accentColor: '#98948c',
    createdAt: 3,
    updatedAt: 3,
    isBuiltIn: true,
    snapshot: {
      surfaceMaterial: {
        wall: 'wall-slate-lime',
        floor: 'floor-warm-concrete',
        bedroomFloor: 'floor-warm-concrete',
        wetFloor: 'floor-warm-concrete',
        ceiling: 'ceiling-pure-white',
      },
      surfaceRepeat: {
        wall: [1.3, 1.3],
        floor: [1.3, 1.3],
        bedroomFloor: [1.3, 1.3],
        wetFloor: [1.3, 1.3],
        ceiling: [1.5, 1.5],
      },
      roomFloorOverrides: {},
      furnitureChoice: { ...DEFAULT_FURNITURE_CHOICE },
      furnitureTransforms: createAllHiddenFurniture(),
      furnitureFinishOverrides: {},
      tvSizeInches: 75,
      wallMode: 'full',
      lightingPreset: 'studio',
      customLighting: {
        ceilingStyle: 'track-minimal',
        kelvin: 4600,
        interiorBrightness: 0.85,
        sunBrightness: 1.15,
        coveLedOn: false,
        mainLightsOn: false,
        accentLampsOn: false,
      },
      decorFinish: { ...DEFAULT_DECOR_FINISH, tvWallLedOn: false },
      decorFinishOverrides: {},
      hiddenDecor: createAllHiddenDecor(),
      roomOverrides: {},
    },
  },
  {
    id: 'builtin-cream-rolling',
    name: '奶油柔光移动厅',
    description: '750×1500 柔面哑光大砖 + 暖橡木纹砖 + 奶油白滑轮电视架 + 85寸巨幕',
    accentColor: '#dfd3c1',
    createdAt: 4,
    updatedAt: 4,
    isBuiltIn: true,
    snapshot: {
      surfaceMaterial: {
        wall: 'wall-pearl-cream',
        floor: 'floor-soft-matte-cream',
        bedroomFloor: 'floor-wood-tile-oak',
        wetFloor: 'floor-soft-matte-ivory',
        ceiling: 'ceiling-pure-white',
      },
      surfaceRepeat: {
        wall: [1.3, 1.3],
        floor: [1.5, 1.5],
        bedroomFloor: [2.2, 2.2],
        wetFloor: [1.4, 1.4],
        ceiling: [1.5, 1.5],
      },
      roomFloorOverrides: {},
      furnitureChoice: {
        ...DEFAULT_FURNITURE_CHOICE,
        sofa: 'sofa-modular-boucle',
        cabinet: 'tv-stand-rolling-cream',
      },
      furnitureTransforms: {},
      furnitureFinishOverrides: {},
      tvSizeInches: 85,
      wallMode: 'full',
      lightingPreset: 'daylight',
      customLighting: {
        ceilingStyle: 'ring-halo',
        kelvin: 3250,
        interiorBrightness: 0.94,
        sunBrightness: 1.05,
        coveLedOn: true,
        mainLightsOn: true,
        accentLampsOn: true,
      },
      decorFinish: {
        ...DEFAULT_DECOR_FINISH,
        tvWallPanel: 'tv-soft-matte-cream',
        tvWallSlats: 'slat-oak',
        curtainStyle: 'curtain-cream-velvet',
        rugStyle: 'rug-wool-oat',
        wardrobeStyle: 'wardrobe-cream-apricot',
        sideboardStyle: 'sideboard-ivory',
        doorStyle: 'door-cream-matte',
      },
      decorFinishOverrides: {},
      hiddenDecor: {},
      roomOverrides: {},
    },
  },
]
