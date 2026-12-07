import { useEffect, useState } from 'react'
import * as THREE from 'three'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import type { ModelInspectionReport } from '../types/decor'

const gltfCache = new Map<string, GLTF | null>()
const pendingLoads = new Map<string, Promise<GLTF | null>>()
let sharedDracoLoader: DRACOLoader | null = null

const GLB_MAGIC_0 = 0x67 // 'g'
const GLB_MAGIC_1 = 0x6c // 'l'
const GLB_MAGIC_2 = 0x54 // 'T'
const GLB_MAGIC_3 = 0x46 // 'F'
const REPLACEABLE_PATTERN = /fabric|wood|body/i

export function resolvePublicUrl(assetPath: string): string {
  if (/^(https?:|blob:|data:)/i.test(assetPath)) {
    return assetPath
  }
  const base = import.meta.env.BASE_URL || './'
  const cleanBase = base.endsWith('/') ? base : `${base}/`
  const cleanPath = assetPath.replace(/^\/+/, '')
  return `${cleanBase}${cleanPath}`
}

function getSharedDracoLoader(): DRACOLoader {
  if (!sharedDracoLoader) {
    sharedDracoLoader = new DRACOLoader()
    sharedDracoLoader.setDecoderPath(resolvePublicUrl('draco/'))
  }
  return sharedDracoLoader
}

function createConfiguredGltfLoader(): GLTFLoader {
  const loader = new GLTFLoader()
  loader.setDRACOLoader(getSharedDracoLoader())
  loader.setMeshoptDecoder(MeshoptDecoder)
  return loader
}

async function loadOptionalGltf(url: string): Promise<GLTF | null> {
  if (gltfCache.has(url)) {
    return gltfCache.get(url) ?? null
  }
  const existing = pendingLoads.get(url)
  if (existing) return existing

  const task = (async (): Promise<GLTF | null> => {
    try {
      const isBlob = url.startsWith('blob:')
      const fetchUrl = isBlob ? url : resolvePublicUrl(url)
      const response = await fetch(fetchUrl)
      if (!response.ok) {
        console.warn(`[home-decor-3d] 模型请求失败 (${response.status}): ${fetchUrl}`)
        return null
      }

      const contentType = response.headers.get('content-type') ?? ''
      if (!isBlob && contentType.includes('text/html')) {
        return null
      }

      const buffer = await response.arrayBuffer()
      if (buffer.byteLength < 12) {
        return null
      }

      const header = new Uint8Array(buffer, 0, 4)
      const isGlb =
        header[0] === GLB_MAGIC_0 &&
        header[1] === GLB_MAGIC_1 &&
        header[2] === GLB_MAGIC_2 &&
        header[3] === GLB_MAGIC_3

      if (!isGlb) {
        console.warn(`[home-decor-3d] 文件 ${url} 不是标准 glTF 2.0 Binary (.glb) 格式。`)
        return null
      }

      const loader = createConfiguredGltfLoader()
      const gltf = await new Promise<GLTF>((resolve, reject) => {
        loader.parse(buffer, '', resolve, reject)
      })
      gltfCache.set(url, gltf)
      return gltf
    } catch (error) {
      console.warn(`[home-decor-3d] 加载模型 ${url} 失败，已回退至代码生成几何体：`, error)
      return null
    } finally {
      pendingLoads.delete(url)
    }
  })()

  pendingLoads.set(url, task)
  return task
}

export function useOptionalGltf(url?: string): GLTF | null {
  const [state, setState] = useState<{ url?: string; gltf: GLTF | null }>(() => ({
    url,
    gltf: url && gltfCache.has(url) ? gltfCache.get(url) ?? null : null,
  }))

  useEffect(() => {
    if (!url) {
      setState({ url: undefined, gltf: null })
      return
    }
    if (gltfCache.has(url)) {
      setState({ url, gltf: gltfCache.get(url) ?? null })
      return
    }
    let cancelled = false
    loadOptionalGltf(url).then((loaded) => {
      if (!cancelled) {
        setState({ url, gltf: loaded })
      }
    })
    return () => {
      cancelled = true
    }
  }, [url])

  // 若目标 url 已在内存缓存中，立即同步返回新模型，0ms 无延迟响应切换
  if (url && gltfCache.has(url)) {
    return gltfCache.get(url) ?? null
  }
  return state.gltf
}

/**
 * 克隆场景及其所有材质，防止修改贴图污染缓存中的原始 GLTF 实例
 */
export function cloneSceneWithUniqueMaterials(source: THREE.Object3D): THREE.Object3D {
  const clone = source.clone(true)
  clone.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      node.castShadow = true
      node.receiveShadow = true
      if (Array.isArray(node.material)) {
        node.material = node.material.map((m) => m.clone())
      } else if (node.material) {
        node.material = node.material.clone()
      }
    }
  })
  return clone
}

/**
 * 诊断已加载 GLB 模型包含的网格与材质命名，辅助 Blender 资产对齐规范
 */
export function inspectModelObject(root: THREE.Object3D): ModelInspectionReport {
  const meshes = new Set<string>()
  const materials = new Set<string>()
  const replaceable = new Set<string>()

  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return
    meshes.add(node.name || '(未命名网格)')
    const mats = Array.isArray(node.material) ? node.material : [node.material]
    for (const mat of mats) {
      if (!mat) continue
      const name = mat.name || '(未命名材质)'
      materials.add(name)
      if (REPLACEABLE_PATTERN.test(name)) {
        replaceable.add(name)
      }
    }
  })

  return {
    meshes: Array.from(meshes),
    materials: Array.from(materials),
    replaceableMaterials: Array.from(replaceable),
  }
}
