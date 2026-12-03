// 메모 사진 저장소: 줄인 JPEG 를 글과 따로 보관한다 (메모를 고칠 때마다 사진까지 다시 쓰지 않도록)
import { uuid } from '../lib/uuid'
import { getAll, getOne, promisify, transaction } from './idb'

export interface Photo {
  id: string
  blob: Blob
  /** 이 기기에 저장한 시각 (ms) */
  savedAt: number
}

const MAX_SIDE = 1280
const QUALITY = 0.78
const TYPE = 'image/jpeg'

/** 긴 쪽 1280px JPEG 로 줄인다 (대개 100~300KB) */
async function shrink(file: Blob): Promise<Blob> {
  const img = await createImageBitmap(file).catch(() => {
    throw new Error('이 사진은 열 수 없어요. JPG나 PNG 사진으로 넣어 주세요.')
  })
  const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(img.width * scale))
  canvas.height = Math.max(1, Math.round(img.height * scale))
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff' // 투명한 PNG 배경
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  img.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('사진을 저장하지 못했어요.'))), TYPE, QUALITY))
}

export async function savePhotos(items: { id: string; blob: Blob }[]) {
  const savedAt = Date.now()
  await transaction(['photos'], 'readwrite', async (tx) => {
    for (const p of items) await promisify(tx.objectStore('photos').put({ ...p, savedAt }))
  })
}

/** @returns 새 사진 id */
export async function addPhoto(file: Blob): Promise<string> {
  const id = uuid()
  await savePhotos([{ id, blob: await shrink(file) }])
  return id
}

export const getPhoto = (id: string) => getOne<Photo>('photos', id)
export const listPhotos = () => getAll<Photo>('photos')

const urls = new Map<string, string>()

/** 화면에 보여 줄 주소 (아직 이 기기에 없으면 null) */
export async function photoUrl(id: string): Promise<string | null> {
  const known = urls.get(id)
  if (known) return known
  const p = await getPhoto(id)
  if (!p) return null
  const url = urls.get(id) ?? URL.createObjectURL(p.blob)
  urls.set(id, url)
  return url
}

export async function deletePhotos(ids: string[]) {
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

export const fromBase64 = (data: string) => new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: TYPE })
