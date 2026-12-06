import type { SavedScheme } from '../types/decor'
import { ANCHORS } from './anchors'
import { DEFAULT_DECOR_FINISH } from './decorElements'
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
      furnitureChoice: { ...DEFAULT_FURNITURE_CHOICE },
      furnitureTransforms: {},
      wallMode: 'full',
      lightingPreset: 'daylight',
      customLighting: {
        ceilingStyle: 'linear-brass',
        kelvin: 3300,
        interiorBrightness: 0.95,
        sunBrightness: 1.05,
        coveLedOn: true,
        mainLightsOn: true,
        accentLampsOn: true,
      },
      decorFinish: { ...DEFAULT_DECOR_FINISH },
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
      furnitureChoice: {
        ...DEFAULT_FURNITURE_CHOICE,
        sofa: 'sofa-midcentury-leather',
        table: 'table-walnut-slab',
        cabinet: 'cabinet-walnut-credenza',
        plantLiving: 'plant-terracotta-tree',
      },
      furnitureTransforms: {},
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
      },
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
      furnitureChoice: { ...DEFAULT_FURNITURE_CHOICE },
      furnitureTransforms: createAllHiddenFurniture(),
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
      hiddenDecor: {
        tvWall: true,
        curtain: true,
        rug: true,
        wardrobe: true,
        sideboard: true,
        artwork: true,
        chandelier: true,
      },
      roomOverrides: {},
    },
  },
]
