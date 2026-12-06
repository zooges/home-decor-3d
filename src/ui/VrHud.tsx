import type { MouseEvent } from 'react'
import { VR_WAYPOINTS } from '../catalog/anchors'
import { APARTMENT_DIMENSIONS, toWorldX, toWorldZ } from '../catalog/floorPlan'
import { useDecorStore } from '../store/useDecorStore'

interface MiniRoomRect {
  id: string
  label: string
  x1: number
  z1: number
  x2: number
  z2: number
  fill: string
}

const MINI_ROOMS: MiniRoomRect[] = [
  { id: 'kitchen', label: '厨', x1: 0.08, z1: 0.08, x2: 2.88, z2: 1.85, fill: '#eae6de' },
  { id: 'dining', label: '餐', x1: 0.08, z1: 1.94, x2: 2.90, z2: 5.34, fill: '#f3efe8' },
  { id: 'bed1', label: '次卧1', x1: 3.02, z1: 2.44, x2: 5.78, z2: 5.32, fill: '#efe4d3' },
  { id: 'gbath', label: '卫', x1: 5.88, z1: 2.44, x2: 7.34, z2: 4.26, fill: '#e6e8ea' },
  { id: 'bed2', label: '次卧2', x1: 7.44, z1: 2.44, x2: 10.04, z2: 5.32, fill: '#efe4d3' },
  { id: 'living', label: '客厅', x1: 0.08, z1: 5.42, x2: 6.64, z2: 10.06, fill: '#f7f4ee' },
  { id: 'mbath', label: '主卫', x1: 7.86, z1: 5.44, x2: 10.04, z2: 7.56, fill: '#e6e8ea' },
  { id: 'master', label: '主卧', x1: 6.76, z1: 7.66, x2: 10.04, z2: 11.58, fill: '#efe4d3' },
  { id: 'balcony', label: '阳台', x1: 0.08, z1: 10.16, x2: 6.64, z2: 11.58, fill: '#ebe8e0' },
]

const W = APARTMENT_DIMENSIONS.width
const D = APARTMENT_DIMENSIONS.depth

/**
 * 第一人称 VR 漫游专属界面：
 * - 左下角可交互户型雷达小地图（实时指示站位与视线朝向，点击任意位置即瞬移走过去）
 * - 底部快捷房间传送点 + 站姿/坐姿切换 + 点地板漫步/点墙地换材模式切换
 */
export function VrHud() {
  const viewMode = useDecorStore((s) => s.viewMode)
  const vrPose = useDecorStore((s) => s.vrPose)
  const vrClickMode = useDecorStore((s) => s.vrClickMode)
  const enterVrAt = useDecorStore((s) => s.enterVrAt)
  const teleportVrToWorld = useDecorStore((s) => s.teleportVrToWorld)
  const setVrEyeHeight = useDecorStore((s) => s.setVrEyeHeight)
  const setVrClickMode = useDecorStore((s) => s.setVrClickMode)
  const setViewMode = useDecorStore((s) => s.setViewMode)

  if (viewMode !== 'vr') return null

  const userBpX = vrPose.x + W / 2
  const userBpZ = vrPose.z + D / 2

  // 计算视野锥形方向（前向世界向量为 (-sin(yaw), -cos(yaw))）
  const fx = -Math.sin(vrPose.yaw)
  const fz = -Math.cos(vrPose.yaw)
  const coneLen = 1.65
  const spread = 0.46
  const lx = userBpX + (fx * Math.cos(spread) - fz * Math.sin(spread)) * coneLen
  const lz = userBpZ + (fx * Math.sin(spread) + fz * Math.cos(spread)) * coneLen
  const rx = userBpX + (fx * Math.cos(-spread) - fz * Math.sin(-spread)) * coneLen
  const rz = userBpZ + (fx * Math.sin(-spread) + fz * Math.cos(-spread)) * coneLen

  const handleMinimapClick = (e: MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const bpX = ((e.clientX - rect.left) / rect.width) * W
    const bpZ = ((e.clientY - rect.top) / rect.height) * D
    teleportVrToWorld(toWorldX(bpX), toWorldZ(bpZ))
  }

  return (
    <>
      {/* 左下角交互户型雷达小地图 */}
      <div className="vr-minimap" aria-label="户型小地图（点击任意房间可瞬移）">
        <div className="vr-minimap__head">
          <span>户型定位</span>
          <span className="vr-minimap__hint">点地图瞬移</span>
        </div>
        <svg
          className="vr-minimap__svg"
          viewBox={`0 0 ${W} ${D}`}
          onClick={handleMinimapClick}
          role="img"
          aria-label="点击平面图任意位置切换漫游位置"
        >
          {MINI_ROOMS.map((room) => (
            <g key={room.id}>
              <rect
                x={room.x1}
                y={room.z1}
                width={room.x2 - room.x1}
                height={room.z2 - room.z1}
                fill={room.fill}
                stroke="#9e9588"
                strokeWidth="0.09"
                rx="0.08"
              />
              <text
                x={(room.x1 + room.x2) / 2}
                y={(room.z1 + room.z2) / 2 + 0.24}
                textAnchor="middle"
                fontSize="0.62"
                fill="#5e574e"
                fontWeight="500"
                style={{ pointerEvents: 'none', userSelect: 'none' }}
              >
                {room.label}
              </text>
            </g>
          ))}

          {/* 视野方向扇形锥 */}
          <polygon
            points={`${userBpX},${userBpZ} ${lx},${lz} ${rx},${rz}`}
            fill="rgba(181, 86, 53, 0.26)"
            style={{ pointerEvents: 'none' }}
          />
          {/* 当前人眼坐标红点 */}
          <circle
            cx={userBpX}
            cy={userBpZ}
            r="0.34"
            fill="#b55635"
            stroke="#ffffff"
            strokeWidth="0.14"
            style={{ pointerEvents: 'none' }}
          />
        </svg>
      </div>

      {/* 底部 VR 房间传送与姿态控制条 */}
      <div className="vr-hud" role="region" aria-label="VR 漫游控制栏">
        <div className="vr-hud__rooms" role="group" aria-label="快速直达房间">
          {VR_WAYPOINTS.map((wp) => {
            const dist = Math.hypot(userBpX - wp.bpX, userBpZ - wp.bpZ)
            const isNear = dist < 0.85
            return (
              <button
                key={wp.id}
                type="button"
                className={`vr-pill ${isNear ? 'is-active' : ''}`}
                onClick={() => enterVrAt(wp.bpX, wp.bpZ, wp.yaw)}
              >
                {wp.label}
              </button>
            )
          })}
        </div>

        <div className="vr-hud__tools">
          <div className="vr-seg" role="group" aria-label="视角高度">
            <button
              type="button"
              className={`vr-seg__btn ${vrPose.eyeHeight > 1.35 ? 'is-active' : ''}`}
              aria-pressed={vrPose.eyeHeight > 1.35}
              onClick={() => setVrEyeHeight(1.6)}
            >
              站姿 1.6m
            </button>
            <button
              type="button"
              className={`vr-seg__btn ${vrPose.eyeHeight <= 1.35 ? 'is-active' : ''}`}
              aria-pressed={vrPose.eyeHeight <= 1.35}
              onClick={() => setVrEyeHeight(1.15)}
            >
              坐姿 1.15m
            </button>
          </div>

          <div className="vr-seg" role="group" aria-label="地面点击行为">
            <button
              type="button"
              className={`vr-seg__btn ${vrClickMode === 'walk' ? 'is-active' : ''}`}
              aria-pressed={vrClickMode === 'walk'}
              onClick={() => setVrClickMode('walk')}
            >
              点地漫步
            </button>
            <button
              type="button"
              className={`vr-seg__btn ${vrClickMode === 'edit' ? 'is-active' : ''}`}
              aria-pressed={vrClickMode === 'edit'}
              onClick={() => setVrClickMode('edit')}
            >
              点地换材
            </button>
          </div>

          <button
            type="button"
            className="vr-exit-btn"
            onClick={() => setViewMode('orbit')}
          >
            退出 VR
          </button>
        </div>
      </div>
    </>
  )
}
