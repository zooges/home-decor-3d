import { TransformControls } from '@react-three/drei'
import { type ThreeEvent, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { APARTMENT_DIMENSIONS } from '../catalog/floorPlan'
import { FURNITURE_FINISH_OPTIONS, getFurnitureOrFallback } from '../catalog/furniture'
import { getDefaultFurnitureTransform, useDecorStore } from '../store/useDecorStore'
import type { Anchor, UploadedImage } from '../types/decor'
import { kelvinToHex } from '../utils/colorTemp'
import { popPointerCursor, pushPointerCursor } from './cursorManager'
import { enhanceModelMaterialsWithMicroPbr } from './furniturePbrMaps'
import { LabelSprite } from './LabelSprite'
import { ProceduralFurniture } from './ProceduralFurniture'
import {
  cloneSceneWithUniqueMaterials,
  inspectModelObject,
  useOptionalGltf,
} from './useOptionalGltf'

const REPLACEABLE_MATERIAL_PATTERN = /fabric|wood|body/i
const textureLoader = new THREE.TextureLoader()
const MAX_X = APARTMENT_DIMENSIONS.width / 2 - 0.2
const MAX_Z = APARTMENT_DIMENSIONS.depth / 2 - 0.2
const FLOOR_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)

interface OriginalMaterialSnapshot {
  map: THREE.Texture | null
  colorHex: number
  roughness: number
  metalness: number
}

type TextureCapableMaterial =
  | THREE.MeshStandardMaterial
  | THREE.MeshPhysicalMaterial
  | THREE.MeshLambertMaterial
  | THREE.MeshPhongMaterial
  | THREE.MeshBasicMaterial

function isTextureCapableMaterial(mat: THREE.Material): mat is TextureCapableMaterial {
  return (
    mat instanceof THREE.MeshStandardMaterial ||
    mat instanceof THREE.MeshPhysicalMaterial ||
    mat instanceof THREE.MeshLambertMaterial ||
    mat instanceof THREE.MeshPhongMaterial ||
    mat instanceof THREE.MeshBasicMaterial
  )
}

function collectMaterials(root: THREE.Object3D): TextureCapableMaterial[] {
  const result: TextureCapableMaterial[] = []
  const seen = new Set<THREE.Material>()

  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return
    const mats = Array.isArray(node.material) ? node.material : [node.material]
    for (const mat of mats) {
      if (!mat || seen.has(mat)) continue
      seen.add(mat)
      if (isTextureCapableMaterial(mat)) {
        result.push(mat)
      }
    }
  })

  return result
}

function restoreMaterials(root: THREE.Object3D): void {
  const mats = collectMaterials(root)
  for (const mat of mats) {
    const snap = mat.userData.__origSnapshot as OriginalMaterialSnapshot | undefined
    if (snap) {
      mat.map = snap.map
      mat.color.setHex(snap.colorHex)
      mat.needsUpdate = true
    }
  }
}

function ImageBillboard({
  upload,
  texture,
  anchorLabel,
}: {
  upload: UploadedImage
  texture: THREE.Texture | null
  anchorLabel: string
}) {
  const height = 1.2
  const aspect = upload.width > 0 && upload.height > 0 ? upload.width / upload.height : 1
  const width = Math.min(2.1, Math.max(0.58, height * aspect))

  return (
    <group name="FallbackImageBillboard">
      <mesh position={[0, 0.02, 0]} castShadow receiveShadow>
        <boxGeometry args={[Math.min(width * 0.72, 1.1), 0.04, 0.24]} />
        <meshStandardMaterial color="#35322f" roughness={0.62} metalness={0.2} />
      </mesh>
      <mesh position={[0, height / 2 + 0.04, 0]} castShadow receiveShadow>
        <planeGeometry args={[width, height]} />
        <meshStandardMaterial
          map={texture}
          color="#ffffff"
          roughness={0.65}
          metalness={0.02}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh position={[0, height / 2 + 0.04, 0]}>
        <boxGeometry args={[width + 0.024, height + 0.024, 0.012]} />
        <meshStandardMaterial color="#2f2c29" roughness={0.55} wireframe />
      </mesh>
      <LabelSprite
        text={`参考图片板（${anchorLabel}）`}
        position={[0, height + 0.24, 0]}
        tone="dark"
        scale={0.95}
      />
    </group>
  )
}

export function FurnitureSlot({ anchor }: { anchor: Anchor }) {
  const { camera, gl } = useThree()
  const furnitureId = useDecorStore((s) => s.furnitureChoice[anchor.id])
  const customTransform = useDecorStore((s) => s.furnitureTransforms[anchor.id])
  const furnitureFinishId = useDecorStore((s) => s.furnitureFinishOverrides[anchor.id])
  const uploadId = useDecorStore((s) => s.furnitureUpload[anchor.id])
  const upload = useDecorStore((s) => (uploadId ? s.uploads[uploadId] : undefined))
  const customGlb = useDecorStore((s) => s.furnitureCustomGlb[anchor.id])
  const selected = useDecorStore((s) => s.selected)
  const transformMode = useDecorStore((s) => s.transformMode)
  const snapToGrid = useDecorStore((s) => s.snapToGrid)
  const customLighting = useDecorStore((s) => s.customLighting)
  const tvSizeInches = useDecorStore((s) => s.tvSizeInches)
  const draggingFurnitureId = useDecorStore((s) => s.draggingFurnitureId)

  const selectFurniture = useDecorStore((s) => s.selectFurniture)
  const setFurnitureTransform = useDecorStore((s) => s.setFurnitureTransform)
  const setGizmoDragging = useDecorStore((s) => s.setGizmoDragging)
  const setDraggingFurnitureId = useDecorStore((s) => s.setDraggingFurnitureId)
  const setFurnitureTextureReport = useDecorStore((s) => s.setFurnitureTextureReport)
  const setFurnitureModelReport = useDecorStore((s) => s.setFurnitureModelReport)

  const transform = useMemo(
    () => customTransform ?? getDefaultFurnitureTransform(anchor.id),
    [anchor.id, customTransform]
  )

  const isSelected = selected?.kind === 'furniture' && selected.anchorId === anchor.id
  const isDirectDragging = draggingFurnitureId === anchor.id
  const [hovered, setHovered] = useState(false)
  const [billboardMode, setBillboardMode] = useState(false)
  const [uploadTexture, setUploadTexture] = useState<THREE.Texture | null>(null)
  const [slotGroup, setSlotGroup] = useState<THREE.Group | null>(null)

  const asset = useMemo(
    () => getFurnitureOrFallback(anchor.id, furnitureId),
    [anchor.id, furnitureId]
  )

  const activeGlbUrl = customGlb?.url ?? asset.modelUrl
  const gltf = useOptionalGltf(activeGlbUrl)
  const glbInstance = useMemo(() => {
    if (!gltf) return null
    const cloned = cloneSceneWithUniqueMaterials(gltf.scene)
    enhanceModelMaterialsWithMicroPbr(cloned)
    return cloned
  }, [gltf])

  const modelGroupRef = useRef<THREE.Group>(null)
  const dragCleanupRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.()
    }
  }, [])

  // 响应 55/65/75/85/98 寸电视尺寸切换：仅围绕屏幕几何中心精确等比缩放电视边框与画屏，柜体与滑轮支架保持 1:1 严丝贴地
  useEffect(() => {
    if (!glbInstance || !asset.supportsTvSize) return
    const tvMeshes: THREE.Mesh[] = []
    glbInstance.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return
      const low = (node.name || '').toLowerCase()
      if (/^tv(frame|artscreen|back|bezel|screen)/i.test(low)) {
        tvMeshes.push(node)
      }
    })
    if (tvMeshes.length === 0) return

    const frameRef = tvMeshes.find((m) => m.name.toLowerCase().includes('frame')) ?? tvMeshes[0]
    if (!frameRef.userData.__tvPivot) {
      frameRef.geometry.computeBoundingBox()
      const bb = frameRef.geometry.boundingBox
      const pivot = bb ? bb.getCenter(new THREE.Vector3()) : new THREE.Vector3(0, 1.14, 0)
      for (const m of tvMeshes) {
        m.userData.__tvPivot = pivot.clone()
        m.userData.__tvOrigPos = m.position.clone()
        m.userData.__tvOrigScale = m.scale.clone()
      }
    }

    const s = tvSizeInches / 75
    const yLift = Math.max(0, (s - 1) * 0.24)
    for (const m of tvMeshes) {
      const pivot = m.userData.__tvPivot as THREE.Vector3
      const origPos = m.userData.__tvOrigPos as THREE.Vector3
      const origScale = m.userData.__tvOrigScale as THREE.Vector3
      m.scale.set(origScale.x * s, origScale.y * s, origScale.z)
      m.position.set(
        origPos.x + pivot.x * (1 - s),
        origPos.y + pivot.y * (1 - s) + yLift,
        origPos.z
      )
    }
  }, [asset.supportsTvSize, glbInstance, tvSizeInches])

  // 响应灯光面板开关与色温，同步落地灯与床头台灯发光强度
  useEffect(() => {
    const group = modelGroupRef.current
    if (!group) return
    const lightHex = kelvinToHex(customLighting.kelvin)
    const on = customLighting.accentLampsOn
    const boost = customLighting.interiorBrightness

    group.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return
      const meshLower = (node.name || '').toLowerCase()
      const mats = Array.isArray(node.material) ? node.material : [node.material]
      for (const mat of mats) {
        if (!(mat instanceof THREE.MeshStandardMaterial)) continue
        const mLower = (mat.name || '').toLowerCase()
        const isBulb = mLower.includes('bulb') || meshLower.includes('bulb')
        const isShade =
          mLower.includes('shade') ||
          meshLower.includes('shade') ||
          meshLower.includes('papertube')
        if (!isBulb && !isShade) continue

        if (mat.userData.__origEmissiveIntensity === undefined) {
          mat.userData.__origEmissiveIntensity = mat.emissiveIntensity || (isBulb ? 2.5 : 0.85)
        }
        const baseIntensity = mat.userData.__origEmissiveIntensity as number
        mat.emissive.set(lightHex)
        mat.emissiveIntensity = on ? baseIntensity * Math.max(0.35, boost) : 0
        mat.toneMapped = !on || mat.emissiveIntensity < 0.8
        mat.needsUpdate = true
      }
    })
  }, [
    customLighting.accentLampsOn,
    customLighting.interiorBrightness,
    customLighting.kelvin,
    glbInstance,
  ])

  // 汇报已加载 GLB 的网格与材质命名，便于 Blender 导出排查
  useEffect(() => {
    if (!glbInstance) {
      setFurnitureModelReport(anchor.id, null)
      return
    }
    const report = inspectModelObject(glbInstance)
    setFurnitureModelReport(anchor.id, report)
  }, [anchor.id, glbInstance, setFurnitureModelReport])

  // 加载上传图片为 Three.Texture，并管理显存释放
  useEffect(() => {
    if (!upload?.objectUrl) {
      setUploadTexture(null)
      return
    }
    let cancelled = false
    let owned: THREE.Texture | null = null

    textureLoader.load(
      upload.objectUrl,
      (tex) => {
        if (cancelled) {
          tex.dispose()
          return
        }
        tex.colorSpace = THREE.SRGBColorSpace
        tex.wrapS = THREE.RepeatWrapping
        tex.wrapT = THREE.RepeatWrapping
        tex.anisotropy = 8
        tex.needsUpdate = true
        owned = tex
        setUploadTexture(tex)
      },
      undefined,
      (err) => {
        if (!cancelled) {
          console.warn('[home-decor-3d] 家具贴图加载失败：', err)
          setUploadTexture(null)
        }
      }
    )

    return () => {
      cancelled = true
      if (owned) {
        owned.dispose()
      }
    }
  }, [upload?.objectUrl])

  // 将上传贴图注入匹配 Fabric / Wood / Body 的材质；未命中时回退至 1.2m 图片板
  useEffect(() => {
    const group = modelGroupRef.current
    if (!group) return

    if (!upload || !uploadTexture) {
      restoreMaterials(group)
      setBillboardMode(false)
      setFurnitureTextureReport(anchor.id, null)
      return
    }

    const materials = collectMaterials(group)
    const matched: TextureCapableMaterial[] = []
    const matchedNameSet = new Set<string>()

    for (const mat of materials) {
      if (!mat.userData.__origSnapshot) {
        mat.userData.__origSnapshot = {
          map: mat.map,
          colorHex: mat.color.getHex(),
          roughness: mat instanceof THREE.MeshStandardMaterial ? mat.roughness : 0.8,
          metalness: mat instanceof THREE.MeshStandardMaterial ? mat.metalness : 0,
        } satisfies OriginalMaterialSnapshot
      }
      if (REPLACEABLE_MATERIAL_PATTERN.test(mat.name)) {
        matched.push(mat)
        matchedNameSet.add(mat.name)
      }
    }

    if (matched.length > 0) {
      const mappedTexture = uploadTexture.clone()
      mappedTexture.colorSpace = THREE.SRGBColorSpace
      mappedTexture.wrapS = THREE.RepeatWrapping
      mappedTexture.wrapT = THREE.RepeatWrapping
      mappedTexture.repeat.set(2, 2)
      mappedTexture.anisotropy = 8
      mappedTexture.needsUpdate = true

      for (const mat of matched) {
        mat.map = mappedTexture
        mat.color.set('#ffffff')
        mat.needsUpdate = true
      }

      setBillboardMode(false)
      setFurnitureTextureReport(anchor.id, {
        mode: 'mapped',
        matchedMaterials: Array.from(matchedNameSet),
        uploadId: upload.id,
      })

      return () => {
        restoreMaterials(group)
        mappedTexture.dispose()
      }
    }

    restoreMaterials(group)
    setBillboardMode(true)
    setFurnitureTextureReport(anchor.id, {
      mode: 'billboard',
      matchedMaterials: [],
      uploadId: upload.id,
    })
  }, [anchor.id, asset.id, glbInstance, setFurnitureTextureReport, upload, uploadTexture])

  // 独立单件家具配色与材质覆盖（无上传贴图时生效，支持任意单件家具独立换色）
  useEffect(() => {
    const group = modelGroupRef.current
    if (!group || (upload && uploadTexture)) return
    const opt = furnitureFinishId
      ? FURNITURE_FINISH_OPTIONS.find((f) => f.id === furnitureFinishId)
      : undefined
    const materials = collectMaterials(group)

    for (const mat of materials) {
      if (!mat.userData.__origSnapshot) {
        mat.userData.__origSnapshot = {
          map: mat.map,
          colorHex: mat.color.getHex(),
          roughness: mat instanceof THREE.MeshStandardMaterial ? mat.roughness : 0.8,
          metalness: mat instanceof THREE.MeshStandardMaterial ? mat.metalness : 0,
        } satisfies OriginalMaterialSnapshot
      }
      const snap = mat.userData.__origSnapshot as OriginalMaterialSnapshot
      const lower = (mat.name || '').toLowerCase()
      const isSkip = /bulb|screen|glass|chrome|leaf|leaves|dirt|ground/i.test(lower)
      const isPrimaryTarget =
        !isSkip &&
        (REPLACEABLE_MATERIAL_PATTERN.test(mat.name) ||
          /pot|ceramic|marble|vase|table|chair|sofa|bed|cabinet|frame/i.test(lower))

      if (!opt || !opt.color || !isPrimaryTarget) {
        mat.color.setHex(snap.colorHex)
        if (mat instanceof THREE.MeshStandardMaterial) {
          mat.roughness = snap.roughness
          mat.metalness = snap.metalness
        }
        mat.needsUpdate = true
        continue
      }

      mat.color.set(opt.color)
      if (mat instanceof THREE.MeshStandardMaterial) {
        mat.roughness = opt.roughness
        mat.metalness = opt.metalness
        if (mat instanceof THREE.MeshPhysicalMaterial) {
          mat.sheen = opt.isFabric ? 0.72 : 0.0
          mat.specularIntensity = opt.isFabric ? 0.14 : 0.55
          mat.sheenColor.copy(mat.color).lerp(new THREE.Color('#fffaf2'), 0.45)
        }
      }
      mat.needsUpdate = true
    }
  }, [anchor.id, asset.id, furnitureFinishId, glbInstance, upload, uploadTexture])

  /**
   * 选中后直接在地面平面按住拖动家具，无需先切移动模式
   */
  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return
    if (!isSelected || transformMode !== 'off' || !slotGroup) return

    const hitStart = new THREE.Vector3()
    if (!e.ray.intersectPlane(FLOOR_PLANE, hitStart)) return

    e.stopPropagation()
    const offsetX = slotGroup.position.x - hitStart.x
    const offsetZ = slotGroup.position.z - hitStart.z
    const startClientX = e.clientX
    const startClientY = e.clientY
    const raycaster = new THREE.Raycaster()
    const ndc = new THREE.Vector2()
    const hitNow = new THREE.Vector3()
    let moved = false

    setDraggingFurnitureId(anchor.id)
    document.body.style.cursor = 'grabbing'

    const onPointerMove = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - startClientX, ev.clientY - startClientY) < 4) {
        return
      }
      moved = true
      const rect = gl.domElement.getBoundingClientRect()
      ndc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1
      ndc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(ndc, camera)
      if (!raycaster.ray.intersectPlane(FLOOR_PLANE, hitNow)) return

      let nx = hitNow.x + offsetX
      let nz = hitNow.z + offsetZ
      if (snapToGrid) {
        nx = Math.round(nx / 0.05) * 0.05
        nz = Math.round(nz / 0.05) * 0.05
      }
      nx = Math.min(MAX_X, Math.max(-MAX_X, nx))
      nz = Math.min(MAX_Z, Math.max(-MAX_Z, nz))
      slotGroup.position.set(nx, 0, nz)
    }

    const cleanup = () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerUp)
      dragCleanupRef.current = null
      document.body.style.cursor = ''
    }

    const onPointerUp = () => {
      cleanup()
      setDraggingFurnitureId(null)
      if (moved) {
        setFurnitureTransform(anchor.id, {
          x: slotGroup.position.x,
          z: slotGroup.position.z,
        })
      }
    }

    dragCleanupRef.current = cleanup
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerUp)
  }

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 5) return
    e.stopPropagation()
    selectFurniture(anchor.id)
  }

  const handlePointerOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    setHovered(true)
    pushPointerCursor()
  }

  const handlePointerOut = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    setHovered(false)
    popPointerCursor()
  }

  if (transform.hidden) {
    return null
  }

  const showGizmo = isSelected && transformMode !== 'off' && Boolean(slotGroup)
  const compactBedScale: [number, number, number] =
    (anchor.id === 'guestBed1' || anchor.id === 'guestBed2') &&
    asset.category === 'bed' &&
    !asset.id.startsWith('bed-guest-') &&
    glbInstance
      ? [0.76, 0.94, 0.9]
      : [1, 1, 1]

  return (
    <>
      <group
        ref={setSlotGroup}
        name={`Anchor_${anchor.id}`}
        position={[transform.x, 0, transform.z]}
        rotation={[0, transform.rotationY, 0]}
        scale={[transform.scale, transform.scale, transform.scale]}
        onPointerDown={handlePointerDown}
        onClick={handleClick}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
      >
        <group ref={modelGroupRef} visible={!billboardMode} scale={compactBedScale}>
          {glbInstance ? (
            <primitive object={glbInstance} />
          ) : (
            <ProceduralFurniture key={asset.id} furnitureId={asset.id} anchorId={anchor.id} />
          )}
        </group>

        {billboardMode && upload && (
          <ImageBillboard
            upload={upload}
            texture={uploadTexture}
            anchorLabel={anchor.label}
          />
        )}

        {(isSelected || hovered) && (
          <group position={[0, 0.01, 0]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry
                args={[
                  anchor.footprintRadius - (isSelected ? 0.042 : 0.022),
                  anchor.footprintRadius,
                  64,
                ]}
              />
              <meshBasicMaterial
                color={isDirectDragging ? '#d9693b' : isSelected ? '#b55635' : '#7b6f64'}
                transparent
                opacity={isDirectDragging ? 0.96 : isSelected ? 0.85 : 0.4}
              />
            </mesh>
            {/* 选中时地面四向拖动方向提示小箭头 */}
            {isSelected &&
              [0, Math.PI / 2, Math.PI, -Math.PI / 2].map((ang) => (
                <mesh
                  key={ang}
                  position={[
                    Math.cos(ang) * (anchor.footprintRadius + 0.09),
                    0.004,
                    Math.sin(ang) * (anchor.footprintRadius + 0.09),
                  ]}
                  rotation={[-Math.PI / 2, 0, -ang + Math.PI / 2]}
                >
                  <circleGeometry args={[0.045, 3]} />
                  <meshBasicMaterial color="#b55635" transparent opacity={0.85} />
                </mesh>
              ))}
          </group>
        )}
      </group>

      {/* 可选精确 3D 旋转/三轴控制柄（点击悬浮栏「自由旋转」或按 E 启用） */}
      {showGizmo && slotGroup && (
        <TransformControls
          object={slotGroup}
          mode={transformMode === 'rotate' ? 'rotate' : 'translate'}
          showX={transformMode === 'translate'}
          showY={transformMode === 'rotate'}
          showZ={transformMode === 'translate'}
          size={0.78}
          translationSnap={snapToGrid ? 0.05 : null}
          rotationSnap={snapToGrid ? Math.PI / 12 : null}
          onMouseDown={() => setGizmoDragging(true)}
          onObjectChange={() => {
            slotGroup.position.y = 0
            slotGroup.position.x = Math.min(MAX_X, Math.max(-MAX_X, slotGroup.position.x))
            slotGroup.position.z = Math.min(MAX_Z, Math.max(-MAX_Z, slotGroup.position.z))
            slotGroup.rotation.x = 0
            slotGroup.rotation.z = 0
          }}
          onMouseUp={() => {
            setGizmoDragging(false)
            setFurnitureTransform(anchor.id, {
              x: slotGroup.position.x,
              z: slotGroup.position.z,
              rotationY: slotGroup.rotation.y,
            })
          }}
        />
      )}
    </>
  )
}
