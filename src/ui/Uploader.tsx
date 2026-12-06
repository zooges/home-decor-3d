import { type ChangeEvent, type DragEvent, useEffect, useRef, useState } from 'react'
import { ANCHORS, getAnchorById } from '../catalog/anchors'
import { getFurnitureOrFallback } from '../catalog/furniture'
import { SURFACE_IDS, SURFACE_LABELS } from '../catalog/materials'
import { useDecorStore } from '../store/useDecorStore'
import type { SurfaceId } from '../types/decor'
import { formatFileSize, processUploadedImage, UploadValidationError } from '../utils/imageUpload'
import { UploadIcon } from './Icons'

type UploadPurpose = 'surface' | 'furniture' | 'decor'
type DecorUploadTarget = 'tvWall' | 'artworkLiving' | 'artworkFoyer'

const DECOR_UPLOAD_LABELS: Record<DecorUploadTarget, string> = {
  tvWall: '客厅电视背景墙岩板区',
  artworkLiving: '餐区东墙大幅装饰画',
  artworkFoyer: '玄关西墙装饰挂画',
}

export function Uploader() {
  const selected = useDecorStore((s) => s.selected)
  const uploads = useDecorStore((s) => s.uploads)
  const uploadOrder = useDecorStore((s) => s.uploadOrder)
  const registerUpload = useDecorStore((s) => s.registerUpload)
  const applyUploadToSurface = useDecorStore((s) => s.applyUploadToSurface)
  const applyUploadToFurniture = useDecorStore((s) => s.applyUploadToFurniture)
  const applyUploadToDecor = useDecorStore((s) => s.applyUploadToDecor)
  const showToast = useDecorStore((s) => s.showToast)

  const [purpose, setPurpose] = useState<UploadPurpose>('surface')
  const [targetSurface, setTargetSurface] = useState<SurfaceId>('wall')
  const [targetAnchorId, setTargetAnchorId] = useState<string>(ANCHORS[0].id)
  const [targetDecor, setTargetDecor] = useState<DecorUploadTarget>('tvWall')
  const [dragging, setDragging] = useState(false)
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // 根据 3D 选中对象自动同步上传用途与目标
  useEffect(() => {
    if (!selected) return
    if (selected.kind === 'surface') {
      setPurpose('surface')
      setTargetSurface(selected.id)
    } else if (selected.kind === 'furniture') {
      setPurpose('furniture')
      setTargetAnchorId(selected.anchorId)
    } else if (
      selected.kind === 'decor' &&
      (selected.id === 'tvWall' ||
        selected.id === 'artworkLiving' ||
        selected.id === 'artworkFoyer')
    ) {
      setPurpose('decor')
      setTargetDecor(selected.id)
    }
  }, [selected])

  const applyByCurrentTarget = (uploadId: string, fileName: string) => {
    if (purpose === 'surface') {
      applyUploadToSurface(targetSurface, uploadId)
      showToast(`已将「${fileName}」用作${SURFACE_LABELS[targetSurface]}材料`, 'success')
    } else if (purpose === 'decor') {
      applyUploadToDecor(targetDecor, uploadId)
      showToast(`已将「${fileName}」铺设到${DECOR_UPLOAD_LABELS[targetDecor]}`, 'success')
    } else {
      applyUploadToFurniture(targetAnchorId, uploadId)
      const anchor = getAnchorById(targetAnchorId)
      const choiceId = useDecorStore.getState().furnitureChoice[targetAnchorId]
      const currentFurniture = getFurnitureOrFallback(targetAnchorId, choiceId)
      if (currentFurniture.replaceableMaterials.length === 0) {
        showToast(
          `${anchor?.label ?? '当前家具'}无可替换布木材质，已在原位展示参考图片板`,
          'warning'
        )
      } else {
        showToast(`已将「${fileName}」贴到${anchor?.label ?? '当前家具'}`, 'success')
      }
    }
  }

  const handleFile = async (file: File | undefined) => {
    if (!file) return
    setErrorMsg(null)
    setBusy(true)
    try {
      const processed = await processUploadedImage(file)
      registerUpload(processed)
      applyByCurrentTarget(processed.id, processed.name)
    } catch (err) {
      const msg =
        err instanceof UploadValidationError
          ? err.message
          : '图片处理失败，请确认图片格式正确。'
      setErrorMsg(msg)
      showToast(msg, 'error')
    } finally {
      setBusy(false)
      if (inputRef.current) {
        inputRef.current.value = ''
      }
    }
  }

  const onInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    void handleFile(e.target.files?.[0])
  }

  const onDrop = (e: DragEvent<HTMLButtonElement>) => {
    e.preventDefault()
    setDragging(false)
    void handleFile(e.dataTransfer.files?.[0])
  }

  const recentUploads = uploadOrder.map((id) => uploads[id]).filter(Boolean)

  return (
    <section className="uploader-box" aria-label="上传图片">
      <div className="section-head">
        <h2 className="section-head__title">上传图片</h2>
        <span className="section-head__meta">仅本次打开有效</span>
      </div>

      <div className="uploader-mode-tabs uploader-mode-tabs--3" role="tablist" aria-label="图片用途">
        <button
          type="button"
          role="tab"
          aria-selected={purpose === 'surface'}
          className={`uploader-mode-btn ${purpose === 'surface' ? 'is-active' : ''}`}
          onClick={() => setPurpose('surface')}
        >
          表面材料
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={purpose === 'decor'}
          className={`uploader-mode-btn ${purpose === 'decor' ? 'is-active' : ''}`}
          onClick={() => setPurpose('decor')}
        >
          电视墙/挂画
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={purpose === 'furniture'}
          className={`uploader-mode-btn ${purpose === 'furniture' ? 'is-active' : ''}`}
          onClick={() => setPurpose('furniture')}
        >
          家具/盆栽
        </button>
      </div>

      <div className="uploader-target-row">
        <span>应用目标</span>
        {purpose === 'surface' ? (
          <select
            aria-label="选择应用表面"
            className="uploader-select"
            value={targetSurface}
            onChange={(e) => setTargetSurface(e.target.value as SurfaceId)}
          >
            {SURFACE_IDS.map((surface) => (
              <option key={surface} value={surface}>
                {SURFACE_LABELS[surface]}
              </option>
            ))}
          </select>
        ) : purpose === 'decor' ? (
          <select
            aria-label="选择软硬装目标"
            className="uploader-select"
            value={targetDecor}
            onChange={(e) => setTargetDecor(e.target.value as DecorUploadTarget)}
          >
            <option value="tvWall">{DECOR_UPLOAD_LABELS.tvWall}</option>
            <option value="artworkLiving">{DECOR_UPLOAD_LABELS.artworkLiving}</option>
            <option value="artworkFoyer">{DECOR_UPLOAD_LABELS.artworkFoyer}</option>
          </select>
        ) : (
          <select
            aria-label="选择应用家具"
            className="uploader-select"
            value={targetAnchorId}
            onChange={(e) => setTargetAnchorId(e.target.value)}
          >
            {ANCHORS.map((anchor) => (
              <option key={anchor.id} value={anchor.id}>
                {anchor.label}
              </option>
            ))}
          </select>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={onInputChange}
        aria-label="选择上传图片文件"
      />

      <button
        type="button"
        className={`dropzone ${dragging ? 'is-dragging' : ''}`}
        disabled={busy}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <UploadIcon />
        <span className="dropzone__title">
          {busy ? '正在压缩并生成贴图...' : '点击选择或拖入本地图片'}
        </span>
        <span className="dropzone__hint">
          支持 JPG / PNG / WebP，单张不超过 8MB，长边自动压至 2048px 内
        </span>
      </button>

      {errorMsg && (
        <div className="uploader-error" role="alert">
          {errorMsg}
        </div>
      )}

      {recentUploads.length > 0 && (
        <div className="session-uploads">
          <span className="session-uploads__label">
            本次已上传（点击复用至当前目标）
          </span>
          <div className="session-uploads__grid">
            {recentUploads.map((item) => (
              <button
                key={item.id}
                type="button"
                className="session-thumb-btn"
                title={`${item.name} (${item.width}×${item.height}, ${formatFileSize(item.sizeBytes)})`}
                onClick={() => applyByCurrentTarget(item.id, item.name)}
              >
                <img src={item.objectUrl} alt={item.name} />
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
