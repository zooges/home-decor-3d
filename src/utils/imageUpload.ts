import type { UploadedImage } from '../types/decor'

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024
export const MAX_TEXTURE_EDGE = 2048

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp)$/i

export class UploadValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'UploadValidationError'
  }
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const tempUrl = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(tempUrl)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(tempUrl)
      reject(new UploadValidationError('无法读取该图片文件，请检查文件是否损坏。'))
    }
    img.src = tempUrl
  })
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob)
        } else {
          reject(new UploadValidationError('图片压缩失败，请尝试其他图片。'))
        }
      },
      mimeType,
      quality
    )
  })
}

export async function processUploadedImage(file: File): Promise<UploadedImage> {
  const mimeOk = ALLOWED_MIME_TYPES.has(file.type)
  const extOk = ALLOWED_EXTENSIONS.test(file.name)
  if (!mimeOk && !extOk) {
    throw new UploadValidationError('仅支持 JPG、PNG 或 WebP 格式的图片。')
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1)
    throw new UploadValidationError(`图片大小为 ${mb}MB，超过单张 8MB 上限。`)
  }

  const img = await loadImageElement(file)
  const srcWidth = img.naturalWidth || img.width
  const srcHeight = img.naturalHeight || img.height
  if (srcWidth <= 0 || srcHeight <= 0) {
    throw new UploadValidationError('图片尺寸无效。')
  }

  const longestEdge = Math.max(srcWidth, srcHeight)
  let targetWidth = srcWidth
  let targetHeight = srcHeight
  let finalBlob: Blob = file

  if (longestEdge > MAX_TEXTURE_EDGE) {
    const scale = MAX_TEXTURE_EDGE / longestEdge
    targetWidth = Math.max(1, Math.round(srcWidth * scale))
    targetHeight = Math.max(1, Math.round(srcHeight * scale))

    const canvas = document.createElement('canvas')
    canvas.width = targetWidth
    canvas.height = targetHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new UploadValidationError('浏览器不支持 Canvas 图像处理。')
    }
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight)

    const outputMime = ALLOWED_MIME_TYPES.has(file.type) ? file.type : 'image/png'
    finalBlob = await canvasToBlob(canvas, outputMime, 0.9)
  }

  const objectUrl = URL.createObjectURL(finalBlob)
  const id = `upload-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`

  return {
    id,
    name: file.name,
    objectUrl,
    width: targetWidth,
    height: targetHeight,
    sizeBytes: finalBlob.size,
    createdAt: Date.now(),
  }
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}
