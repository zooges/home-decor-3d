import { Line } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import {
  CURTAIN_OPTIONS,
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
import { useDecorStore } from '../store/useDecorStore'
import type { BuiltInDecorId, SurfaceId, WallDisplayMode } from '../types/decor'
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
import { enhanceModelMaterialsWithMicroPbr } from './furniturePbrMaps'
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
const aoLoader = new THREE.TextureLoader()

function useRoomCyclesAoTexture(): THREE.Texture | null {
  const [tex, setTex] = useState<THREE.Texture | null>(cachedRoomAoTex)

  useEffect(() => {
    if (cachedRoomAoTex) {
      setTex(cachedRoomAoTex)
      return
    }
    let cancelled = false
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
        setTex(loaded)
      },
      undefined,
      () => {
        // 若无预烘焙贴图则静默跳过，仍由实时 N8AO 渲染
      }
    )
    return () => {
      cancelled = true
    }
  }, [])

  return tex
}

function matchDecorId(name: string): BuiltInDecorId | null {
  const lower = name.trim().toLowerCase()
  if (lower === 'tvfeaturepanel' || lower === 'featurewallslats' || lower === 'accentleds') {
    return 'tvWall'
  }
  if (lower === 'curtaindrapes' || lower === 'curtainsheer') return 'curtain'
  if (lower === 'rugliving' || lower === 'rugmaster') return 'rug'
  if (
    lower === 'builtinwardrobes' ||
    lower === 'wardrobehandles' ||
    lower === 'kitchenbathcabinets' ||
    lower === 'washerrings' ||
    lower === 'washerglass'
  ) {
    return 'wardrobe'
  }
  if (
    lower === 'livingsideboard' ||
    lower === 'livingsideboardtop' ||
    lower.startsWith('potted_plant_04') ||
    lower.startsWith('ceramic_vase') ||
    lower.includes('haworthia') ||
    lower.startsWith('cylinder') ||
    lower.startsWith('plane') ||
    lower.startsWith('mesh')
  ) {
    return 'sideboard'
  }
  if (lower === 'artcanvases' || lower === 'artframes') return 'artwork'
  return null
}

function applyDecorFinishOption(
  mat: THREE.MeshStandardMaterial,
  opt: DecorFinishOption,
  selectedHighlight: boolean
): void {
  if (opt.pbrDir) {
    const pbr = getDecorPbrSet(opt.pbrDir, opt.repeat ?? [2, 2])
    mat.map = opt.normalOnly ? null : pbr.map
    mat.normalMap = pbr.normalMap
    mat.normalScale.set(opt.normalOnly ? 0.55 : 0.45, opt.normalOnly ? 0.55 : 0.45)
    mat.roughnessMap = pbr.roughnessMap
    mat.roughness = opt.normalOnly ? opt.roughness : 1.0
  } else {
    mat.map = null
    mat.normalMap = null
    mat.roughnessMap = null
    mat.roughness = opt.roughness
  }
  mat.color.set(opt.color)
  mat.metalness = opt.metalness
  if (selectedHighlight) {
    mat.emissive.set('#b55635')
    mat.emissiveIntensity = 0.045
  } else {
    mat.emissive.set('#000000')
    mat.emissiveIntensity = 0
  }
  mat.needsUpdate = true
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

function matchSurfaceName(name: string): SurfaceId | null {
  const lower = name.trim().toLowerCase()
  if (lower === 'wall' || lower.startsWith('wall_') || lower.startsWith('wall-')) return 'wall'
  if (
    lower === 'bedroomfloor' ||
    lower.startsWith('bedroomfloor_') ||
    lower.startsWith('bedroom_floor')
  ) {
    return 'bedroomFloor'
  }
  if (lower === 'wetfloor' || lower.startsWith('wetfloor_') || lower.startsWith('wet_floor')) {
    return 'wetFloor'
  }
  if (lower === 'floor' || lower.startsWith('floor_') || lower.startsWith('floor-')) return 'floor'
  if (lower === 'ceiling' || lower.startsWith('ceiling_') || lower.startsWith('ceiling-')) {
    return 'ceiling'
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
  const customLighting = useDecorStore((s) => s.customLighting)
  const decorFinish = useDecorStore((s) => s.decorFinish)
  const hiddenDecor = useDecorStore((s) => s.hiddenDecor)
  const roomOverrides = useDecorStore((s) => s.roomOverrides)
  const tvWallUploadId = useDecorStore((s) => s.decorUpload.tvWall)
  const artworkUploadId = useDecorStore((s) => s.decorUpload.artwork)
  const tvWallUpload = useDecorStore((s) => (tvWallUploadId ? s.uploads[tvWallUploadId] : undefined))
  const artworkUpload = useDecorStore((s) =>
    artworkUploadId ? s.uploads[artworkUploadId] : undefined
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
  const artworkUploadTex = useUploadedTexture(artworkUpload?.objectUrl)

  const wallMaterial = useSurfaceMaterial('wall', selectedSurface === 'wall')
  const floorMaterial = useSurfaceMaterial('floor', selectedSurface === 'floor')
  const bedroomFloorMaterial = useSurfaceMaterial(
    'bedroomFloor',
    selectedSurface === 'bedroomFloor'
  )
  const wetFloorMaterial = useSurfaceMaterial('wetFloor', selectedSurface === 'wetFloor')
  const ceilingMaterial = useSurfaceMaterial('ceiling', selectedSurface === 'ceiling')

  const roomAoTex = useRoomCyclesAoTexture()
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
        const surface = matchSurfaceName(node.name)
        const decorId = matchDecorId(node.name)
        if (surface) {
          node.userData.surfaceId = surface
          matched.add(surface)
        } else {
          if (decorId) {
            node.userData.decorId = decorId
          }
          const lower = node.name.trim().toLowerCase()
          if (lower === 'tvfeaturepanel') {
            ensureNormalizedPanelUv(node.geometry)
          } else if (lower === 'artcanvases') {
            ensurePerIslandArtUv(node.geometry)
          } else if (
            lower === 'featurewallslats' ||
            lower === 'curtaindrapes' ||
            lower === 'rugliving' ||
            lower === 'rugmaster' ||
            lower === 'builtinwardrobes' ||
            lower === 'kitchenbathcabinets' ||
            lower === 'livingsideboard'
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
        if (/coveled|accentled|led_warm/i.test(node.name)) {
          const mats = Array.isArray(node.material) ? node.material : [node.material]
          for (const m of mats) {
            if (m instanceof THREE.MeshStandardMaterial) {
              m.toneMapped = false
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

  // 将 Blender Cycles 烘焙的 2K 光追 AO 贴图无缝叠加至所有 5 个可替换表面（换任何瓷砖/木地板/墙漆均自动保留光追立体阴影）
  useEffect(() => {
    if (!glbRoom) return
    const materialMap: Record<SurfaceId, THREE.MeshStandardMaterial> = {
      wall: wallMaterial,
      floor: floorMaterial,
      bedroomFloor: bedroomFloorMaterial,
      wetFloor: wetFloorMaterial,
      ceiling: ceilingMaterial,
    }
    const useBakedAo = Boolean(roomAoTex) && !roomCustomGlb

    glbRoom.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        const surface = node.userData.surfaceId as SurfaceId | undefined
        if (surface) {
          const mat = materialMap[surface]
          const hasUv1 = Boolean(node.geometry?.getAttribute('uv1'))
          const allowSurfaceAo =
            useBakedAo &&
            hasUv1 &&
            (effectiveWallMode === 'full' || FLOOR_SURFACES.has(surface))
          if (mat.aoMap !== (allowSurfaceAo ? roomAoTex : null)) {
            mat.aoMap = allowSurfaceAo ? roomAoTex : null
            mat.aoMapIntensity = FLOOR_SURFACES.has(surface) ? 0.84 : 0.98
            mat.needsUpdate = true
          }
          node.material = mat
          node.receiveShadow = true
          node.castShadow = false
        }
      }
    })
  }, [
    bedroomFloorMaterial,
    ceilingMaterial,
    effectiveWallMode,
    floorMaterial,
    glbRoom,
    roomAoTex,
    roomCustomGlb,
    wallMaterial,
    wetFloorMaterial,
  ])

  // 实时同步隐藏灯槽 LED 与背景墙洗墙灯带的开关、色温与亮度
  useEffect(() => {
    if (!glbRoom) return
    const hex = kelvinToHex(customLighting.kelvin)

    glbRoom.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return
      const lower = node.name.trim().toLowerCase()
      if (lower !== 'coveled' && lower !== 'accentleds') return
      const isAccent = lower === 'accentleds'
      const on = isAccent
        ? customLighting.coveLedOn && decorFinish.tvWallLedOn && !hiddenDecor.tvWall
        : customLighting.coveLedOn
      if (isAccent) {
        node.visible = !hiddenDecor.tvWall
      }
      const intensity = on ? Math.max(0.45, 2.45 * customLighting.interiorBrightness) : 0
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
    decorFinish.tvWallLedOn,
    glbRoom,
    hiddenDecor.tvWall,
  ])

  // 实时应用电视墙、格栅、窗帘、地毯、衣柜、水吧柜、装饰画等全屋软硬装材质、删除隐藏与选中高亮
  useEffect(() => {
    if (!glbRoom) return
    const tvPanelOpt = findOptionOrFirst(TV_WALL_PANEL_OPTIONS, decorFinish.tvWallPanel)
    const tvSlatOpt = findOptionOrFirst(TV_WALL_SLAT_OPTIONS, decorFinish.tvWallSlats)
    const curtainOpt = findOptionOrFirst(CURTAIN_OPTIONS, decorFinish.curtainStyle)
    const rugOpt = findOptionOrFirst(RUG_OPTIONS, decorFinish.rugStyle)
    const wardrobeOpt = findOptionOrFirst(WARDROBE_OPTIONS, decorFinish.wardrobeStyle)
    const sideboardOpt = findOptionOrFirst(SIDEBOARD_OPTIONS, decorFinish.sideboardStyle)
    const builtInArtTex = getBuiltInArtworkTexture(decorFinish.artworkStyle)

    glbRoom.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return
      const lower = node.name.trim().toLowerCase()
      const decorId = node.userData.decorId as BuiltInDecorId | undefined

      // 全元素支持独立删除隐藏
      if (decorId) {
        if (hiddenDecor[decorId]) {
          node.visible = false
          return
        }
        node.visible = true
      }

      const mat = Array.isArray(node.material) ? node.material[0] : node.material
      if (!(mat instanceof THREE.MeshStandardMaterial)) return

      if (lower === 'tvfeaturepanel') {
        if (tvWallUploadTex) {
          mat.map = tvWallUploadTex
          mat.normalMap = null
          mat.roughnessMap = null
          mat.color.set('#ffffff')
          mat.roughness = 0.42
          mat.metalness = 0.02
          mat.emissive.set(selectedDecorId === 'tvWall' ? '#b55635' : '#000000')
          mat.emissiveIntensity = selectedDecorId === 'tvWall' ? 0.045 : 0
          mat.needsUpdate = true
        } else {
          applyDecorFinishOption(mat, tvPanelOpt, selectedDecorId === 'tvWall')
        }
      } else if (lower === 'featurewallslats') {
        node.visible = !tvSlatOpt.hidden
        if (!tvSlatOpt.hidden) {
          applyDecorFinishOption(mat, tvSlatOpt, selectedDecorId === 'tvWall')
        }
      } else if (lower === 'curtaindrapes') {
        node.visible = !curtainOpt.hidden
        if (!curtainOpt.hidden) {
          applyDecorFinishOption(mat, curtainOpt, selectedDecorId === 'curtain')
        }
      } else if (lower === 'rugliving' || lower === 'rugmaster') {
        node.visible = !rugOpt.hidden
        if (!rugOpt.hidden) {
          applyDecorFinishOption(mat, rugOpt, selectedDecorId === 'rug')
        }
      } else if (lower === 'builtinwardrobes' || lower === 'kitchenbathcabinets') {
        applyDecorFinishOption(mat, wardrobeOpt, selectedDecorId === 'wardrobe')
      } else if (lower === 'livingsideboard') {
        applyDecorFinishOption(mat, sideboardOpt, selectedDecorId === 'sideboard')
      } else if (lower === 'artcanvases') {
        mat.map = artworkUploadTex ?? builtInArtTex
        mat.normalMap = null
        mat.roughnessMap = null
        mat.color.set('#ffffff')
        mat.roughness = 0.68
        mat.metalness = 0.0
        mat.emissive.set(selectedDecorId === 'artwork' ? '#b55635' : '#000000')
        mat.emissiveIntensity = selectedDecorId === 'artwork' ? 0.045 : 0
        mat.needsUpdate = true
      }
    })
  }, [artworkUploadTex, decorFinish, glbRoom, hiddenDecor, selectedDecorId, tvWallUploadTex])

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
