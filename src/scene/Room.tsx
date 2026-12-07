import { Line } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import {
  CURTAIN_OPTIONS,
  DOOR_OPTIONS,
  findOptionOrFirst,
  RUG_OPTIONS,
  SIDEBOARD_OPTIONS,
  TV_WALL_PANEL_OPTIONS,
  TV_WALL_SLAT_OPTIONS,
  WARDROBE_OPTIONS,
  type DecorFinishOption,
} from '../catalog/decorElements'
import {
  APARTMENT_DIMENSIONS,
  APARTMENT_WALLS,
  CEILING_ZONES,
  FLOOR_ZONES,
  getRoomAtWorldPos,
  getRoomById,
  ROOM_LABELS,
  toWorldX,
  toWorldZ,
  type WallOpeningSpec,
  type WallSpec,
} from '../catalog/floorPlan'
import { getMaterialById } from '../catalog/materials'
import { useDecorStore } from '../store/useDecorStore'
import type { BuiltInDecorId, LightingPresetId, SurfaceId, WallDisplayMode } from '../types/decor'
import { kelvinToHex } from '../utils/colorTemp'
import { ApartmentFixtures } from './ApartmentFixtures'
import { popPointerCursor, pushPointerCursor } from './cursorManager'
import {
  ensureNormalizedPanelUv,
  ensurePerIslandArtUv,
  ensureWorldBoxUv,
  getBuiltInArtworkTexture,
  getDecorPbrSet,
} from './decorTextures'
import {
  enhanceModelMaterialsWithMicroPbr,
  upgradeToPhysicalFabricMaterial,
} from './furniturePbrMaps'
import { LabelSprite } from './LabelSprite'
import {
  cloneSceneWithUniqueMaterials,
  resolvePublicUrl,
  useOptionalGltf,
} from './useOptionalGltf'
import { useSurfaceMaterial } from './useSurfaceMaterial'

const HIGHLIGHT_COLOR = '#b55635'
const TILE_UNIT = APARTMENT_DIMENSIONS.tileUnit
const FLOOR_SURFACES = new Set<SurfaceId>(['floor', 'bedroomFloor', 'wetFloor'])

let cachedRoomAoTex: THREE.Texture | null = null
let cachedRoomLightmapTex: THREE.Texture | null = null
let cachedBathMirrorTex: THREE.CanvasTexture | null = null
const aoLoader = new THREE.TextureLoader()
const roomFloorMatCache = new Map<string, THREE.MeshPhysicalMaterial>()

function getBathMirrorTexture(): THREE.CanvasTexture {
  if (cachedBathMirrorTex) return cachedBathMirrorTex
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')!
  const bg = ctx.createLinearGradient(0, 0, 512, 512)
  bg.addColorStop(0, '#eef3f7')
  bg.addColorStop(0.45, '#f6f3ee')
  bg.addColorStop(0.78, '#e6e1d8')
  bg.addColorStop(1, '#d8d2c8')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 512, 512)
  // 柔和自然窗光高光斜带（避免卫浴镜面映出摄影棚黑色背景幕布）
  ctx.fillStyle = 'rgba(255, 255, 255, 0.42)'
  ctx.beginPath()
  ctx.moveTo(48, 0)
  ctx.lineTo(168, 0)
  ctx.lineTo(44, 512)
  ctx.lineTo(-40, 512)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = 'rgba(255, 255, 255, 0.24)'
  ctx.beginPath()
  ctx.moveTo(212, 0)
  ctx.lineTo(256, 0)
  ctx.lineTo(132, 512)
  ctx.lineTo(88, 512)
  ctx.closePath()
  ctx.fill()
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  cachedBathMirrorTex = tex
  return tex
}

function getOrCreateOverrideFloorMaterial(materialId: string): THREE.MeshPhysicalMaterial | null {
  const existing = roomFloorMatCache.get(materialId)
  if (existing) return existing
  const asset = getMaterialById(materialId)
  if (!asset) return null
  const isStone = asset.pattern === 'marble-tile' || asset.pattern === 'terrazzo'
  const isSoftMatte = asset.pattern === 'soft-matte-tile'
  const isWoodTile = asset.pattern === 'wood-tile'
  const isWood = asset.pattern === 'herringbone-wood' || asset.pattern === 'plank-wood'
  const mat = new THREE.MeshPhysicalMaterial({
    name: `RoomFloorOverride_${materialId}`,
    color: asset.color,
    roughness: isStone ? 0.72 : isSoftMatte ? 0.86 : isWoodTile ? 0.84 : isWood ? 0.76 : 0.88,
    metalness: asset.metalness,
    clearcoat: isStone ? 0.30 : isSoftMatte ? 0.14 : isWoodTile ? 0.16 : isWood ? 0.22 : 0.08,
    clearcoatRoughness: isStone ? 0.26 : isSoftMatte ? 0.42 : isWoodTile ? 0.38 : isWood ? 0.32 : 0.48,
    specularIntensity: isStone ? 0.65 : isSoftMatte ? 0.44 : isWoodTile ? 0.46 : isWood ? 0.54 : 0.34,
    side: THREE.FrontSide,
  })
  const configure = (tex: THREE.Texture, isColor: boolean) => {
    tex.wrapS = THREE.RepeatWrapping
    tex.wrapT = THREE.RepeatWrapping
    tex.repeat.set(asset.repeat[0], asset.repeat[1])
    tex.anisotropy = 16
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace
    tex.needsUpdate = true
  }
  if (asset.mapUrl) {
    aoLoader.load(resolvePublicUrl(asset.mapUrl), (t) => {
      configure(t, true)
      mat.map = t
      mat.color.set(asset.tintColor ?? '#ffffff')
      mat.needsUpdate = true
    })
  }
  if (asset.normalUrl) {
    aoLoader.load(resolvePublicUrl(asset.normalUrl), (t) => {
      configure(t, false)
      mat.normalMap = t
      const ns = asset.normalScale ?? 0.55
      mat.normalScale.set(ns, ns)
      mat.needsUpdate = true
    })
  }
  if (asset.roughnessUrl) {
    aoLoader.load(resolvePublicUrl(asset.roughnessUrl), (t) => {
      configure(t, false)
      mat.roughnessMap = t
      mat.needsUpdate = true
    })
  }
  roomFloorMatCache.set(materialId, mat)
  return mat
}

function useRoomCyclesMaps(): { aoTex: THREE.Texture | null; lightmapTex: THREE.Texture | null } {
  const [aoTex, setAoTex] = useState<THREE.Texture | null>(cachedRoomAoTex)
  const [lightmapTex, setLightmapTex] = useState<THREE.Texture | null>(cachedRoomLightmapTex)

  useEffect(() => {
    let cancelled = false
    if (!cachedRoomAoTex) {
      aoLoader.load(
        resolvePublicUrl('textures/room-ao.jpg'),
        (loaded) => {
          if (cancelled) {
            loaded.dispose()
            return
          }
          loaded.flipY = false
          loaded.channel = 1
          loaded.colorSpace = THREE.NoColorSpace
          loaded.anisotropy = 4
          loaded.needsUpdate = true
          cachedRoomAoTex = loaded
          setAoTex(loaded)
        },
        undefined,
        () => {}
      )
    }
    if (!cachedRoomLightmapTex) {
      aoLoader.load(
        resolvePublicUrl('textures/room-lightmap.jpg'),
        (loaded) => {
          if (cancelled) {
            loaded.dispose()
            return
          }
          loaded.flipY = false
          loaded.channel = 1
          loaded.colorSpace = THREE.SRGBColorSpace
          loaded.anisotropy = 4
          loaded.needsUpdate = true
          cachedRoomLightmapTex = loaded
          setLightmapTex(loaded)
        },
        undefined,
        () => {}
      )
    }
    return () => {
      cancelled = true
    }
  }, [])

  return { aoTex, lightmapTex }
}

function computeLightmapStrength(preset: LightingPresetId, sunBrightness: number): number {
  // 适度收敛叠加式间接光强度（保留 Cycles 真实窗光衰减与深邃立体阴影反差，彻底消除“发灰发雾”感）
  const sun = Math.max(0, Math.min(1.6, sunBrightness))
  if (preset === 'night') return 0.06
  if (preset === 'warm') return 0.52 + 0.40 * sun
  if (preset === 'studio') return 0.62 + 0.44 * sun
  return 0.58 + 0.42 * sun
}

function matchDecorId(name: string): BuiltInDecorId | null {
  const lower = name.trim().toLowerCase()
  if (lower === 'tvfeaturepanel' || lower === 'tvfeatureslats' || lower === 'tvaccentleds') {
    return 'tvWall'
  }
  if (lower === 'masterheadboardslats' || lower === 'masterheadboardled') {
    return 'masterHeadboard'
  }
  if (lower === 'curtainlivingdrapes' || lower === 'curtainlivingsheer') return 'curtainLiving'
  if (lower === 'curtainmasterdrapes' || lower === 'curtainmastersheer') return 'curtainMaster'
  if (lower === 'rugliving') return 'rugLiving'
  if (lower === 'rugmaster') return 'rugMaster'
  if (lower === 'wardrobemaster' || lower === 'wardrobemasterhandles') return 'wardrobeMaster'
  if (lower === 'wardrobebed1' || lower === 'wardrobebed1handles') return 'wardrobeBed1'
  if (lower === 'wardrobebed2' || lower === 'wardrobebed2handles') return 'wardrobeBed2'
  if (
    lower === 'laundrycabinet' ||
    lower === 'laundryhandles' ||
    lower === 'laundrywasherbody' ||
    lower === 'laundrywasherpanels' ||
    lower === 'laundrywasherrings' ||
    lower === 'laundrywasherglass' ||
    lower === 'laundrysinktop' ||
    lower === 'laundrysinkchrome' ||
    lower === 'laundryled'
  ) {
    return 'laundryCabinet'
  }
  if (
    lower === 'entryshoecabinet' ||
    lower === 'entrycabinetwood' ||
    lower === 'entrycabinethandles' ||
    lower === 'entryleds' ||
    lower === 'entrymat'
  ) {
    return 'entryCabinet'
  }
  if (
    lower === 'kitchencabinets' ||
    lower === 'kitchenhandles' ||
    lower === 'kitchencountertops' ||
    lower === 'kitchenchrome' ||
    lower === 'kitchenfridge' ||
    lower === 'kitchenappliances' ||
    lower === 'kitchenslidingglass' ||
    lower === 'kitchenaccentleds'
  ) {
    return 'kitchenCabinets'
  }
  if (
    lower === 'bathvanities' ||
    lower === 'bathhandles' ||
    lower === 'bathcountertops' ||
    lower === 'bathceramics' ||
    lower === 'bathchrome' ||
    lower === 'bathmirrors' ||
    lower === 'bathleds' ||
    lower === 'showerglass'
  ) {
    return 'bathFixtures'
  }
  if (
    lower === 'livingsideboard' ||
    lower === 'livingsideboardtop' ||
    lower === 'livingsideboardcoffee' ||
    lower.startsWith('potted_plant_04') ||
    lower.startsWith('ceramic_vase') ||
    lower.includes('haworthia') ||
    lower.startsWith('cylinder') ||
    lower.startsWith('plane') ||
    lower.startsWith('mesh')
  ) {
    return 'sideboard'
  }
  if (lower === 'balconytablestools' || lower === 'balconytablelegs') return 'balconySet'
  if (lower === 'artlivingframe' || lower === 'artlivingcanvas') return 'artworkLiving'
  if (lower === 'artfoyerframe' || lower === 'artfoyercanvas') return 'artworkFoyer'
  if (
    lower === 'doorleaves' ||
    lower === 'doorframes' ||
    lower === 'doormetalinlay' ||
    lower === 'entrydoor' ||
    lower === 'entrysmartlock' ||
    lower === 'doorhardware'
  ) {
    return 'doors'
  }
  return null
}

function applyDecorFinishOption(
  node: THREE.Mesh,
  mat: THREE.MeshStandardMaterial,
  opt: DecorFinishOption,
  selectedHighlight: boolean
): void {
  let targetMat: THREE.MeshStandardMaterial = mat
  if (opt.isFabric) {
    const phys = upgradeToPhysicalFabricMaterial(mat, 0.78)
    if (phys !== mat) {
      node.material = phys
      targetMat = phys
    }
  }
  if (opt.pbrDir) {
    const pbr = getDecorPbrSet(opt.pbrDir, opt.repeat ?? [2, 2])
    targetMat.map = opt.normalOnly ? null : pbr.map
    targetMat.normalMap = pbr.normalMap
    const isRug = node.name.trim().toLowerCase().startsWith('rug')
    const ns = isRug ? 1.45 : opt.isFabric ? 0.85 : opt.normalOnly ? 0.14 : 0.52
    targetMat.normalScale.set(ns, ns)
    targetMat.roughnessMap = opt.normalOnly && !opt.isFabric ? null : pbr.roughnessMap
    targetMat.roughness = opt.isFabric ? 0.96 : opt.normalOnly ? opt.roughness : 1.0
  } else {
    targetMat.map = null
    targetMat.normalMap = null
    targetMat.roughnessMap = null
    targetMat.roughness = opt.roughness
  }
  targetMat.color.set(opt.color)
  targetMat.metalness = opt.metalness
  targetMat.envMapIntensity = opt.isFabric ? 0.34 : 0.5
  if (targetMat instanceof THREE.MeshPhysicalMaterial && opt.isFabric) {
    const isRug = node.name.trim().toLowerCase().startsWith('rug')
    targetMat.sheen = isRug ? 0.24 : 0.68
    targetMat.sheenRoughness = isRug ? 0.94 : 0.88
    targetMat.specularIntensity = isRug ? 0.08 : 0.14
    targetMat.sheenColor.copy(targetMat.color).lerp(new THREE.Color('#fffaf2'), isRug ? 0.22 : 0.42)
  }
  if (selectedHighlight) {
    targetMat.emissive.set('#b55635')
    targetMat.emissiveIntensity = 0.045
  } else {
    targetMat.emissive.set('#000000')
    targetMat.emissiveIntensity = 0
  }
  targetMat.needsUpdate = true
}

function useUploadedTexture(objectUrl: string | undefined): THREE.Texture | null {
  const [tex, setTex] = useState<THREE.Texture | null>(null)
  useEffect(() => {
    if (!objectUrl) {
      setTex(null)
      return
    }
    let cancelled = false
    let owned: THREE.Texture | null = null
    aoLoader.load(
      objectUrl,
      (loaded) => {
        if (cancelled) {
          loaded.dispose()
          return
        }
        loaded.colorSpace = THREE.SRGBColorSpace
        loaded.anisotropy = 8
        loaded.needsUpdate = true
        owned = loaded
        setTex(loaded)
      },
      undefined,
      () => {
        if (!cancelled) setTex(null)
      }
    )
    return () => {
      cancelled = true
      if (owned) owned.dispose()
    }
  }, [objectUrl])
  return tex
}

const ROOM_FLOOR_SURFACE_MAP: Record<string, { surface: SurfaceId; roomId: string }> = {
  floor_living: { surface: 'floor', roomId: 'living' },
  floor_dining: { surface: 'floor', roomId: 'dining' },
  floor_foyer: { surface: 'floor', roomId: 'foyer' },
  floor_bed1: { surface: 'bedroomFloor', roomId: 'bed1' },
  floor_bed2: { surface: 'bedroomFloor', roomId: 'bed2' },
  floor_master: { surface: 'bedroomFloor', roomId: 'master' },
  floor_kitchen: { surface: 'wetFloor', roomId: 'kitchen' },
  floor_guestbath: { surface: 'wetFloor', roomId: 'guestBath' },
  floor_masterbath: { surface: 'wetFloor', roomId: 'masterBath' },
  floor_balcony: { surface: 'wetFloor', roomId: 'balcony' },
}

function matchSurfaceAndRoom(name: string): { surface: SurfaceId; roomId?: string } | null {
  const lower = name.trim().toLowerCase()
  if (ROOM_FLOOR_SURFACE_MAP[lower]) {
    return ROOM_FLOOR_SURFACE_MAP[lower]
  }
  if (lower === 'wall' || lower.startsWith('wall_') || lower.startsWith('wall-')) {
    return { surface: 'wall' }
  }
  if (
    lower === 'bedroomfloor' ||
    lower.startsWith('bedroomfloor_') ||
    lower.startsWith('bedroom_floor')
  ) {
    return { surface: 'bedroomFloor' }
  }
  if (lower === 'wetfloor' || lower.startsWith('wetfloor_') || lower.startsWith('wet_floor')) {
    return { surface: 'wetFloor' }
  }
  if (lower === 'floor' || lower.startsWith('floor_') || lower.startsWith('floor-')) {
    return { surface: 'floor' }
  }
  if (lower === 'ceiling' || lower.startsWith('ceiling_') || lower.startsWith('ceiling-')) {
    return { surface: 'ceiling' }
  }
  return null
}

/**
 * 按真实世界米制比例创建平面 UV（基准 2.8m = 1 UV），确保全屋所有房间贴图密度一致、拼接无错位
 */
function createMeterPlaneGeometry(
  width: number,
  height: number,
  uOffsetMeters: number,
  vOffsetMeters: number
): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(width, height)
  const uv = geo.attributes.uv
  const u0 = uOffsetMeters / TILE_UNIT
  const u1 = (uOffsetMeters + width) / TILE_UNIT
  const v0 = vOffsetMeters / TILE_UNIT
  const v1 = (vOffsetMeters + height) / TILE_UNIT
  uv.setXY(0, u0, v1)
  uv.setXY(1, u1, v1)
  uv.setXY(2, u0, v0)
  uv.setXY(3, u1, v0)
  uv.needsUpdate = true
  return geo
}

interface WallPiece {
  xCenter: number
  yCenter: number
  width: number
  height: number
  uStart: number
  vStart: number
}

function buildWallPieces(
  length: number,
  wallHeight: number,
  openings: WallOpeningSpec[] = []
): WallPiece[] {
  const sorted = [...openings].sort((a, b) => a.start - b.start)
  const pieces: WallPiece[] = []
  let cursor = 0

  for (const op of sorted) {
    const opStart = Math.max(0, Math.min(length, op.start))
    const opEnd = Math.max(opStart, Math.min(length, op.end))

    if (opStart - cursor > 0.01) {
      const w = opStart - cursor
      pieces.push({
        xCenter: cursor + w / 2 - length / 2,
        yCenter: wallHeight / 2,
        width: w,
        height: wallHeight,
        uStart: cursor,
        vStart: 0,
      })
    }

    const opW = opEnd - opStart
    if (opW > 0.01) {
      // 窗台下实墙
      const sillH = Math.min(op.bottom, wallHeight)
      if (sillH > 0.01) {
        pieces.push({
          xCenter: opStart + opW / 2 - length / 2,
          yCenter: sillH / 2,
          width: opW,
          height: sillH,
          uStart: opStart,
          vStart: 0,
        })
      }
      // 门洞/窗洞上方过梁实墙（矮墙剖视模式下自动裁剪）
      if (wallHeight - op.top > 0.01) {
        const headerH = wallHeight - op.top
        pieces.push({
          xCenter: opStart + opW / 2 - length / 2,
          yCenter: op.top + headerH / 2,
          width: opW,
          height: headerH,
          uStart: opStart,
          vStart: op.top,
        })
      }
    }

    cursor = opEnd
  }

  if (length - cursor > 0.01) {
    const w = length - cursor
    pieces.push({
      xCenter: cursor + w / 2 - length / 2,
      yCenter: wallHeight / 2,
      width: w,
      height: wallHeight,
      uStart: cursor,
      vStart: 0,
    })
  }

  return pieces
}

function WallSegmentMesh({
  spec,
  wallHeight,
  wallMaterial,
  onClickWall,
  pointerHandlers,
}: {
  spec: WallSpec
  wallHeight: number
  wallMaterial: THREE.MeshStandardMaterial
  onClickWall: (e: ThreeEvent<MouseEvent>) => void
  pointerHandlers: {
    onPointerOver: (e: ThreeEvent<PointerEvent>) => void
    onPointerOut: (e: ThreeEvent<PointerEvent>) => void
  }
}) {
  const wx1 = toWorldX(spec.x1)
  const wz1 = toWorldZ(spec.z1)
  const wx2 = toWorldX(spec.x2)
  const wz2 = toWorldZ(spec.z2)

  const dx = wx2 - wx1
  const dz = wz2 - wz1
  const length = Math.hypot(dx, dz)
  const rotY = Math.atan2(-dz, dx)
  const mx = (wx1 + wx2) / 2
  const mz = (wz1 + wz2) / 2
  const halfT = spec.thickness / 2

  // 判断外墙的室内面落在本地 +Z 还是 -Z
  const inwardSide = useMemo<'pos' | 'neg' | 'both'>(() => {
    if (spec.kind === 'interior') return 'both'
    const [nx, nz] = spec.inwardNormal ?? [0, 1]
    const lzX = Math.sin(rotY)
    const lzZ = Math.cos(rotY)
    const dot = lzX * nx + lzZ * nz
    return dot >= 0 ? 'pos' : 'neg'
  }, [rotY, spec.inwardNormal, spec.kind])

  const pieces = useMemo(
    () => buildWallPieces(length, wallHeight, spec.openings),
    [length, spec.openings, wallHeight]
  )

  const pieceGeometries = useMemo(
    () => pieces.map((p) => createMeterPlaneGeometry(p.width, p.height, p.uStart, p.vStart)),
    [pieces]
  )

  useEffect(() => {
    return () => {
      for (const g of pieceGeometries) g.dispose()
    }
  }, [pieceGeometries])

  // 计算室内隔墙顶面收口分段（跳过贯通至顶部的门洞）
  const topCaps = useMemo(() => {
    if (spec.kind === 'exterior') return []
    const caps: Array<{ xCenter: number; width: number }> = []
    const sorted = [...(spec.openings ?? [])].sort((a, b) => a.start - b.start)
    let cursor = 0
    for (const op of sorted) {
      const cutsTop = op.top >= wallHeight - 0.02
      if (cutsTop) {
        if (op.start - cursor > 0.01) {
          const w = op.start - cursor
          caps.push({ xCenter: cursor + w / 2 - length / 2, width: w })
        }
        cursor = op.end
      }
    }
    if (length - cursor > 0.01) {
      const w = length - cursor
      caps.push({ xCenter: cursor + w / 2 - length / 2, width: w })
    }
    return caps
  }, [length, spec.kind, spec.openings, wallHeight])

  return (
    <group name={`Wall_${spec.id}`} position={[mx, 0, mz]} rotation={[0, rotY, 0]}>
      {/* 墙体主饰面 */}
      {pieces.map((p, idx) => (
        <group key={idx}>
          {(inwardSide === 'pos' || inwardSide === 'both') && (
            <mesh
              geometry={pieceGeometries[idx]}
              position={[p.xCenter, p.yCenter, halfT]}
              material={wallMaterial}
              receiveShadow
              onClick={onClickWall}
              {...pointerHandlers}
            />
          )}
          {(inwardSide === 'neg' || inwardSide === 'both') && (
            <mesh
              geometry={pieceGeometries[idx]}
              position={[p.xCenter, p.yCenter, -halfT]}
              rotation={[0, Math.PI, 0]}
              material={wallMaterial}
              receiveShadow
              onClick={onClickWall}
              {...pointerHandlers}
            />
          )}
        </group>
      ))}

      {/* 室内隔墙顶面收口线（建筑剖面质感） */}
      {topCaps.map((cap, idx) => (
        <mesh
          key={`cap-${idx}`}
          position={[cap.xCenter, wallHeight, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <planeGeometry args={[cap.width, spec.thickness]} />
          <meshStandardMaterial color="#6e675e" roughness={0.85} />
        </mesh>
      ))}

      {/* 窗框、门套与入户门细部 */}
      {(spec.openings ?? []).map((op, idx) => {
        const opW = op.end - op.start
        const visibleTop = Math.min(op.top, wallHeight)
        const visibleBottom = Math.min(op.bottom, wallHeight)
        const opH = visibleTop - visibleBottom
        if (opH <= 0.05) return null
        const cx = op.start + opW / 2 - length / 2
        const cy = visibleBottom + opH / 2

        if (op.type === 'window') {
          // 南向全景落地窗采用单面朝室内的极细窗框，从南侧鸟瞰时不遮挡阳台与主卧
          if (op.southPanoramic) {
            const zFace = inwardSide === 'pos' ? halfT : -halfT
            const faceRot = inwardSide === 'pos' ? 0 : Math.PI
            return (
              <group key={`win-${idx}`} position={[cx, cy, zFace]} rotation={[0, faceRot, 0]}>
                <mesh position={[0, 0, -0.01]}>
                  <planeGeometry args={[opW, opH]} />
                  <meshStandardMaterial
                    color="#f6f8fa"
                    transparent
                    opacity={0.2}
                    roughness={0.12}
                    side={THREE.FrontSide}
                  />
                </mesh>
                {/* 窗台矮沿 */}
                <mesh position={[0, -opH / 2 + 0.02, 0.02]}>
                  <boxGeometry args={[opW + 0.04, 0.04, 0.08]} />
                  <meshStandardMaterial color="#cbb9a1" roughness={0.6} />
                </mesh>
              </group>
            )
          }

          return (
            <group key={`win-${idx}`} position={[cx, cy, 0]}>
              {/* 柔和采光玻璃 */}
              <mesh position={[0, 0, 0]}>
                <planeGeometry args={[opW - 0.04, opH - 0.04]} />
                <meshStandardMaterial
                  color="#f5f8fc"
                  transparent
                  opacity={0.48}
                  roughness={0.1}
                  side={THREE.DoubleSide}
                />
              </mesh>
              {/* 窗台板 */}
              <mesh position={[0, -opH / 2 + 0.02, 0]}>
                <boxGeometry args={[opW + 0.04, 0.04, spec.thickness + 0.04]} />
                <meshStandardMaterial color="#cab8a0" roughness={0.62} />
              </mesh>
              {/* 顶部与左右深古铜窗框 */}
              {wallHeight >= op.top - 0.02 && (
                <mesh position={[0, opH / 2 - 0.02, 0]}>
                  <boxGeometry args={[opW, 0.04, spec.thickness * 0.55]} />
                  <meshStandardMaterial color="#423d38" roughness={0.48} metalness={0.45} />
                </mesh>
              )}
              <mesh position={[-opW / 2 + 0.02, 0, 0]}>
                <boxGeometry args={[0.04, opH, spec.thickness * 0.55]} />
                <meshStandardMaterial color="#423d38" roughness={0.48} metalness={0.45} />
              </mesh>
              <mesh position={[opW / 2 - 0.02, 0, 0]}>
                <boxGeometry args={[0.04, opH, spec.thickness * 0.55]} />
                <meshStandardMaterial color="#423d38" roughness={0.48} metalness={0.45} />
              </mesh>
              {opW > 1.1 && (
                <mesh position={[0, 0, 0]}>
                  <boxGeometry args={[0.03, opH, spec.thickness * 0.4]} />
                  <meshStandardMaterial color="#423d38" roughness={0.48} metalness={0.45} />
                </mesh>
              )}
            </group>
          )
        }

        // 门洞与垭口极简木门套
        return (
          <group key={`door-${idx}`} position={[cx, cy, 0]}>
            <mesh position={[-opW / 2 + 0.018, 0, 0]}>
              <boxGeometry args={[0.036, opH, spec.thickness + 0.02]} />
              <meshStandardMaterial color={op.isEntry ? '#5c4636' : '#ddd6ca'} roughness={0.65} />
            </mesh>
            <mesh position={[opW / 2 - 0.018, 0, 0]}>
              <boxGeometry args={[0.036, opH, spec.thickness + 0.02]} />
              <meshStandardMaterial color={op.isEntry ? '#5c4636' : '#ddd6ca'} roughness={0.65} />
            </mesh>
            {wallHeight > op.top + 0.02 && (
              <mesh position={[0, opH / 2 - 0.018, 0]}>
                <boxGeometry args={[opW, 0.036, spec.thickness + 0.02]} />
                <meshStandardMaterial color={op.isEntry ? '#5c4636' : '#ddd6ca'} roughness={0.65} />
              </mesh>
            )}
            {/* 入户门门板（单面朝室内） */}
            {op.isEntry && (
              <mesh
                position={[0, 0, inwardSide === 'pos' ? 0.02 : -0.02]}
                rotation={[0, inwardSide === 'pos' ? 0 : Math.PI, 0]}
              >
                <planeGeometry args={[opW - 0.06, opH - 0.04]} />
                <meshStandardMaterial color="#6e5645" roughness={0.55} side={THREE.FrontSide} />
              </mesh>
            )}
          </group>
        )
      })}
    </group>
  )
}

function ProceduralApartment({
  materials,
  selectedSurface,
  wallMode,
  showRoomLabels,
  onSelectSurface,
}: {
  materials: Record<SurfaceId, THREE.MeshStandardMaterial>
  selectedSurface: SurfaceId | null
  wallMode: WallDisplayMode
  showRoomLabels: boolean
  onSelectSurface: (surface: SurfaceId) => void
}) {
  const wallHeight =
    wallMode === 'cutaway'
      ? APARTMENT_DIMENSIONS.cutawayHeight
      : APARTMENT_DIMENSIONS.height

  const floorGeometries = useMemo(
    () =>
      FLOOR_ZONES.map((zone) => {
        const w = zone.x2 - zone.x1
        const d = zone.z2 - zone.z1
        return createMeterPlaneGeometry(w, d, zone.x1, zone.z1)
      }),
    []
  )

  const ceilingGeometries = useMemo(
    () =>
      CEILING_ZONES.map((zone) => {
        const w = zone.x2 - zone.x1
        const d = zone.z2 - zone.z1
        return createMeterPlaneGeometry(w, d, zone.x1, zone.z1)
      }),
    []
  )

  useEffect(() => {
    return () => {
      for (const g of floorGeometries) g.dispose()
      for (const g of ceilingGeometries) g.dispose()
    }
  }, [ceilingGeometries, floorGeometries])

  const handleSurfaceClick = (surface: SurfaceId) => (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 5) return
    e.stopPropagation()
    onSelectSurface(surface)
  }

  const pointerHandlers = {
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation()
      pushPointerCursor()
    },
    onPointerOut: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation()
      popPointerCursor()
    },
  }

  return (
    <group name="RealApartment_IMG_8898">
      {/* 建筑模型底座（严格贴合户型 L 型轮廓） */}
      <group name="ApartmentPlinth">
        <mesh position={[toWorldX(1.48), -0.09, toWorldZ(1.185)]} receiveShadow>
          <boxGeometry args={[3.22, 0.16, 2.62]} />
          <meshStandardMaterial color="#d7d1c6" roughness={0.88} />
        </mesh>
        <mesh position={[toWorldX(5.065), -0.09, toWorldZ(7.02)]} receiveShadow>
          <boxGeometry args={[10.39, 0.16, 9.56]} />
          <meshStandardMaterial color="#d7d1c6" roughness={0.88} />
        </mesh>
      </group>

      {/* 分区地面：客餐厅地面 / 卧室地面 / 厨卫阳台 */}
      {FLOOR_ZONES.map((zone, idx) => {
        const cx = toWorldX((zone.x1 + zone.x2) / 2)
        const cz = toWorldZ((zone.z1 + zone.z2) / 2)
        const isZoneSelected = selectedSurface === zone.surface
        const x1 = toWorldX(zone.x1) + 0.03
        const x2 = toWorldX(zone.x2) - 0.03
        const z1 = toWorldZ(zone.z1) + 0.03
        const z2 = toWorldZ(zone.z2) - 0.03

        return (
          <group key={zone.id}>
            <mesh
              name={`Floor_${zone.id}`}
              geometry={floorGeometries[idx]}
              position={[cx, 0, cz]}
              rotation={[-Math.PI / 2, 0, 0]}
              material={materials[zone.surface]}
              receiveShadow
              onClick={handleSurfaceClick(zone.surface)}
              {...pointerHandlers}
            />
            {isZoneSelected && (
              <Line
                points={[
                  [x1, 0.015, z1],
                  [x2, 0.015, z1],
                  [x2, 0.015, z2],
                  [x1, 0.015, z2],
                  [x1, 0.015, z1],
                ]}
                color={HIGHLIGHT_COLOR}
                lineWidth={2}
              />
            )}
          </group>
        )
      })}

      {/* 全屋天花（仅完整层高模式挂载，朝下 FrontSide，俯视自动透视） */}
      {wallMode === 'full' &&
        CEILING_ZONES.map((zone, idx) => {
          const cx = toWorldX((zone.x1 + zone.x2) / 2)
          const cz = toWorldZ((zone.z1 + zone.z2) / 2)
          return (
            <mesh
              key={zone.id}
              name={`Ceiling_${zone.id}`}
              geometry={ceilingGeometries[idx]}
              position={[cx, APARTMENT_DIMENSIONS.height, cz]}
              rotation={[Math.PI / 2, 0, 0]}
              material={materials.ceiling}
              onClick={handleSurfaceClick('ceiling')}
              {...pointerHandlers}
            />
          )
        })}

      {/* 外墙与全屋室内隔墙 */}
      {APARTMENT_WALLS.map((wallSpec) => (
        <WallSegmentMesh
          key={wallSpec.id}
          spec={wallSpec}
          wallHeight={wallHeight}
          wallMaterial={materials.wall}
          onClickWall={handleSurfaceClick('wall')}
          pointerHandlers={pointerHandlers}
        />
      ))}

      {/* 墙面选中轮廓提示 */}
      {selectedSurface === 'wall' && (
        <Line
          points={[
            [toWorldX(0.06), wallHeight + 0.02, toWorldZ(0.06)],
            [toWorldX(2.9), wallHeight + 0.02, toWorldZ(0.06)],
            [toWorldX(2.9), wallHeight + 0.02, toWorldZ(2.43)],
            [toWorldX(10.07), wallHeight + 0.02, toWorldZ(2.43)],
            [toWorldX(10.07), wallHeight + 0.02, toWorldZ(11.61)],
            [toWorldX(0.06), wallHeight + 0.02, toWorldZ(11.61)],
            [toWorldX(0.06), wallHeight + 0.02, toWorldZ(0.06)],
          ]}
          color={HIGHLIGHT_COLOR}
          lineWidth={2.4}
        />
      )}

      {/* 厨卫基础固装 */}
      <ApartmentFixtures />

      {/* 空间名称与面积标注（纯 WebGL Sprite，无 DOM 竞态报错） */}
      {showRoomLabels &&
        ROOM_LABELS.map((room) => (
          <LabelSprite
            key={room.id}
            text={room.name}
            subtext={room.area}
            position={[toWorldX(room.bpX), 0.25, toWorldZ(room.bpZ)]}
            tone="light"
            scale={1.35}
          />
        ))}
    </group>
  )
}

export function Room() {
  const selected = useDecorStore((s) => s.selected)
  const selectSurface = useDecorStore((s) => s.selectSurface)
  const selectDecor = useDecorStore((s) => s.selectDecor)
  const wallMode = useDecorStore((s) => s.wallMode)
  const viewMode = useDecorStore((s) => s.viewMode)
  const vrClickMode = useDecorStore((s) => s.vrClickMode)
  const teleportVrToWorld = useDecorStore((s) => s.teleportVrToWorld)
  const lightingPreset = useDecorStore((s) => s.lightingPreset)
  const customLighting = useDecorStore((s) => s.customLighting)
  const decorFinish = useDecorStore((s) => s.decorFinish)
  const decorFinishOverrides = useDecorStore((s) => s.decorFinishOverrides)
  const roomFloorOverrides = useDecorStore((s) => s.roomFloorOverrides)
  const hiddenDecor = useDecorStore((s) => s.hiddenDecor)
  const roomOverrides = useDecorStore((s) => s.roomOverrides)
  const tvWallUploadId = useDecorStore((s) => s.decorUpload.tvWall)
  const artLivingUploadId = useDecorStore((s) => s.decorUpload.artworkLiving)
  const artFoyerUploadId = useDecorStore((s) => s.decorUpload.artworkFoyer)
  const tvWallUpload = useDecorStore((s) => (tvWallUploadId ? s.uploads[tvWallUploadId] : undefined))
  const artLivingUpload = useDecorStore((s) =>
    artLivingUploadId ? s.uploads[artLivingUploadId] : undefined
  )
  const artFoyerUpload = useDecorStore((s) =>
    artFoyerUploadId ? s.uploads[artFoyerUploadId] : undefined
  )
  const showRoomLabels = useDecorStore((s) => s.showRoomLabels)
  const roomCustomGlb = useDecorStore((s) => s.roomCustomGlb)
  const setRoomGlbReport = useDecorStore((s) => s.setRoomGlbReport)

  const selectedSurface = selected?.kind === 'surface' ? selected.id : null
  const selectedDecorId = selected?.kind === 'decor' ? selected.id : null
  const selectedRoomId =
    selected?.kind === 'surface'
      ? selected.roomId
      : selected?.kind === 'room'
        ? selected.roomId
        : undefined
  const selectedRoom = selectedRoomId ? getRoomById(selectedRoomId) : undefined
  const effectiveWallMode: WallDisplayMode = viewMode === 'vr' ? 'full' : wallMode

  const tvWallUploadTex = useUploadedTexture(tvWallUpload?.objectUrl)
  const artLivingUploadTex = useUploadedTexture(artLivingUpload?.objectUrl)
  const artFoyerUploadTex = useUploadedTexture(artFoyerUpload?.objectUrl)

  const wallMaterial = useSurfaceMaterial('wall', selectedSurface === 'wall')
  const floorMaterial = useSurfaceMaterial('floor', selectedSurface === 'floor')
  const bedroomFloorMaterial = useSurfaceMaterial(
    'bedroomFloor',
    selectedSurface === 'bedroomFloor'
  )
  const wetFloorMaterial = useSurfaceMaterial('wetFloor', selectedSurface === 'wetFloor')
  const ceilingMaterial = useSurfaceMaterial('ceiling', selectedSurface === 'ceiling')

  const { aoTex: roomAoTex, lightmapTex: roomLightmapTex } = useRoomCyclesMaps()
  const vrMarkerRef = useRef<THREE.Group>(null)
  const [vrMarkerVisible, setVrMarkerVisible] = useState(false)

  const defaultRoomGlbUrl =
    effectiveWallMode === 'cutaway' ? '/models/room-cutaway.glb' : '/models/room.glb'
  const roomGltf = useOptionalGltf(roomCustomGlb?.url ?? defaultRoomGlbUrl)

  const glbInspection = useMemo(() => {
    if (!roomGltf) return null
    const cloned = cloneSceneWithUniqueMaterials(roomGltf.scene)
    enhanceModelMaterialsWithMicroPbr(cloned)
    const meshNames: string[] = []
    const matched = new Set<SurfaceId>()

    cloned.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        meshNames.push(node.name || '(未命名网格)')
        const surfaceHit = matchSurfaceAndRoom(node.name)
        const decorId = matchDecorId(node.name)
        if (surfaceHit) {
          node.userData.surfaceId = surfaceHit.surface
          if (surfaceHit.roomId) node.userData.roomId = surfaceHit.roomId
          matched.add(surfaceHit.surface)
        } else {
          if (decorId) {
            node.userData.decorId = decorId
          }
          const lower = node.name.trim().toLowerCase()
          if (lower === 'tvfeaturepanel') {
            ensureNormalizedPanelUv(node.geometry)
          } else if (
            lower === 'artlivingcanvas' ||
            lower === 'artfoyercanvas' ||
            lower === 'bathmirrors'
          ) {
            ensurePerIslandArtUv(node.geometry)
          } else if (
            lower.includes('slats') ||
            lower.includes('drapes') ||
            lower.startsWith('rug') ||
            lower.startsWith('wardrobe') ||
            lower.includes('cabinet') ||
            lower.includes('vanit') ||
            lower.includes('sideboard') ||
            lower.includes('balconytable') ||
            lower.startsWith('door')
          ) {
            ensureWorldBoxUv(node.geometry, lower.startsWith('rug') ? 1.4 : 1.8)
          }
          if (/glass|mirror|cove|curtain|rug|led|downlight|art|leaf|soil/i.test(node.name)) {
            node.castShadow = false
            node.receiveShadow = !/led|downlight|glass/i.test(node.name)
          }
        }
        if (/curtain/i.test(node.name)) {
          const mats = Array.isArray(node.material) ? node.material : [node.material]
          for (const m of mats) {
            if (m) m.side = THREE.FrontSide
          }
        }
        if (/plantleaves/i.test(node.name)) {
          const mats = Array.isArray(node.material) ? node.material : [node.material]
          for (const m of mats) {
            if (m) m.side = THREE.DoubleSide
          }
        }
        if (/coveled|accentled|laundryled|bathled|entryled|led_warm/i.test(node.name)) {
          const mats = Array.isArray(node.material) ? node.material : [node.material]
          for (const m of mats) {
            if (m instanceof THREE.MeshStandardMaterial) {
              m.toneMapped = false
            }
          }
        }
        // 精细质感标定：断桥铝系统窗框、阳台洗烘机、厨房钛银冰箱/黑玻厨电/防溅石材、双卫瓷具/背光镜/玻璃隔断
        {
          const nLow = node.name.trim().toLowerCase()
          const mats = Array.isArray(node.material) ? node.material : [node.material]
          for (const m of mats) {
            if (!(m instanceof THREE.MeshStandardMaterial)) continue
            if (
              nLow === 'windowframes' ||
              nLow === 'kitchenhandles' ||
              nLow === 'bathhandles' ||
              nLow === 'entrycabinethandles'
            ) {
              m.color.set('#302d2a')
              m.roughness = 0.34
              m.metalness = 0.72
              m.envMapIntensity = 0.85
              if (nLow === 'windowframes') {
                m.shadowSide = THREE.DoubleSide
              }
            } else if (nLow === 'windowglass') {
              m.color.set('#f4f9fd')
              m.transparent = true
              m.opacity = 0.08
              m.roughness = 0.06
              m.metalness = 0.08
              m.envMapIntensity = 0.36
              m.depthWrite = false
            } else if (nLow === 'kitchenslidingglass' || nLow === 'showerglass') {
              m.color.set('#eef6fb')
              m.transparent = true
              m.opacity = 0.18
              m.roughness = 0.05
              m.metalness = 0.10
              m.envMapIntensity = 0.65
              m.depthWrite = false
            } else if (nLow === 'kitchenfridge') {
              m.color.set('#d2d5da')
              m.roughness = 0.36
              m.metalness = 0.52
              m.envMapIntensity = 0.62
            } else if (nLow === 'kitchenappliances') {
              m.color.set('#1a1c20')
              m.roughness = 0.18
              m.metalness = 0.16
              m.envMapIntensity = 0.78
            } else if (
              nLow === 'kitchenchrome' ||
              nLow === 'bathchrome' ||
              nLow === 'laundrywasherrings' ||
              nLow === 'laundrysinkchrome'
            ) {
              m.color.set('#dadde1')
              m.roughness = 0.19
              m.metalness = 0.90
              m.envMapIntensity = 1.05
            } else if (nLow === 'bathceramics') {
              m.color.set('#f8f7f4')
              m.roughness = 0.14
              m.metalness = 0.02
              m.envMapIntensity = 0.70
            } else if (nLow === 'bathmirrors') {
              m.map = getBathMirrorTexture()
              m.color.set('#ffffff')
              m.roughness = 0.14
              m.metalness = 0.28
              m.envMapIntensity = 0.32
            } else if (nLow === 'kitchencountertops' || nLow === 'bathcountertops') {
              const pbr = getDecorPbrSet('textures/pbr/marble_01', [1.4, 1.4])
              m.map = pbr.map
              m.normalMap = pbr.normalMap
              m.normalScale.set(0.22, 0.22)
              m.color.set('#f4efe7')
              m.roughness = 0.42
              m.metalness = 0.02
              m.envMapIntensity = 0.52
            } else if (nLow === 'laundrywasherbody') {
              m.color.set('#f2f0ec')
              m.roughness = 0.28
              m.metalness = 0.08
              m.envMapIntensity = 0.65
            } else if (nLow === 'laundrywasherpanels') {
              m.color.set('#1c1e22')
              m.roughness = 0.14
              m.metalness = 0.14
              m.envMapIntensity = 0.95
            } else if (nLow === 'laundrywasherglass') {
              m.color.set('#14171b')
              m.roughness = 0.08
              m.metalness = 0.18
              m.envMapIntensity = 1.25
            } else if (nLow === 'doormetalinlay') {
              // 房门拉丝香槟青铜竖向金属嵌条（近景微闪丝滑金属高光）
              m.color.set('#8f7958')
              m.roughness = 0.26
              m.metalness = 0.88
              m.envMapIntensity = 1.18
            } else if (nLow === 'doorhardware') {
              // 双面分体静音黄铜执手、合页与地面门吸
              m.color.set('#c9aa6c')
              m.roughness = 0.22
              m.metalness = 0.90
              m.envMapIntensity = 1.25
            } else if (nLow === 'entrysmartlock') {
              // 入户装甲门黑晶触控智能指纹锁面板
              m.color.set('#16171a')
              m.roughness = 0.14
              m.metalness = 0.22
              m.envMapIntensity = 1.05
            } else if (nLow === 'acvents') {
              // 中央空调加长极简哑黑出风口与导风百叶
              m.color.set('#191a1c')
              m.roughness = 0.44
              m.metalness = 0.32
              m.envMapIntensity = 0.45
            } else if (nLow === 'doorthresholds') {
              // 厨卫过门石（哑光浅米洞石）
              const pbr = getDecorPbrSet('textures/pbr/marble_01', [1.2, 1.2])
              m.map = pbr.map
              m.normalMap = pbr.normalMap
              m.normalScale.set(0.24, 0.24)
              m.color.set('#ded7cc')
              m.roughness = 0.46
              m.metalness = 0.02
              m.envMapIntensity = 0.55
            } else if (nLow === 'wallswitches' || nLow === 'wallswitchrockers') {
              // 86 型极简无框墙壁开关面板与翘板按键
              m.color.set(nLow === 'wallswitches' ? '#ece8e1' : '#f6f3ed')
              m.roughness = 0.52
              m.metalness = 0.04
              m.envMapIntensity = 0.35
            }
          }
        }
      }
    })

    const hasWall = matched.has('wall')
    const hasFloor =
      matched.has('floor') || matched.has('bedroomFloor') || matched.has('wetFloor')
    const valid = hasWall && hasFloor

    if (!valid) {
      console.warn(
        '[home-decor-3d] room.glb 缺少约定的 Wall / Floor 网格，已回退至代码户型。实际网格名：',
        meshNames
      )
    }

    return {
      scene: valid ? cloned : null,
      report: {
        meshes: meshNames,
        matchedSurfaces: Array.from(matched),
        valid,
      },
    }
  }, [roomGltf])

  useEffect(() => {
    setRoomGlbReport(glbInspection?.report ?? null)
  }, [glbInspection, setRoomGlbReport])

  const glbRoom = glbInspection?.scene ?? null

  // 退出 VR 或切编辑模式时隐藏地面落脚点圆环
  useEffect(() => {
    if (viewMode !== 'vr' || vrClickMode !== 'walk') {
      setVrMarkerVisible(false)
    }
  }, [viewMode, vrClickMode])

  // 将 Blender Cycles 烘焙的 2K AO + 1.5K 真实日光多反弹 GI 光照图绑定至全屋墙/顶及 10 间房独立地板
  useEffect(() => {
    if (!glbRoom) return
    const materialMap: Record<SurfaceId, THREE.MeshStandardMaterial> = {
      wall: wallMaterial,
      floor: floorMaterial,
      bedroomFloor: bedroomFloorMaterial,
      wetFloor: wetFloorMaterial,
      ceiling: ceilingMaterial,
    }
    const useBakedMaps = !roomCustomGlb
    const lmIntensity = computeLightmapStrength(lightingPreset, customLighting.sunBrightness)

    glbRoom.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        const surface = node.userData.surfaceId as SurfaceId | undefined
        const roomId = node.userData.roomId as string | undefined
        if (surface) {
          const overrideMatId = roomId ? roomFloorOverrides[roomId] : undefined
          const overrideMat = overrideMatId ? getOrCreateOverrideFloorMaterial(overrideMatId) : null
          const mat = overrideMat ?? materialMap[surface]
          const hasUv1 = Boolean(node.geometry?.getAttribute('uv1'))
          const allowSurfaceBaked =
            useBakedMaps &&
            hasUv1 &&
            (effectiveWallMode === 'full' || FLOOR_SURFACES.has(surface))

          const nextAo = allowSurfaceBaked && roomAoTex ? roomAoTex : null
          const nextLm = allowSurfaceBaked && roomLightmapTex ? roomLightmapTex : null
          const nextAoInt = FLOOR_SURFACES.has(surface) ? 1.05 : surface === 'ceiling' ? 1.12 : 1.18
          const nextLmInt = nextLm ? (surface === 'ceiling' ? lmIntensity * 0.78 : lmIntensity) : 0
          const nextEnvInt = FLOOR_SURFACES.has(surface) ? 0.98 : surface === 'ceiling' ? 0.20 : 0.30

          if (
            mat.aoMap !== nextAo ||
            mat.lightMap !== nextLm ||
            Math.abs(mat.lightMapIntensity - nextLmInt) > 0.01 ||
            Math.abs(mat.aoMapIntensity - nextAoInt) > 0.01 ||
            Math.abs(mat.envMapIntensity - nextEnvInt) > 0.01
          ) {
            mat.aoMap = nextAo
            mat.aoMapIntensity = nextAoInt
            mat.lightMap = nextLm
            mat.lightMapIntensity = nextLmInt
            mat.envMapIntensity = nextEnvInt
            mat.needsUpdate = true
          }
          if (overrideMat) {
            const isRoomSel = selectedRoomId === roomId
            overrideMat.emissive.set(isRoomSel ? '#b55635' : '#000000')
            overrideMat.emissiveIntensity = isRoomSel ? 0.055 : 0
          }
          node.material = mat
          node.receiveShadow = true
          // 墙体与天花开启双面物理遮光投影（仅从真实窗洞透入阳光，彻底根除穿墙直晒死白墙面！）
          node.castShadow = surface === 'wall' || surface === 'ceiling'
        }
      }
    })
  }, [
    bedroomFloorMaterial,
    ceilingMaterial,
    customLighting.sunBrightness,
    effectiveWallMode,
    floorMaterial,
    glbRoom,
    lightingPreset,
    roomAoTex,
    roomCustomGlb,
    roomFloorOverrides,
    roomLightmapTex,
    selectedRoomId,
    wallMaterial,
    wetFloorMaterial,
  ])

  // 实时同步隐藏灯槽 LED、电视墙灯带、主卧床头灯带与厨房操作台灯带
  useEffect(() => {
    if (!glbRoom) return
    const hex = kelvinToHex(customLighting.kelvin)

    glbRoom.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return
      const lower = node.name.trim().toLowerCase()
      if (
        lower === 'curtainlivingsheer' ||
        lower === 'curtainmastersheer'
      ) {
        const sunGlow =
          lightingPreset === 'night'
            ? 0.04
            : Math.max(0.06, 0.46 * customLighting.sunBrightness)
        const sheenHex = lightingPreset === 'warm' ? '#ffe7c4' : '#fffaf0'
        const mats = Array.isArray(node.material) ? node.material : [node.material]
        for (const m of mats) {
          if (!(m instanceof THREE.MeshStandardMaterial)) continue
          m.color.set('#faf7f1')
          m.transparent = true
          m.opacity = 0.42
          m.roughness = 0.92
          m.emissive.set(sheenHex)
          m.emissiveIntensity = sunGlow
          m.depthWrite = false
          m.needsUpdate = true
        }
        return
      }
      if (
        lower !== 'coveled' &&
        lower !== 'coveleds' &&
        lower !== 'tvaccentleds' &&
        lower !== 'masterheadboardled' &&
        lower !== 'kitchenaccentleds' &&
        lower !== 'laundryled' &&
        lower !== 'bathleds' &&
        lower !== 'entryleds'
      ) {
        return
      }
      const isTvLed = lower === 'tvaccentleds'
      const isMasterLed = lower === 'masterheadboardled'
      const isKitLed = lower === 'kitchenaccentleds'
      const isLaundryLed = lower === 'laundryled'
      const isBathLed = lower === 'bathleds'
      const isEntryLed = lower === 'entryleds'
      const hidden =
        (isTvLed && Boolean(hiddenDecor.tvWall)) ||
        (isMasterLed && Boolean(hiddenDecor.masterHeadboard)) ||
        (isKitLed && Boolean(hiddenDecor.kitchenCabinets)) ||
        (isLaundryLed && Boolean(hiddenDecor.laundryCabinet)) ||
        (isBathLed && Boolean(hiddenDecor.bathFixtures)) ||
        (isEntryLed && Boolean(hiddenDecor.entryCabinet))
      node.visible = !hidden

      const on =
        !hidden &&
        customLighting.coveLedOn &&
        (!isTvLed || decorFinish.tvWallLedOn)
      const intensity = on ? Math.max(0.45, 2.2 * customLighting.interiorBrightness) : 0
      const mats = Array.isArray(node.material) ? node.material : [node.material]
      for (const m of mats) {
        if (!(m instanceof THREE.MeshStandardMaterial)) continue
        m.emissive.set(hex)
        m.emissiveIntensity = intensity
        m.color.set(on ? '#fff6e8' : '#c8c4bc')
        m.toneMapped = !on
        m.needsUpdate = true
      }
    })
  }, [
    customLighting.coveLedOn,
    customLighting.interiorBrightness,
    customLighting.kelvin,
    customLighting.sunBrightness,
    decorFinish.tvWallLedOn,
    glbRoom,
    hiddenDecor.bathFixtures,
    hiddenDecor.entryCabinet,
    hiddenDecor.kitchenCabinets,
    hiddenDecor.laundryCabinet,
    hiddenDecor.masterHeadboard,
    hiddenDecor.tvWall,
    lightingPreset,
  ])

  // 实时应用 18 组独立内置软硬装构件的专属材质（支持单件独立换材、隐藏与选中高亮）
  useEffect(() => {
    if (!glbRoom) return
    const tvPanelOpt = findOptionOrFirst(TV_WALL_PANEL_OPTIONS, decorFinish.tvWallPanel)
    const tvSlatOpt = findOptionOrFirst(TV_WALL_SLAT_OPTIONS, decorFinish.tvWallSlats)

    glbRoom.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return
      const lower = node.name.trim().toLowerCase()
      const decorId = node.userData.decorId as BuiltInDecorId | undefined

      if (decorId) {
        if (hiddenDecor[decorId]) {
          node.visible = false
          return
        }
        node.visible = true
      }

      const mat = Array.isArray(node.material) ? node.material[0] : node.material
      if (!(mat instanceof THREE.MeshStandardMaterial)) return

      const isSel = Boolean(decorId && selectedDecorId === decorId)
      const overrideOptId = decorId ? decorFinishOverrides[decorId] : undefined

      if (lower === 'tvfeaturepanel') {
        if (tvWallUploadTex) {
          mat.map = tvWallUploadTex
          mat.normalMap = null
          mat.roughnessMap = null
          mat.color.set('#ffffff')
          mat.roughness = 0.52
          mat.metalness = 0.02
          mat.emissive.set(isSel ? '#b55635' : '#000000')
          mat.emissiveIntensity = isSel ? 0.045 : 0
          mat.needsUpdate = true
        } else {
          applyDecorFinishOption(node, mat, tvPanelOpt, isSel)
        }
      } else if (lower === 'tvfeatureslats') {
        node.visible = !tvSlatOpt.hidden
        if (!tvSlatOpt.hidden) {
          applyDecorFinishOption(node, mat, tvSlatOpt, isSel)
        }
      } else if (lower === 'masterheadboardslats') {
        const opt = findOptionOrFirst(TV_WALL_SLAT_OPTIONS, overrideOptId ?? decorFinish.tvWallSlats)
        node.visible = !opt.hidden
        if (!opt.hidden) {
          applyDecorFinishOption(node, mat, opt, isSel)
        }
      } else if (lower === 'curtainlivingdrapes' || lower === 'curtainmasterdrapes') {
        const opt = findOptionOrFirst(CURTAIN_OPTIONS, overrideOptId ?? decorFinish.curtainStyle)
        node.visible = !opt.hidden
        if (!opt.hidden) {
          applyDecorFinishOption(node, mat, opt, isSel)
        }
      } else if (lower === 'rugliving' || lower === 'rugmaster') {
        const opt = findOptionOrFirst(RUG_OPTIONS, overrideOptId ?? decorFinish.rugStyle)
        node.visible = !opt.hidden
        if (!opt.hidden) {
          applyDecorFinishOption(node, mat, opt, isSel)
        }
      } else if (
        lower === 'wardrobemaster' ||
        lower === 'wardrobebed1' ||
        lower === 'wardrobebed2' ||
        lower === 'laundrycabinet' ||
        lower === 'entryshoecabinet' ||
        lower === 'kitchencabinets' ||
        lower === 'bathvanities'
      ) {
        const opt = findOptionOrFirst(WARDROBE_OPTIONS, overrideOptId ?? decorFinish.wardrobeStyle)
        applyDecorFinishOption(node, mat, opt, isSel)
      } else if (lower === 'livingsideboard' || lower === 'balconytablestools') {
        const opt = findOptionOrFirst(SIDEBOARD_OPTIONS, overrideOptId ?? decorFinish.sideboardStyle)
        applyDecorFinishOption(node, mat, opt, isSel)
      } else if (lower === 'doorleaves' || lower === 'doorframes') {
        const opt = findOptionOrFirst(DOOR_OPTIONS, overrideOptId ?? decorFinish.doorStyle)
        applyDecorFinishOption(node, mat, opt, isSel)
      } else if (lower === 'artlivingcanvas' || lower === 'artfoyercanvas') {
        const isLivingArt = lower === 'artlivingcanvas'
        const uploadTex = isLivingArt ? artLivingUploadTex : artFoyerUploadTex
        const artTex = uploadTex ?? getBuiltInArtworkTexture(overrideOptId ?? decorFinish.artworkStyle)
        mat.map = artTex
        mat.normalMap = null
        mat.roughnessMap = null
        mat.color.set('#ffffff')
        mat.roughness = 0.88
        mat.metalness = 0.0
        mat.envMapIntensity = 0.35
        mat.emissive.set(isSel ? '#b55635' : '#000000')
        mat.emissiveIntensity = isSel ? 0.045 : 0
        mat.needsUpdate = true
      }
    })
  }, [
    artFoyerUploadTex,
    artLivingUploadTex,
    decorFinish,
    decorFinishOverrides,
    glbRoom,
    hiddenDecor,
    selectedDecorId,
    tvWallUploadTex,
  ])

  const wallHeight =
    effectiveWallMode === 'cutaway'
      ? APARTMENT_DIMENSIONS.cutawayHeight
      : APARTMENT_DIMENSIONS.height

  const isVrWalkClick = viewMode === 'vr' && vrClickMode === 'walk'

  if (glbRoom) {
    return (
      <group name="BlenderRoomContainer">
        <primitive
          object={glbRoom}
          onClick={(e: ThreeEvent<MouseEvent>) => {
            if (e.delta > 5) return
            const decorId = e.object.userData.decorId as BuiltInDecorId | undefined
            if (decorId) {
              e.stopPropagation()
              const room = getRoomAtWorldPos(e.point.x, e.point.z)
              selectDecor(decorId, room?.id)
              return
            }
            const surface = e.object.userData.surfaceId as SurfaceId | undefined
            if (!surface) return
            e.stopPropagation()
            if (isVrWalkClick && FLOOR_SURFACES.has(surface)) {
              teleportVrToWorld(e.point.x, e.point.z)
              return
            }
            const room = getRoomAtWorldPos(e.point.x, e.point.z)
            selectSurface(surface, room?.id)
          }}
          onPointerMove={(e: ThreeEvent<PointerEvent>) => {
            if (!isVrWalkClick) return
            const surface = e.object.userData.surfaceId as SurfaceId | undefined
            if (surface && FLOOR_SURFACES.has(surface)) {
              e.stopPropagation()
              if (vrMarkerRef.current) {
                vrMarkerRef.current.position.set(e.point.x, 0.016, e.point.z)
              }
              if (!vrMarkerVisible) setVrMarkerVisible(true)
            } else if (vrMarkerVisible) {
              setVrMarkerVisible(false)
            }
          }}
          onPointerOver={(e: ThreeEvent<PointerEvent>) => {
            if (e.object.userData.surfaceId || e.object.userData.decorId) {
              e.stopPropagation()
              pushPointerCursor()
            }
          }}
          onPointerOut={(e: ThreeEvent<PointerEvent>) => {
            if (e.object.userData.surfaceId || e.object.userData.decorId) {
              e.stopPropagation()
              popPointerCursor()
            }
            if (vrMarkerVisible) setVrMarkerVisible(false)
          }}
        />

        {/* VR 地面落脚点指示环（点击地板即可平滑走过去） */}
        <group ref={vrMarkerRef} visible={isVrWalkClick && vrMarkerVisible}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.17, 0.23, 36]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.9} depthWrite={false} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
            <ringGeometry args={[0.14, 0.175, 36]} />
            <meshBasicMaterial color="#b55635" transparent opacity={0.95} depthWrite={false} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.003, 0]}>
            <circleGeometry args={[0.045, 24]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.92} depthWrite={false} />
          </mesh>
        </group>

        {/* 选中房间或地面分区高亮轮廓（优先精确框选所点房间） */}
        {selectedRoom
          ? selectedRoom.zones.map(([rx1, rz1, rx2, rz2], idx) => {
              const x1 = toWorldX(rx1) + 0.04
              const x2 = toWorldX(rx2) - 0.04
              const z1 = toWorldZ(rz1) + 0.04
              const z2 = toWorldZ(rz2) - 0.04
              return (
                <Line
                  key={`sel-room-${selectedRoom.id}-${idx}`}
                  points={[
                    [x1, 0.018, z1],
                    [x2, 0.018, z1],
                    [x2, 0.018, z2],
                    [x1, 0.018, z2],
                    [x1, 0.018, z1],
                  ]}
                  color={HIGHLIGHT_COLOR}
                  lineWidth={2.6}
                />
              )
            })
          : FLOOR_ZONES.map((zone) => {
              if (selectedSurface !== zone.surface) return null
              const x1 = toWorldX(zone.x1) + 0.03
              const x2 = toWorldX(zone.x2) - 0.03
              const z1 = toWorldZ(zone.z1) + 0.03
              const z2 = toWorldZ(zone.z2) - 0.03
              return (
                <Line
                  key={`sel-${zone.id}`}
                  points={[
                    [x1, 0.015, z1],
                    [x2, 0.015, z1],
                    [x2, 0.015, z2],
                    [x1, 0.015, z2],
                    [x1, 0.015, z1],
                  ]}
                  color={HIGHLIGHT_COLOR}
                  lineWidth={2}
                />
              )
            })}

        {/* 选中墙面高亮轮廓 */}
        {selectedSurface === 'wall' && (
          <Line
            points={[
              [toWorldX(0.06), wallHeight + 0.02, toWorldZ(0.06)],
              [toWorldX(2.9), wallHeight + 0.02, toWorldZ(0.06)],
              [toWorldX(2.9), wallHeight + 0.02, toWorldZ(2.43)],
              [toWorldX(10.07), wallHeight + 0.02, toWorldZ(2.43)],
              [toWorldX(10.07), wallHeight + 0.02, toWorldZ(11.61)],
              [toWorldX(0.06), wallHeight + 0.02, toWorldZ(11.61)],
              [toWorldX(0.06), wallHeight + 0.02, toWorldZ(0.06)],
            ]}
            color={HIGHLIGHT_COLOR}
            lineWidth={2.4}
          />
        )}

        {/* 空间名称与面积浮标 */}
        {showRoomLabels &&
          ROOM_LABELS.map((room) => {
            const roomIdKey = room.id.replace(/^lbl-/, '')
            const customLabel =
              roomOverrides[roomIdKey]?.customName ||
              roomOverrides[roomIdKey === 'gbath' ? 'guestBath' : roomIdKey === 'mbath' ? 'masterBath' : roomIdKey]?.customName
            return (
              <LabelSprite
                key={room.id}
                text={customLabel || room.name}
                subtext={room.area}
                position={[toWorldX(room.bpX), 0.25, toWorldZ(room.bpZ)]}
                tone="light"
                scale={1.35}
              />
            )
          })}
      </group>
    )
  }

  return (
    <ProceduralApartment
      materials={{
        wall: wallMaterial,
        floor: floorMaterial,
        bedroomFloor: bedroomFloorMaterial,
        wetFloor: wetFloorMaterial,
        ceiling: ceilingMaterial,
      }}
      selectedSurface={selectedSurface}
      wallMode={effectiveWallMode}
      showRoomLabels={showRoomLabels}
      onSelectSurface={selectSurface}
    />
  )
}
