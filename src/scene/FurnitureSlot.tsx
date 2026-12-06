import { TransformControls } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { APARTMENT_DIMENSIONS } from '../catalog/floorPlan'
import { getFurnitureOrFallback } from '../catalog/furniture'
import { getDefaultFurnitureTransform, useDecorStore } from '../store/useDecorStore'
import type { Anchor, UploadedImage } from '../types/decor'
import { popPointerCursor, pushPointerCursor } from './cursorManager'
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

interface OriginalMaterialSnapshot {
  map: THREE.Texture | null
  colorHex: number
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
  const furnitureId = useDecorStore((s) => s.furnitureChoice[anchor.id])
  const customTransform = useDecorStore((s) => s.furnitureTransforms[anchor.id])
  const uploadId = useDecorStore((s) => s.furnitureUpload[anchor.id])
  const upload = useDecorStore((s) => (uploadId ? s.uploads[uploadId] : undefined))
  const customGlb = useDecorStore((s) => s.furnitureCustomGlb[anchor.id])
  const selected = useDecorStore((s) => s.selected)
  const transformMode = useDecorStore((s) => s.transformMode)
  const snapToGrid = useDecorStore((s) => s.snapToGrid)

  const selectFurniture = useDecorStore((s) => s.selectFurniture)
  const setFurnitureTransform = useDecorStore((s) => s.setFurnitureTransform)
  const setGizmoDragging = useDecorStore((s) => s.setGizmoDragging)
  const setFurnitureTextureReport = useDecorStore((s) => s.setFurnitureTextureReport)
  const setFurnitureModelReport = useDecorStore((s) => s.setFurnitureModelReport)

  const transform = useMemo(
    () => customTransform ?? getDefaultFurnitureTransform(anchor.id),
    [anchor.id, customTransform]
  )

  const isSelected = selected?.kind === 'furniture' && selected.anchorId === anchor.id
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
  const glbInstance = useMemo(
    () => (gltf ? cloneSceneWithUniqueMaterials(gltf.scene) : null),
    [gltf]
  )

  const modelGroupRef = useRef<THREE.Group>(null)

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
    (anchor.id === 'guestBed1' || anchor.id === 'guestBed2') && asset.category === 'bed' && glbInstance
      ? [0.83, 1, 0.95]
      : [1, 1, 1]

  return (
    <>
      <group
        ref={setSlotGroup}
        name={`Anchor_${anchor.id}`}
        position={[transform.x, 0, transform.z]}
        rotation={[0, transform.rotationY, 0]}
        scale={[transform.scale, transform.scale, transform.scale]}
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
          <mesh position={[0, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry
              args={[
                anchor.footprintRadius - (isSelected ? 0.036 : 0.022),
                anchor.footprintRadius,
                64,
              ]}
            />
            <meshBasicMaterial
              color={isSelected ? '#b55635' : '#7b6f64'}
              transparent
              opacity={isSelected ? 0.85 : 0.4}
            />
          </mesh>
        )}
      </group>

      {/* 地面锁定型 3D 交互控制杆：移动仅限 X/Z 平面，旋转仅限 Y 轴 */}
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
            // 严格贴地并限制在户型轮廓范围内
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
