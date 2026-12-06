import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { LightingPresetId } from '../types/decor'

function createRng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const skyTextureCache = new Map<LightingPresetId, THREE.CanvasTexture>()

/**
 * 360° 建筑级高层窗外实景天空穹顶（晴朗蓝天白云 / 琥珀日落 / 都市精致星点夜景 / 北欧通透阴天）
 * 严格按 16 层高层住宅视平线标定地平线比例，窗格上部 70% 为通透蓝天白云，下部为细腻空气透视城市天际线
 */
function getExteriorSkyTexture(preset: LightingPresetId): THREE.CanvasTexture {
  const existing = skyTextureCache.get(preset)
  if (existing) return existing

  const w = 2048
  const h = 1024
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  const horizonY = h * 0.565

  // 1. 真实大气瑞利散射垂直渐变（日间保留通透天蓝层次，不再发灰发白）
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h)
  if (preset === 'warm') {
    skyGrad.addColorStop(0.0, '#2e4c82')
    skyGrad.addColorStop(0.24, '#607da8')
    skyGrad.addColorStop(0.42, '#d49574')
    skyGrad.addColorStop(0.53, '#f7c88d')
    skyGrad.addColorStop(0.57, '#e8bc92')
    skyGrad.addColorStop(0.66, '#9c8676')
    skyGrad.addColorStop(1.0, '#5a5049')
  } else if (preset === 'night') {
    skyGrad.addColorStop(0.0, '#060a16')
    skyGrad.addColorStop(0.32, '#0d162c')
    skyGrad.addColorStop(0.52, '#1a2642')
    skyGrad.addColorStop(0.58, '#1e273c')
    skyGrad.addColorStop(0.74, '#121724')
    skyGrad.addColorStop(1.0, '#0a0d14')
  } else if (preset === 'studio') {
    skyGrad.addColorStop(0.0, '#aac2d9')
    skyGrad.addColorStop(0.32, '#cddbe8')
    skyGrad.addColorStop(0.55, '#eef2f6')
    skyGrad.addColorStop(0.6, '#dee2e5')
    skyGrad.addColorStop(1.0, '#b5b9bc')
  } else {
    // daylight: 通透晴空高饱和蓝天直落至窗景视平线，真实呈现高层窗外蓝天白云
    skyGrad.addColorStop(0.0, '#2d6eb8')
    skyGrad.addColorStop(0.26, '#508fd4')
    skyGrad.addColorStop(0.46, '#84b7e6')
    skyGrad.addColorStop(0.555, '#cfe3f4')
    skyGrad.addColorStop(0.575, '#eae6de')
    skyGrad.addColorStop(0.65, '#cad2ce')
    skyGrad.addColorStop(0.8, '#aeb8ae')
    skyGrad.addColorStop(1.0, '#858f85')
  }
  ctx.fillStyle = skyGrad
  ctx.fillRect(0, 0, w, h)

  // 2. 西南方向太阳大气光晕（精准对齐南阳台外西南侧午后太阳）
  if (preset === 'daylight' || preset === 'warm') {
    const sunX = w * 0.68
    const sunY = preset === 'warm' ? h * 0.47 : h * 0.36
    const sunR = preset === 'warm' ? 380 : 320
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, sunR)
    if (preset === 'warm') {
      sunGlow.addColorStop(0, 'rgba(255, 244, 214, 0.92)')
      sunGlow.addColorStop(0.22, 'rgba(255, 198, 130, 0.64)')
      sunGlow.addColorStop(0.58, 'rgba(240, 152, 92, 0.22)')
      sunGlow.addColorStop(1, 'rgba(240, 152, 92, 0)')
    } else {
      sunGlow.addColorStop(0, 'rgba(255, 253, 245, 0.88)')
      sunGlow.addColorStop(0.26, 'rgba(255, 246, 224, 0.42)')
      sunGlow.addColorStop(0.62, 'rgba(255, 242, 214, 0.12)')
      sunGlow.addColorStop(1, 'rgba(255, 242, 214, 0)')
    }
    ctx.fillStyle = sunGlow
    ctx.fillRect(0, 0, w, h)
  }

  // 3. 细腻多层次积云与卷云（亮白向阳顶面 + 柔和浅蓝灰云底，自然真实）
  const rng = createRng(preset === 'night' ? 404 : 9091)
  if (preset !== 'night') {
    const banks = preset === 'studio' ? 24 : 34
    for (let i = 0; i < banks; i++) {
      const cx = rng() * w
      const cy = h * (0.34 + rng() * 0.19)
      const spanX = 95 + rng() * 195
      const spanY = 14 + rng() * 26
      const puffs = 5 + Math.floor(rng() * 6)
      for (let p = 0; p < puffs; p++) {
        const px = cx + (rng() - 0.5) * spanX
        const py = cy + (rng() - 0.5) * spanY
        const pr = 22 + rng() * 52
        const g = ctx.createRadialGradient(px, py - pr * 0.2, pr * 0.05, px, py + pr * 0.1, pr)
        if (preset === 'warm') {
          g.addColorStop(0, 'rgba(255, 226, 188, 0.48)')
          g.addColorStop(0.55, 'rgba(218, 162, 134, 0.22)')
          g.addColorStop(1, 'rgba(218, 162, 134, 0)')
        } else if (preset === 'studio') {
          g.addColorStop(0, 'rgba(255, 255, 255, 0.34)')
          g.addColorStop(0.6, 'rgba(225, 232, 240, 0.14)')
          g.addColorStop(1, 'rgba(225, 232, 240, 0)')
        } else {
          g.addColorStop(0, 'rgba(255, 254, 252, 0.72)')
          g.addColorStop(0.5, 'rgba(236, 244, 252, 0.32)')
          g.addColorStop(1, 'rgba(210, 226, 242, 0)')
        }
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.ellipse(px, py, pr * 2.1, pr * 0.52, 0, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }

  // 4. 远景细腻建筑群天际线（空气透视极简剪影，比例克制绝不出现卡通大山丘）
  if (preset === 'night') {
    // 远方摩天大楼群剪影 + 精致细密写字楼窗格灯火（微小星点，非大雪球）
    for (let layer = 0; layer < 2; layer++) {
      const count = layer === 0 ? 75 : 110
      const baseAlpha = layer === 0 ? 0.72 : 0.92
      for (let i = 0; i < count; i++) {
        const bx = rng() * w
        const bw = (layer === 0 ? 12 : 8) + rng() * (layer === 0 ? 22 : 16)
        const bh = (layer === 0 ? 24 : 12) + rng() * (layer === 0 ? 52 : 34)
        const by = horizonY + 14 - bh
        ctx.fillStyle = `rgba(12, 17, 29, ${baseAlpha})`
        ctx.fillRect(bx, by, bw, bh + 45)
        // 建筑立面细密暖金与冷白点状窗灯
        const cols = Math.max(1, Math.floor((bw - 3) / 3.5))
        const rows = Math.max(2, Math.floor((bh - 4) / 4.2))
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            if (rng() > 0.34) continue
            const warm = rng() > 0.25
            ctx.fillStyle = warm
              ? `rgba(255, 212, 146, ${0.42 + rng() * 0.45})`
              : `rgba(202, 228, 255, ${0.35 + rng() * 0.35})`
            ctx.fillRect(bx + 2 + c * 3.5, by + 3 + r * 4.2, 1.8, 1.8)
          }
        }
      }
    }
    // 远景城市低空柔和金蓝灯晕
    const cityGlow = ctx.createLinearGradient(0, horizonY - 22, 0, horizonY + 26)
    cityGlow.addColorStop(0, 'rgba(255, 198, 132, 0)')
    cityGlow.addColorStop(0.55, 'rgba(255, 198, 132, 0.14)')
    cityGlow.addColorStop(1, 'rgba(255, 198, 132, 0)')
    ctx.fillStyle = cityGlow
    ctx.fillRect(0, horizonY - 22, w, 48)
  } else {
    // 日间远景高层建筑淡淡空气透视轮廓 + 低矮平整林带地平线
    const bldgColor =
      preset === 'warm'
        ? 'rgba(182, 152, 136, 0.30)'
        : preset === 'studio'
          ? 'rgba(192, 200, 208, 0.30)'
          : 'rgba(166, 186, 204, 0.30)'
    ctx.fillStyle = bldgColor
    for (let i = 0; i < 85; i++) {
      const bx = rng() * w
      const bw = 7 + rng() * 18
      const bh = 10 + rng() * 34
      ctx.fillRect(bx, horizonY + 4 - bh, bw, bh + 18)
    }

    // 柔和低矮远景林冠细带（紧贴地平线下方）
    const treeColor =
      preset === 'warm'
        ? 'rgba(142, 124, 108, 0.34)'
        : preset === 'studio'
          ? 'rgba(170, 180, 174, 0.32)'
          : 'rgba(136, 158, 140, 0.38)'
    ctx.fillStyle = treeColor
    ctx.fillRect(0, horizonY + 12, w, 46)
    for (let i = 0; i < 180; i++) {
      const tx = rng() * w
      const tr = 6 + rng() * 11
      ctx.beginPath()
      ctx.arc(tx, horizonY + 12 + rng() * 6, tr, 0, Math.PI * 2)
      ctx.fill()
    }

    // 细腻地平线大气散射白雾带，融化远景边界
    const mist = ctx.createLinearGradient(0, horizonY - 26, 0, horizonY + 34)
    const mistRgb = preset === 'warm' ? '248, 212, 174' : '240, 245, 248'
    mist.addColorStop(0, `rgba(${mistRgb}, 0)`)
    mist.addColorStop(0.52, `rgba(${mistRgb}, 0.56)`)
    mist.addColorStop(1, `rgba(${mistRgb}, 0)`)
    ctx.fillStyle = mist
    ctx.fillRect(0, horizonY - 26, w, 60)
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.mapping = THREE.EquirectangularReflectionMapping
  tex.needsUpdate = true
  skyTextureCache.set(preset, tex)
  return tex
}

export function ExteriorSkyBackdrop({
  preset,
  sunBrightness,
}: {
  preset: LightingPresetId
  sunBrightness: number
}) {
  const effectivePreset: LightingPresetId = sunBrightness < 0.12 ? 'night' : preset
  const skyTex = useMemo(() => getExteriorSkyTexture(effectivePreset), [effectivePreset])

  // 保持 toneMapped=true 让 AgX 忠实保留高层晴空蔚蓝与落日琥珀色彩，避免发白过曝
  const skyColor = useMemo(() => {
    if (effectivePreset === 'night') return new THREE.Color(0.95, 0.98, 1.08)
    if (effectivePreset === 'warm') return new THREE.Color(1.08, 0.98, 0.90)
    const boost = 0.88 + Math.min(0.20, sunBrightness * 0.14)
    return new THREE.Color(boost * 0.97, boost, boost * 1.04)
  }, [effectivePreset, sunBrightness])

  useEffect(() => {
    // 纹理已全局缓存
  }, [skyTex])

  return (
    <mesh name="ExteriorSkyDome" scale={[-1, 1, 1]} frustumCulled={false}>
      <sphereGeometry args={[48, 48, 32]} />
      <meshBasicMaterial
        map={skyTex}
        color={skyColor}
        side={THREE.BackSide}
        depthWrite={false}
        toneMapped
      />
    </mesh>
  )
}
