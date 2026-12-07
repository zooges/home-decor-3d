import { useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { getMaterialOrFallback, getSurfaceMaterialGroup } from '../catalog/materials'
import { useDecorStore } from '../store/useDecorStore'
import type { SurfaceId } from '../types/decor'
import { getProceduralTextureSet } from './proceduralTextures'
import { resolvePublicUrl } from './useOptionalGltf'

const textureLoader = new THREE.TextureLoader()

function configureTexture(
  texture: THREE.Texture,
  repeat: [number, number],
  isColor: boolean
): void {
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(repeat[0], repeat[1])
  texture.anisotropy = 16
  if (isColor) {
    texture.colorSpace = THREE.SRGBColorSpace
  }
  texture.needsUpdate = true
}

export function useSurfaceMaterial(surface: SurfaceId, isSelected: boolean): THREE.MeshPhysicalMaterial {
  const materialId = useDecorStore((s) => s.surfaceMaterial[surface])
  const uploadId = useDecorStore((s) => s.surfaceUpload[surface])
  const upload = useDecorStore((s) => (uploadId ? s.uploads[uploadId] : undefined))
  const repeat = useDecorStore((s) =>
    s.surfaceUpload[surface] ? s.surfaceUploadRepeat[surface] : s.surfaceRepeat[surface]
  )

  const asset = useMemo(() => getMaterialOrFallback(materialId, surface), [materialId, surface])
  const isFloorGroup = getSurfaceMaterialGroup(surface) === 'floor'

  const [loadedMap, setLoadedMap] = useState<THREE.Texture | null>(null)
  const [loadedNormal, setLoadedNormal] = useState<THREE.Texture | null>(null)
  const [loadedRoughness, setLoadedRoughness] = useState<THREE.Texture | null>(null)

  const externalUrl = upload?.objectUrl ?? (asset.mapUrl ? resolvePublicUrl(asset.mapUrl) : undefined)
  const externalNormalUrl = !upload && asset.normalUrl ? resolvePublicUrl(asset.normalUrl) : undefined
  const externalRoughnessUrl =
    !upload && asset.roughnessUrl ? resolvePublicUrl(asset.roughnessUrl) : undefined

  useEffect(() => {
    if (!externalUrl) {
      setLoadedMap(null)
      return
    }
    let cancelled = false
    let ownedTexture: THREE.Texture | null = null

    textureLoader.load(
      externalUrl,
      (tex) => {
        if (cancelled) {
          tex.dispose()
          return
        }
        ownedTexture = tex
        setLoadedMap(tex)
      },
      undefined,
      (err) => {
        if (!cancelled) {
          console.warn(`[home-decor-3d] 表面贴图加载失败 (${surface}):`, err)
          setLoadedMap(null)
        }
      }
    )

    return () => {
      cancelled = true
      if (ownedTexture) {
        ownedTexture.dispose()
      }
    }
  }, [externalUrl, surface])

  useEffect(() => {
    if (!externalNormalUrl) {
      setLoadedNormal(null)
      return
    }
    let cancelled = false
    let owned: THREE.Texture | null = null
    textureLoader.load(
      externalNormalUrl,
      (tex) => {
        if (cancelled) {
          tex.dispose()
          return
        }
        owned = tex
        setLoadedNormal(tex)
      },
      undefined,
      () => {
        if (!cancelled) setLoadedNormal(null)
      }
    )
    return () => {
      cancelled = true
      owned?.dispose()
    }
  }, [externalNormalUrl])

  useEffect(() => {
    if (!externalRoughnessUrl) {
      setLoadedRoughness(null)
      return
    }
    let cancelled = false
    let owned: THREE.Texture | null = null
    textureLoader.load(
      externalRoughnessUrl,
      (tex) => {
        if (cancelled) {
          tex.dispose()
          return
        }
        owned = tex
        setLoadedRoughness(tex)
      },
      undefined,
      () => {
        if (!cancelled) setLoadedRoughness(null)
      }
    )
    return () => {
      cancelled = true
      owned?.dispose()
    }
  }, [externalRoughnessUrl])

  const material = useMemo(() => {
    const mat = new THREE.MeshPhysicalMaterial({
      side: THREE.FrontSide,
      // 关键物理阴影设置：保持外墙/天花背面渲染自动剔除，但阴影通道双面遮光，让阳光只从真实窗洞射入室内！
      shadowSide: THREE.DoubleSide,
      reflectivity: 0.55,
    })
    mat.name = `Surface_${surface}`
    return mat
  }, [surface])

  useEffect(() => {
    return () => {
      material.dispose()
    }
  }, [material])

  useEffect(() => {
    let clonedColor: THREE.Texture | null = null
    let clonedBump: THREE.Texture | null = null

    if (upload && loadedMap) {
      configureTexture(loadedMap, repeat, true)
      material.map = loadedMap
      material.bumpMap = null
      material.normalMap = null
      material.roughnessMap = null
      material.bumpScale = 0
      material.color.set('#ffffff')
      material.roughness = isFloorGroup ? 0.44 : 0.82
      material.metalness = isFloorGroup ? 0.04 : 0.02
    } else if (asset.mapUrl && loadedMap) {
      configureTexture(loadedMap, repeat, true)
      material.map = loadedMap
      material.bumpMap = null
      material.bumpScale = 0
      if (loadedNormal) {
        configureTexture(loadedNormal, repeat, false)
        material.normalMap = loadedNormal
        const ns = asset.normalScale ?? 0.6
        material.normalScale.set(ns, ns)
      } else {
        material.normalMap = null
      }
      if (loadedRoughness) {
        configureTexture(loadedRoughness, repeat, false)
        material.roughnessMap = loadedRoughness
      } else {
        material.roughnessMap = null
      }
      material.color.set(asset.tintColor ?? '#ffffff')
      // 真实建筑材质光哑反差：
      // - 柔抛洞石/水磨石具备温和窗光掠射；柔面哑光砖呈现 18° 肌肤釉丝绒微光；木纹砖与木蜡油木地板保留自然漫反射；
      // - 天花彻底锁死 0.98 极低镜面强度，彻底根除顶面虚浮高光斑！
      if (isFloorGroup) {
        if (asset.pattern === 'marble-tile' || asset.pattern === 'terrazzo') {
          material.roughness = loadedRoughness ? 0.72 : 0.34
          material.clearcoat = 0.30
          material.clearcoatRoughness = 0.26
          material.specularIntensity = 0.65
        } else if (asset.pattern === 'soft-matte-tile') {
          material.roughness = loadedRoughness ? 0.86 : 0.54
          material.clearcoat = 0.14
          material.clearcoatRoughness = 0.42
          material.specularIntensity = 0.44
        } else if (asset.pattern === 'wood-tile') {
          material.roughness = loadedRoughness ? 0.84 : 0.56
          material.clearcoat = 0.16
          material.clearcoatRoughness = 0.38
          material.specularIntensity = 0.46
        } else if (asset.pattern === 'herringbone-wood' || asset.pattern === 'plank-wood') {
          material.roughness = loadedRoughness ? 0.76 : 0.42
          material.clearcoat = 0.22
          material.clearcoatRoughness = 0.32
          material.specularIntensity = 0.54
        } else {
          material.roughness = loadedRoughness ? 0.88 : 0.64
          material.clearcoat = 0.08
          material.clearcoatRoughness = 0.48
          material.specularIntensity = 0.34
        }
      } else if (surface === 'ceiling') {
        material.roughness = 0.98
        material.clearcoat = 0
        material.clearcoatRoughness = 1
        material.specularIntensity = 0.04
      } else {
        material.roughness = loadedRoughness ? Math.min(1, asset.roughness) : asset.roughness
        material.clearcoat = 0
        material.clearcoatRoughness = 1
        material.specularIntensity = 0.12
      }
      material.metalness = asset.metalness
    } else if (!asset.mapUrl && loadedNormal) {
      // 纯净高亮建筑乳胶漆 / 艺术微水泥：保留真实拍摄的墙面微观肌理法线与粗糙度，避免暗灰底图污染明亮墙顶
      configureTexture(loadedNormal, repeat, false)
      material.map = null
      material.bumpMap = null
      material.bumpScale = 0
      material.normalMap = loadedNormal
      const ns = asset.normalScale ?? 0.16
      material.normalScale.set(ns, ns)
      if (loadedRoughness) {
        configureTexture(loadedRoughness, repeat, false)
        material.roughnessMap = loadedRoughness
      } else {
        material.roughnessMap = null
      }
      material.color.set(asset.tintColor ?? asset.color)
      material.roughness = surface === 'ceiling' ? 0.98 : asset.roughness
      material.metalness = surface === 'ceiling' ? 0 : asset.metalness
      material.clearcoat = 0
      material.specularIntensity = surface === 'ceiling' ? 0.04 : isFloorGroup ? 0.45 : 0.12
    } else {
      const procedural = getProceduralTextureSet(asset)
      clonedColor = procedural.map.clone()
      clonedBump = procedural.bumpMap.clone()
      configureTexture(clonedColor, repeat, true)
      configureTexture(clonedBump, repeat, false)

      material.map = clonedColor
      material.bumpMap = clonedBump
      material.normalMap = null
      material.roughnessMap = null
      material.bumpScale = asset.bumpScale
      material.color.set('#ffffff')
      material.roughness = asset.roughness
      material.metalness = asset.metalness
    }

    material.emissive.set(isSelected ? '#b55635' : '#000000')
    material.emissiveIntensity = isSelected ? 0.075 : 0
    material.needsUpdate = true

    return () => {
      clonedColor?.dispose()
      clonedBump?.dispose()
    }
  }, [
    asset,
    isFloorGroup,
    isSelected,
    loadedMap,
    loadedNormal,
    loadedRoughness,
    material,
    repeat,
    upload,
  ])

  return material
}
