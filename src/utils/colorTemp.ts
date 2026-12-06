/**
 * 色温（2700K ~ 5500K）与建筑室内灯光颜色平滑插值工具
 */
const KELVIN_STOPS: Array<[number, [number, number, number]]> = [
  [2700, [255, 188, 120]], // 暖烛光 / 酒店夜灯
  [3200, [255, 217, 168]], // 精装高级暖白
  [4000, [255, 241, 222]], // 美术馆中性白
  [5500, [242, 247, 255]], // 清透自然日光白
]

function toHexByte(n: number): string {
  return Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, '0')
}

export function kelvinToHex(kelvin: number): string {
  const k = Math.max(2700, Math.min(5500, kelvin))
  for (let i = 0; i < KELVIN_STOPS.length - 1; i++) {
    const [k0, c0] = KELVIN_STOPS[i]
    const [k1, c1] = KELVIN_STOPS[i + 1]
    if (k >= k0 && k <= k1) {
      const t = (k - k0) / (k1 - k0)
      const r = c0[0] + (c1[0] - c0[0]) * t
      const g = c0[1] + (c1[1] - c0[1]) * t
      const b = c0[2] + (c1[2] - c0[2]) * t
      return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`
    }
  }
  return '#ffd9a8'
}

export function formatKelvinLabel(kelvin: number): string {
  if (kelvin <= 2900) return `${kelvin}K 暖金`
  if (kelvin <= 3500) return `${kelvin}K 暖白`
  if (kelvin <= 4400) return `${kelvin}K 中性`
  return `${kelvin}K 日光白`
}
