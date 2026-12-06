import type { Anchor, CameraPresetId } from '../types/decor'
import { toWorldX, toWorldZ } from './floorPlan'

export const ANCHORS: Anchor[] = [
  {
    id: 'sofa',
    label: '客厅沙发',
    roomName: '客厅',
    category: 'sofa',
    position: [toWorldX(3.14), 0, toWorldZ(8.25)],
    rotationY: -Math.PI / 2,
    footprintRadius: 1.32,
  },
  {
    id: 'table',
    label: '客厅茶几',
    roomName: '客厅',
    category: 'table',
    position: [toWorldX(1.84), 0, toWorldZ(8.25)],
    rotationY: Math.PI / 2,
    footprintRadius: 0.52,
  },
  {
    id: 'chair',
    label: '休闲单椅',
    roomName: '客厅',
    category: 'chair',
    position: [toWorldX(2.04), 0, toWorldZ(6.48)],
    rotationY: 0.42,
    footprintRadius: 0.50,
  },
  {
    id: 'lamp',
    label: '落地灯',
    roomName: '客厅',
    category: 'lamp',
    position: [toWorldX(3.38), 0, toWorldZ(6.62)],
    rotationY: -0.95,
    footprintRadius: 0.34,
  },
  {
    id: 'cabinet',
    label: '电视柜',
    roomName: '客厅',
    category: 'cabinet',
    position: [toWorldX(0.27), 0, toWorldZ(8.25)],
    rotationY: Math.PI / 2,
    footprintRadius: 1.15,
  },
  {
    id: 'dining',
    label: '餐桌（沙发后方）',
    roomName: '客餐厅',
    category: 'table',
    position: [toWorldX(4.95), 0, toWorldZ(8.25)],
    rotationY: Math.PI / 2,
    footprintRadius: 0.88,
  },
  {
    id: 'masterBed',
    label: '主卧双人床',
    roomName: '主卧',
    category: 'bed',
    position: [toWorldX(9.05), 0, toWorldZ(9.60)],
    rotationY: -Math.PI / 2,
    footprintRadius: 1.38,
  },
  {
    id: 'guestBed1',
    label: '次卧1标准床',
    roomName: '次卧1',
    category: 'bed',
    position: [toWorldX(3.81), 0, toWorldZ(4.32)],
    rotationY: Math.PI,
    footprintRadius: 0.96,
  },
  {
    id: 'guestBed2',
    label: '次卧2标准床',
    roomName: '次卧2',
    category: 'bed',
    position: [toWorldX(9.42), 0, toWorldZ(4.32)],
    rotationY: Math.PI,
    footprintRadius: 0.90,
  },
  {
    id: 'plantBalcony',
    label: '阳台大型绿植',
    roomName: '阳台',
    category: 'plant',
    position: [toWorldX(5.95), 0, toWorldZ(10.74)],
    rotationY: 0.35,
    footprintRadius: 0.34,
  },
  {
    id: 'plantLiving',
    label: '客厅盆栽绿植',
    roomName: '客厅',
    category: 'plant',
    position: [toWorldX(0.36), 0, toWorldZ(6.32)],
    rotationY: 0.4,
    footprintRadius: 0.3,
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
  { id: 'vr-living', label: '客厅横厅', bpX: 5.55, bpZ: 10.55, yaw: 0.72 },
  { id: 'vr-sofa', label: '沙发正视', bpX: 3.05, bpZ: 8.25, yaw: Math.PI / 2 },
  { id: 'vr-dining', label: '沙发后餐区', bpX: 5.12, bpZ: 6.25, yaw: Math.PI },
  { id: 'vr-foyer', label: '玄关', bpX: 0.72, bpZ: 2.52, yaw: -1.62 },
  { id: 'vr-kitchen', label: '厨房', bpX: 1.54, bpZ: 1.76, yaw: 0.22 },
  { id: 'vr-balcony', label: '阳台', bpX: 3.15, bpZ: 10.78, yaw: 1.38 },
  { id: 'vr-master', label: '主卧', bpX: 7.48, bpZ: 11.22, yaw: -0.66 },
  { id: 'vr-mbath', label: '主卫', bpX: 8.16, bpZ: 6.38, yaw: -2.08 },
  { id: 'vr-gbath', label: '客卫', bpX: 6.46, bpZ: 3.92, yaw: -0.42 },
  { id: 'vr-bed1', label: '次卧1', bpX: 4.92, bpZ: 2.76, yaw: 2.52 },
  { id: 'vr-bed2', label: '次卧2', bpX: 8.22, bpZ: 2.76, yaw: -2.48 },
]

export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'living',
    label: '客餐厅实景',
    position: [toWorldX(6.14), 1.38, toWorldZ(10.18)],
    target: [toWorldX(2.48), 1.24, toWorldZ(7.15)],
  },
  {
    id: 'southView',
    label: '南向大横厅',
    position: [toWorldX(1.38), 1.42, toWorldZ(4.55)],
    target: [toWorldX(3.85), 1.22, toWorldZ(9.25)],
  },
  {
    id: 'kitchen',
    label: '精装明厨',
    position: [toWorldX(1.48), 1.42, toWorldZ(2.18)],
    target: [toWorldX(1.26), 1.06, toWorldZ(0.45)],
  },
  {
    id: 'balcony',
    label: '南阳台与落地窗',
    position: [toWorldX(3.30), 1.32, toWorldZ(10.62)],
    target: [toWorldX(0.58), 1.06, toWorldZ(11.12)],
  },
  {
    id: 'master',
    label: '主卧套间',
    position: [toWorldX(7.52), 1.36, toWorldZ(11.28)],
    target: [toWorldX(9.12), 1.04, toWorldZ(9.22)],
  },
  {
    id: 'overview',
    label: '全屋鸟瞰',
    position: [-1.85, 11.4, 14.2],
    target: [1.75, 0.4, 0.15],
  },
  {
    id: 'bedrooms',
    label: '北向双次卧',
    position: [toWorldX(6.55), 5.65, toWorldZ(0.85)],
    target: [toWorldX(6.55), 0.72, toWorldZ(4.25)],
  },
  {
    id: 'top',
    label: '平面俯视',
    position: [1.85, 19.6, 0.2],
    target: [1.85, 0, -0.05],
  },
]
