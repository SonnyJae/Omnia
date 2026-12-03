// 메모 첨부 파일 저장소: 원본을 그대로 글과 따로 보관한다 (메모를 고칠 때마다 파일까지 다시 쓰지 않도록)
import type { FileRef } from '../lib/fileText'
import { uuid } from '../lib/uuid'
import { getAll, getOne, promisify, transaction } from './idb'

export interface StoredFile {
  id: string
  /** 원본 */
  blob: Blob
  /** 화면에 보여 줄 줄인 그림 (그림 파일만) */
  preview?: Blob
  /** 이 기기에 저장한 시각 (ms) */
  savedAt: number
}

/** 서버(AttachmentService)·nginx 제한과 같이 바꿀 것 */
const MAX_BYTES = 50 * 1024 * 1024
const PREVIEW_SIDE = 1280

/** 긴 쪽 1280px 그림. 그림이 아니거나 못 여는 형식이면 undefined */
async function makePreview(file: Blob): Promise<Blob | undefined> {
  const img = await createImageBitmap(file).catch(() => null)
  if (!img) return undefined
  const scale = Math.min(1, PREVIEW_SIDE / Math.max(img.width, img.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(img.width * scale))
  canvas.height = Math.max(1, Math.round(img.height * scale))
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff' // 투명한 PNG 배경
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  img.close()
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b ?? undefined), 'image/jpeg', 0.8))
}

export async function saveFiles(items: { id: string; blob: Blob }[]): Promise<StoredFile[]> {
  const records: StoredFile[] = []
  for (const { id, blob } of items) records.push({ id, blob, preview: await makePreview(blob), savedAt: Date.now() })
  // 'photos': 사진만 넣을 수 있던 때의 이름
  await transaction(['photos'], 'readwrite', async (tx) => {
    for (const r of records) await promisify(tx.objectStore('photos').put(r))
  })
  return records
}

export async function addFile(file: File): Promise<FileRef> {
  const name = file.name || '파일'
  if (file.size > MAX_BYTES) throw new Error(`${name}: 파일은 하나에 50MB까지 넣을 수 있어요.`)
  // 고른 파일이 나중에 옮겨지거나 지워져도 되도록 내용을 지금 읽어 둔다
  const data = await file.arrayBuffer().catch(() => {
    throw new Error(`${name}: 파일을 읽지 못했어요.`)
  })
  const id = uuid()
  const [saved] = await saveFiles([{ id, blob: new Blob([data], { type: file.type }) }]).catch(() => {
    throw new Error(`${name}: 저장하지 못했어요. 기기에 남은 공간을 확인해 주세요.`)
  })
  return { id, name, image: Boolean(saved.preview) }
}

export const getFile = (id: string) => getOne<StoredFile>('photos', id)
export const listFiles = () => getAll<StoredFile>('photos')

const urls = new Map<string, string>()

/** 화면에 보여 줄 그림 주소 (아직 이 기기에 없으면 null) */
export async function previewUrl(id: string): Promise<string | null> {
  const known = urls.get(id)
  if (known) return known
  const f = await getFile(id)
  if (!f) return null
  const url = urls.get(id) ?? URL.createObjectURL(f.preview ?? f.blob)
  urls.set(id, url)
  return url
}

export async function deleteFiles(ids: string[]) {
  if (!ids.length) return
  await transaction(['photos'], 'readwrite', async (tx) => {
    for (const id of ids) await promisify(tx.objectStore('photos').delete(id))
  })
  for (const id of ids) {
    const url = urls.get(id)
    if (url) URL.revokeObjectURL(url)
    urls.delete(id)
  }
}

// ─── 백업용 글자 변환 ─────────────────────────────────────────

export const toBase64 = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
  reader.onerror = () => reject(reader.error)
  reader.readAsDataURL(blob)
})

export const fromBase64 = (data: string) => new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))])
