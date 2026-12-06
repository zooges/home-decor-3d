import type { Anchor, CameraPresetId } from '../types/decor'
import { toWorldX, toWorldZ } from './floorPlan'

export const ANCHORS: Anchor[] = [
  {
    id: 'sofa',
    label: '客厅沙发',
    roomName: '客厅',
    category: 'sofa',
    position: [toWorldX(2.75), 0, toWorldZ(8.28)],
    rotationY: Math.PI / 2,
    footprintRadius: 1.75,
  },
  {
    id: 'table',
    label: '客厅茶几',
    roomName: '客厅',
    category: 'table',
    position: [toWorldX(4.35), 0, toWorldZ(8.28)],
    rotationY: Math.PI / 2,
    footprintRadius: 0.92,
  },
  {
    id: 'chair',
    label: '休闲单椅',
    roomName: '客厅',
    category: 'chair',
    position: [toWorldX(4.35), 0, toWorldZ(6.45)],
    rotationY: -0.55,
    footprintRadius: 0.65,
  },
  {
    id: 'lamp',
    label: '落地灯',
    roomName: '客厅',
    category: 'lamp',
    position: [toWorldX(2.55), 0, toWorldZ(6.28)],
    rotationY: 0.95,
    footprintRadius: 0.45,
  },
  {
    id: 'cabinet',
    label: '电视柜',
    roomName: '客厅',
    category: 'cabinet',
    position: [toWorldX(6.36), 0, toWorldZ(8.28)],
    rotationY: -Math.PI / 2,
    footprintRadius: 1.48,
  },
  {
    id: 'dining',
    label: '餐厅餐桌',
    roomName: '餐厅',
    category: 'table',
    position: [toWorldX(1.5), 0, toWorldZ(4.25)],
    rotationY: 0,
    footprintRadius: 1.1,
  },
  {
    id: 'masterBed',
    label: '主卧双人床',
    roomName: '主卧',
    category: 'bed',
    position: [toWorldX(8.96), 0, toWorldZ(9.65)],
    rotationY: -Math.PI / 2,
    footprintRadius: 1.56,
  },
  {
    id: 'guestBed1',
    label: '次卧1床具',
    roomName: '次卧1',
    category: 'bed',
    position: [toWorldX(4.05), 0, toWorldZ(3.6)],
    rotationY: Math.PI / 2,
    footprintRadius: 1.15,
  },
  {
    id: 'guestBed2',
    label: '次卧2床具',
    roomName: '次卧2',
    category: 'bed',
    position: [toWorldX(9.0), 0, toWorldZ(3.6)],
    rotationY: -Math.PI / 2,
    footprintRadius: 1.15,
  },
  {
    id: 'plantBalcony',
    label: '阳台大型绿植',
    roomName: '阳台',
    category: 'plant',
    position: [toWorldX(5.82), 0, toWorldZ(10.68)],
    rotationY: 0.35,
    footprintRadius: 0.44,
  },
  {
    id: 'plantLiving',
    label: '客厅盆栽绿植',
    roomName: '客厅',
    category: 'plant',
    position: [toWorldX(6.18), 0, toWorldZ(6.56)],
    rotationY: -0.4,
    footprintRadius: 0.4,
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

export interface VrWaypoint {
  id: string
  label: string
  bpX: number
  bpZ: number
  yaw: number // 0 = 朝北 (-Z), Math.PI/2 = 朝西 (-X), -Math.PI/2 = 朝东 (+X)
}

export const VR_WAYPOINTS: VrWaypoint[] = [
  { id: 'vr-living', label: '客厅', bpX: 1.65, bpZ: 10.35, yaw: -0.68 },
  { id: 'vr-sofa', label: '沙发正视', bpX: 2.9, bpZ: 8.28, yaw: -Math.PI / 2 },
  { id: 'vr-dining', label: '餐厅', bpX: 1.65, bpZ: 6.15, yaw: 0.08 },
  { id: 'vr-kitchen', label: '厨房', bpX: 1.48, bpZ: 1.52, yaw: 0.12 },
  { id: 'vr-balcony', label: '阳台', bpX: 3.6, bpZ: 10.85, yaw: 0.25 },
  { id: 'vr-master', label: '主卧', bpX: 7.58, bpZ: 11.08, yaw: -0.58 },
  { id: 'vr-mbath', label: '主卫', bpX: 8.2, bpZ: 6.75, yaw: -1.1 },
  { id: 'vr-bed1', label: '次卧1', bpX: 5.0, bpZ: 4.85, yaw: 0.65 },
  { id: 'vr-bed2', label: '次卧2', bpX: 7.75, bpZ: 4.85, yaw: -0.65 },
]

export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'living',
    label: '客餐厅实景',
    position: [toWorldX(1.65), 1.62, toWorldZ(10.35)],
    target: [toWorldX(4.85), 1.05, toWorldZ(7.1)],
  },
  {
    id: 'overview',
    label: '全屋鸟瞰',
    position: [-1.85, 11.4, 14.2],
    target: [1.75, 0.4, 0.15],
  },
  {
    id: 'master',
    label: '主卧套间',
    position: [toWorldX(7.45), 1.56, toWorldZ(11.24)],
    target: [toWorldX(9.05), 0.88, toWorldZ(9.32)],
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
