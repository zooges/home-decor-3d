import { useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { getMaterialOrFallback, getSurfaceMaterialGroup } from '../catalog/materials'
import { useDecorStore } from '../store/useDecorStore'
import type { SurfaceId } from '../types/decor'
import { getProceduralTextureSet } from './proceduralTextures'
import { resolvePublicUrl } from './useOptionalGltf'

const textureLoader = new THREE.TextureLoader()
const cachedSurfaceTextures = new Map<string, THREE.Texture>()

function loadCachedSurfaceTexture(
  url: string,
  onReady: (tex: THREE.Texture) => void,
  onError?: () => void
): () => void {
  const isBlob = url.startsWith('blob:')
  if (!isBlob && cachedSurfaceTextures.has(url)) {
    onReady(cachedSurfaceTextures.get(url)!)
    return () => {}
  }
  let cancelled = false
  let ownedBlobTex: THREE.Texture | null = null
  textureLoader.load(
    url,
    (tex) => {
      if (cancelled) {
        if (isBlob) tex.dispose()
        else cachedSurfaceTextures.set(url, tex)
        return
      }
      if (isBlob) {
        ownedBlobTex = tex
      } else {
        cachedSurfaceTextures.set(url, tex)
      }
      onReady(tex)
    },
    undefined,
    () => {
      if (!cancelled) onError?.()
    }
  )
  return () => {
    cancelled = true
    ownedBlobTex?.dispose()
  }
}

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

  const externalUrl = upload?.objectUrl ?? (asset.mapUrl ? resolvePublicUrl(asset.mapUrl) : undefined)
  const externalNormalUrl = !upload && asset.normalUrl ? resolvePublicUrl(asset.normalUrl) : undefined
  const externalRoughnessUrl =
    !upload && asset.roughnessUrl ? resolvePublicUrl(asset.roughnessUrl) : undefined

  const [mapState, setMapState] = useState<{ url?: string; tex: THREE.Texture | null }>(() => ({
    url: externalUrl,
    tex: externalUrl && cachedSurfaceTextures.has(externalUrl) ? cachedSurfaceTextures.get(externalUrl)! : null,
  }))
  const [normalState, setNormalState] = useState<{ url?: string; tex: THREE.Texture | null }>(() => ({
    url: externalNormalUrl,
    tex:
      externalNormalUrl && cachedSurfaceTextures.has(externalNormalUrl)
        ? cachedSurfaceTextures.get(externalNormalUrl)!
        : null,
  }))
  const [roughState, setRoughState] = useState<{ url?: string; tex: THREE.Texture | null }>(() => ({
    url: externalRoughnessUrl,
    tex:
      externalRoughnessUrl && cachedSurfaceTextures.has(externalRoughnessUrl)
        ? cachedSurfaceTextures.get(externalRoughnessUrl)!
        : null,
  }))

  useEffect(() => {
    if (!externalUrl) {
      setMapState({ url: undefined, tex: null })
      return
    }
    if (cachedSurfaceTextures.has(externalUrl)) {
      setMapState({ url: externalUrl, tex: cachedSurfaceTextures.get(externalUrl)! })
      return
    }
    // 切换新贴图时立刻清空旧贴图引用，让目标底色第一时间生效（避免旧贴图卡住导致“切换无反应”错觉）
    setMapState({ url: externalUrl, tex: null })
    return loadCachedSurfaceTexture(
      externalUrl,
      (tex) => setMapState({ url: externalUrl, tex }),
      () => setMapState({ url: externalUrl, tex: null })
    )
  }, [externalUrl])

  useEffect(() => {
    if (!externalNormalUrl) {
      setNormalState({ url: undefined, tex: null })
      return
    }
    if (cachedSurfaceTextures.has(externalNormalUrl)) {
      setNormalState({ url: externalNormalUrl, tex: cachedSurfaceTextures.get(externalNormalUrl)! })
      return
    }
    setNormalState({ url: externalNormalUrl, tex: null })
    return loadCachedSurfaceTexture(
      externalNormalUrl,
      (tex) => setNormalState({ url: externalNormalUrl, tex }),
      () => setNormalState({ url: externalNormalUrl, tex: null })
    )
  }, [externalNormalUrl])

  useEffect(() => {
    if (!externalRoughnessUrl) {
      setRoughState({ url: undefined, tex: null })
      return
    }
    if (cachedSurfaceTextures.has(externalRoughnessUrl)) {
      setRoughState({ url: externalRoughnessUrl, tex: cachedSurfaceTextures.get(externalRoughnessUrl)! })
      return
    }
    setRoughState({ url: externalRoughnessUrl, tex: null })
    return loadCachedSurfaceTexture(
      externalRoughnessUrl,
      (tex) => setRoughState({ url: externalRoughnessUrl, tex }),
      () => setRoughState({ url: externalRoughnessUrl, tex: null })
    )
  }, [externalRoughnessUrl])

  const loadedMap = mapState.url === externalUrl ? mapState.tex : null
  const loadedNormal = normalState.url === externalNormalUrl ? normalState.tex : null
  const loadedRoughness = roughState.url === externalRoughnessUrl ? roughState.tex : null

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
    } else if (asset.mapUrl && !loadedMap) {
      // 1K PBR 贴图首次下载的 100~300ms 期间，立即切到目标色号与光泽，确保点击即刻有视觉响应！
      material.map = null
      material.bumpMap = null
      material.normalMap = null
      material.roughnessMap = null
      material.color.set(asset.color)
      material.roughness = isFloorGroup ? 0.56 : asset.roughness
      material.metalness = asset.metalness
      material.clearcoat = isFloorGroup ? 0.16 : 0
      material.clearcoatRoughness = 0.36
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
