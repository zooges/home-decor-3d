import type {
  BuiltInDecorId,
  CustomLightingState,
  DecorFinishState,
  FurnitureTransform,
  LightingPresetId,
  RoomOverride,
  SurfaceId,
  TvSizeInches,
  WallDisplayMode,
} from '../types/decor'

export interface ShareableScheme {
  v: 2
  sm?: Partial<Record<SurfaceId, string>>
  sr?: Partial<Record<SurfaceId, [number, number]>>
  rf?: Record<string, string>
  fc?: Record<string, string>
  ft?: Record<string, FurnitureTransform>
  ff?: Record<string, string>
  ts?: TvSizeInches
  wm?: WallDisplayMode
  lp?: LightingPresetId
  cl?: Partial<CustomLightingState>
  df?: Partial<DecorFinishState>
  do?: Partial<Record<BuiltInDecorId, string>>
  hd?: Partial<Record<BuiltInDecorId, boolean>>
  ro?: Record<string, RoomOverride>
}

const HASH_PREFIX = '#s='

function toBase64Url(jsonStr: string): string {
  const bytes = new TextEncoder().encode(jsonStr)
  let binary = ''
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function fromBase64Url(encoded: string): string {
  const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/')
  const padLen = (4 - (normalized.length % 4)) % 4
  const padded = normalized + '='.repeat(padLen)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return new TextDecoder().decode(bytes)
}

export function encodeSchemeToUrl(scheme: ShareableScheme): string {
  const compact = toBase64Url(JSON.stringify(scheme))
  const url = new URL(window.location.href)
  url.hash = `${HASH_PREFIX}${compact}`
  return url.toString()
}

export function readSchemeFromUrl(): ShareableScheme | null {
  if (typeof window === 'undefined') return null
  const hash = window.location.hash
  if (!hash || !hash.startsWith(HASH_PREFIX)) return null
  try {
    const raw = fromBase64Url(hash.slice(HASH_PREFIX.length))
    const parsed = JSON.parse(raw) as Partial<ShareableScheme>
    if (!parsed || typeof parsed !== 'object') return null
    return {
      v: 2,
      sm: parsed.sm,
      sr: parsed.sr,
      rf: parsed.rf,
      fc: parsed.fc,
      ft: parsed.ft,
      ff: parsed.ff,
      ts: parsed.ts,
      wm: parsed.wm,
      lp: parsed.lp,
      cl: parsed.cl,
      df: parsed.df,
      do: parsed.do,
      hd: parsed.hd,
      ro: parsed.ro,
    }
  } catch {
    return null
  }
}

export function clearSchemeFromUrl(): void {
  if (typeof window === 'undefined') return
  if (window.location.hash.startsWith(HASH_PREFIX)) {
    const url = new URL(window.location.href)
    url.hash = ''
    window.history.replaceState(null, '', url.toString())
  }
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // 继续尝试回退复制
  }

  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(textarea)
    return ok
  } catch {
    return false
  }
}
