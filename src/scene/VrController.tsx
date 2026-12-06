import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { clampVrWorldPos, useDecorStore } from '../store/useDecorStore'
import { computeAdaptiveFov } from './RoomScene'

const WALK_SPEED = 2.65
const PITCH_MIN = -0.92
const PITCH_MAX = 0.88

function shortestAngleDiff(from: number, to: number): number {
  let diff = (to - from + Math.PI) % (Math.PI * 2)
  if (diff < 0) diff += Math.PI * 2
  return diff - Math.PI
}

/**
 * 第一人称 VR 漫游控制器：
 * - 无 PointerLock 束缚：鼠标左键在画布拖动即可 360° 环顾四周，同时所有 UI 按钮与家具交互保持自由可点
 * - 支持地面点击平滑漫步、WASD / 方向键自由行走、房间传送点与小地图瞬移、站姿(1.60m)/坐姿(1.15m)切换
 */
export function VrController() {
  const { camera, gl, size } = useThree()
  const viewMode = useDecorStore((s) => s.viewMode)
  const cameraLens = useDecorStore((s) => s.cameraLens)
  const vrTeleportTarget = useDecorStore((s) => s.vrTeleportTarget)

  const posRef = useRef(new THREE.Vector3())
  const yawRef = useRef(-0.68)
  const pitchRef = useRef(-0.04)
  const eyeHeightRef = useRef(1.6)
  const keysRef = useRef<Set<string>>(new Set())
  const dragLookRef = useRef({
    active: false,
    lastX: 0,
    lastY: 0,
  })
  const glideRef = useRef<{
    active: boolean
    x: number
    z: number
    yaw?: number
  }>({ active: false, x: 0, z: 0 })
  const syncTimerRef = useRef(0)
  const eulerRef = useRef(new THREE.Euler(0, 0, 0, 'YXZ'))

  // 进入/退出 VR 或切换横竖屏/焦段时同步自然广角 FOV 并初始化人眼位置
  useEffect(() => {
    if (camera instanceof THREE.PerspectiveCamera) {
      const vrLens = cameraLens === 'eye' ? 'standard' : 'wide'
      camera.fov =
        viewMode === 'vr'
          ? computeAdaptiveFov(vrLens, size.width, size.height)
          : computeAdaptiveFov(cameraLens, size.width, size.height)
      camera.updateProjectionMatrix()
    }
    if (viewMode === 'vr') {
      const pose = useDecorStore.getState().vrPose
      posRef.current.set(pose.x, pose.eyeHeight, pose.z)
      yawRef.current = pose.yaw
      pitchRef.current = pose.pitch
      eyeHeightRef.current = pose.eyeHeight
      glideRef.current.active = false

      camera.position.copy(posRef.current)
      eulerRef.current.set(pitchRef.current, yawRef.current, 0, 'YXZ')
      camera.quaternion.setFromEuler(eulerRef.current)
    } else {
      keysRef.current.clear()
      dragLookRef.current.active = false
      glideRef.current.active = false
    }
  }, [camera, cameraLens, size.height, size.width, viewMode])

  // 响应地面点击平滑行走 / 房间传送 / 户型小地图点击
  useEffect(() => {
    if (viewMode !== 'vr' || !vrTeleportTarget) return
    glideRef.current = {
      active: true,
      x: vrTeleportTarget.x,
      z: vrTeleportTarget.z,
      yaw: vrTeleportTarget.yaw,
    }
  }, [viewMode, vrTeleportTarget])

  // 键盘 WASD / 方向键漫游监听
  useEffect(() => {
    if (viewMode !== 'vr') return

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return
      }
      if (
        [
          'KeyW',
          'KeyA',
          'KeyS',
          'KeyD',
          'ArrowUp',
          'ArrowDown',
          'ArrowLeft',
          'ArrowRight',
        ].includes(e.code)
      ) {
        keysRef.current.add(e.code)
        glideRef.current.active = false
      }
    }

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code)
    }

    const onBlur = () => {
      keysRef.current.clear()
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [viewMode])

  // 画布左键拖动 360° 环顾四周（拖动家具时自动让位不冲突）
  useEffect(() => {
    if (viewMode !== 'vr') return
    const dom = gl.domElement

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return
      const s = useDecorStore.getState()
      if (s.gizmoDragging || s.draggingFurnitureId) return
      dragLookRef.current = {
        active: true,
        lastX: e.clientX,
        lastY: e.clientY,
      }
    }

    const onPointerMove = (e: PointerEvent) => {
      if (!dragLookRef.current.active) return
      const s = useDecorStore.getState()
      if (s.gizmoDragging || s.draggingFurnitureId) {
        dragLookRef.current.active = false
        return
      }
      const dx = e.clientX - dragLookRef.current.lastX
      const dy = e.clientY - dragLookRef.current.lastY
      dragLookRef.current.lastX = e.clientX
      dragLookRef.current.lastY = e.clientY

      yawRef.current += dx * 0.0042
      pitchRef.current = Math.max(
        PITCH_MIN,
        Math.min(PITCH_MAX, pitchRef.current + dy * 0.0036)
      )
      // 用户主动转头时不再强制朝向传送默认方向
      if (glideRef.current.active) {
        glideRef.current.yaw = undefined
      }
    }

    const onPointerUp = () => {
      dragLookRef.current.active = false
    }

    dom.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerUp)
    return () => {
      dom.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerUp)
    }
  }, [gl.domElement, viewMode])

  useFrame((_, rawDelta) => {
    if (viewMode !== 'vr') return
    const delta = Math.min(rawDelta, 0.05)
    const state = useDecorStore.getState()

    // 1. 站姿/坐姿眼高平滑过渡
    const targetEye = state.vrPose.eyeHeight
    eyeHeightRef.current += (targetEye - eyeHeightRef.current) * (1 - Math.exp(-delta * 8))

    // 2. WASD / 方向键自由漫步
    const keys = keysRef.current
    const moveF =
      (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
      (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0)
    const moveR =
      (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) -
      (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0)

    if (moveF !== 0 || moveR !== 0) {
      const sinY = Math.sin(yawRef.current)
      const cosY = Math.cos(yawRef.current)
      // 前向 (-sinY, -cosY), 右向 (cosY, -sinY)
      let vx = -sinY * moveF + cosY * moveR
      let vz = -cosY * moveF - sinY * moveR
      const mag = Math.hypot(vx, vz) || 1
      vx = (vx / mag) * WALK_SPEED * delta
      vz = (vz / mag) * WALK_SPEED * delta
      const [cx, cz] = clampVrWorldPos(posRef.current.x + vx, posRef.current.z + vz)
      posRef.current.x = cx
      posRef.current.z = cz
    } else if (glideRef.current.active) {
      // 3. 地面点击 / 小地图 / 传送点平滑滑步移动
      const step = 1 - Math.exp(-delta * 6.8)
      posRef.current.x += (glideRef.current.x - posRef.current.x) * step
      posRef.current.z += (glideRef.current.z - posRef.current.z) * step
      if (glideRef.current.yaw !== undefined) {
        yawRef.current += shortestAngleDiff(yawRef.current, glideRef.current.yaw) * step
      }
      const dist = Math.hypot(
        glideRef.current.x - posRef.current.x,
        glideRef.current.z - posRef.current.z
      )
      const yawDist =
        glideRef.current.yaw !== undefined
          ? Math.abs(shortestAngleDiff(yawRef.current, glideRef.current.yaw))
          : 0
      if (dist < 0.025 && yawDist < 0.025) {
        posRef.current.x = glideRef.current.x
        posRef.current.z = glideRef.current.z
        if (glideRef.current.yaw !== undefined) {
          yawRef.current = glideRef.current.yaw
        }
        glideRef.current.active = false
      }
    }

    posRef.current.y = eyeHeightRef.current
    camera.position.copy(posRef.current)
    eulerRef.current.set(pitchRef.current, yawRef.current, 0, 'YXZ')
    camera.quaternion.setFromEuler(eulerRef.current)

    // 4. 节流同步当前位姿给小地图雷达（约 15Hz，避免多余渲染）
    syncTimerRef.current += delta
    if (syncTimerRef.current >= 0.066) {
      syncTimerRef.current = 0
      const prev = state.vrPose
      if (
        Math.abs(prev.x - posRef.current.x) > 0.015 ||
        Math.abs(prev.z - posRef.current.z) > 0.015 ||
        Math.abs(prev.yaw - yawRef.current) > 0.025 ||
        Math.abs(prev.pitch - pitchRef.current) > 0.025
      ) {
        state.setVrPose({
          x: posRef.current.x,
          z: posRef.current.z,
          yaw: yawRef.current,
          pitch: pitchRef.current,
        })
      }
    }
  })

  return null
}
