import type { Anchor, CameraPresetId } from '../types/decor'
import { toWorldX, toWorldZ } from './floorPlan'

export const ANCHORS: Anchor[] = [
  {
    id: 'sofa',
    label: '客厅沙发',
    roomName: '客厅',
    category: 'sofa',
    position: [toWorldX(3.05), 0, toWorldZ(7.92)],
    rotationY: Math.PI / 2,
    footprintRadius: 1.32,
  },
  {
    id: 'table',
    label: '客厅茶几',
    roomName: '客厅',
    category: 'table',
    position: [toWorldX(4.42), 0, toWorldZ(7.92)],
    rotationY: Math.PI / 2,
    footprintRadius: 0.78,
  },
  {
    id: 'chair',
    label: '休闲单椅',
    roomName: '客厅',
    category: 'chair',
    position: [toWorldX(4.48), 0, toWorldZ(6.48)],
    rotationY: -0.45,
    footprintRadius: 0.56,
  },
  {
    id: 'lamp',
    label: '落地灯',
    roomName: '客厅',
    category: 'lamp',
    position: [toWorldX(2.96), 0, toWorldZ(9.35)],
    rotationY: 2.3,
    footprintRadius: 0.42,
  },
  {
    id: 'cabinet',
    label: '电视柜',
    roomName: '客厅',
    category: 'cabinet',
    position: [toWorldX(6.32), 0, toWorldZ(7.92)],
    rotationY: -Math.PI / 2,
    footprintRadius: 1.08,
  },
  {
    id: 'dining',
    label: '餐厅餐桌',
    roomName: '餐厅',
    category: 'table',
    position: [toWorldX(1.5), 0, toWorldZ(4.18)],
    rotationY: 0,
    footprintRadius: 0.96,
  },
  {
    id: 'masterBed',
    label: '主卧双人床',
    roomName: '主卧',
    category: 'bed',
    position: [toWorldX(8.92), 0, toWorldZ(9.5)],
    rotationY: -Math.PI / 2,
    footprintRadius: 1.36,
  },
  {
    id: 'guestBed1',
    label: '次卧1床具',
    roomName: '次卧1',
    category: 'bed',
    position: [toWorldX(4.06), 0, toWorldZ(3.62)],
    rotationY: Math.PI / 2,
    footprintRadius: 1.15,
  },
  {
    id: 'guestBed2',
    label: '次卧2床具',
    roomName: '次卧2',
    category: 'bed',
    position: [toWorldX(8.98), 0, toWorldZ(3.62)],
    rotationY: -Math.PI / 2,
    footprintRadius: 1.15,
  },
]

export function getAnchorById(anchorId: string): Anchor | undefined {
  return ANCHORS.find((anchor) => anchor.id === anchorId)
}

export interface CameraPreset {
  id: CameraPresetId
  label: string
  position: [number, number, number]
  target: [number, number, number]
}

export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'overview',
    label: '全屋鸟瞰',
    position: [-1.85, 11.4, 14.2],
    target: [1.75, 0.4, 0.15],
  },
  {
    id: 'living',
    label: '客餐厅',
    position: [-3.9, 2.35, 5.1],
    target: [0.35, 0.72, 1.3],
  },
  {
    id: 'master',
    label: '主卧套间',
    position: [1.9, 4.1, 8.8],
    target: [3.6, 0.65, 3.2],
  },
  {
    id: 'bedrooms',
    label: '北向次卧',
    position: [1.6, 5.4, 5.2],
    target: [1.4, 0.55, -2.0],
  },
  {
    id: 'top',
    label: '平面俯视',
    position: [1.85, 19.6, 0.2],
    target: [1.85, 0, -0.05],
  },
]
