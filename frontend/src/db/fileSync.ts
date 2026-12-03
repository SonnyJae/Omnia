// 메모 파일 동기화: 메모에 쓰인 파일 중 서버에 없는 것은 올리고, 이 기기에 없는 것은 받는다
import { fileApi } from '../api/file'
import { getFile, listFiles, saveFiles } from './files'
import { listFileRefs, filesChanged } from './store'

/** 마지막으로 다 맞춘 상태 (메모의 파일이 그대로면 다시 묻지 않음) */
let settled = ''

export async function syncFiles(base: string) {
  const refs = (await listFileRefs()).map((f) => f.id).sort()
  const key = `${base}|${refs.join()}`
  if (!refs.length || key === settled) return
  const missing = new Set(await fileApi.missing(refs, base))
  const local = new Set((await listFiles()).map((p) => p.id))

  for (const id of refs.filter((x) => missing.has(x) && local.has(x))) {
    const file = await getFile(id)
    if (file) await fileApi.upload(id, file.blob, base)
  }
  const wanted = refs.filter((x) => !missing.has(x) && !local.has(x))
  for (const id of wanted) await saveFiles([{ id, blob: await fileApi.download(id, base) }])
  if (wanted.length) filesChanged()

  // 다른 기기가 아직 안 올린 파일이 있으면 다음에 다시 확인
  if (refs.every((x) => local.has(x) || !missing.has(x))) settled = key
}
