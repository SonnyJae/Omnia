// 메모 사진 동기화: 메모에 쓰인 사진 중 서버에 없는 것은 올리고, 이 기기에 없는 것은 받는다
import { photoApi } from '../api/photo'
import { getPhoto, listPhotos, savePhotos } from './photos'
import { listPhotoRefs, photosChanged } from './store'

/** 마지막으로 다 맞춘 상태 (메모의 사진이 그대로면 다시 묻지 않음) */
let settled = ''

export async function syncPhotos(base: string) {
  const refs = (await listPhotoRefs()).sort()
  const key = `${base}|${refs.join()}`
  if (!refs.length || key === settled) return
  const missing = new Set(await photoApi.missing(refs, base))
  const local = new Set((await listPhotos()).map((p) => p.id))

  for (const id of refs.filter((x) => missing.has(x) && local.has(x))) {
    const photo = await getPhoto(id)
    if (photo) await photoApi.upload(id, photo.blob, base)
  }
  const wanted = refs.filter((x) => !missing.has(x) && !local.has(x))
  for (const id of wanted) await savePhotos([{ id, blob: await photoApi.download(id, base) }])
  if (wanted.length) photosChanged()

  // 다른 기기가 아직 안 올린 사진이 있으면 다음에 다시 확인
  if (refs.every((x) => local.has(x) || !missing.has(x))) settled = key
}
