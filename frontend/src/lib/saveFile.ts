// 파일 내려받기 (메모 첨부 파일, 백업 파일)
import { getFile, toBase64 } from '../db/files'
import { isNative } from './platform'

/** 3의 배수라야 나눠 쓴 base64 가 이어진다 */
const CHUNK = 3 * 1024 * 1024

/**
 * 모바일 앱: 앱 임시 폴더에 파일을 만들고 안드로이드 공유 화면을 띄운다
 * (드라이브·파일 앱·카톡 등으로 저장/전송). 안드로이드 WebView 는 <a download> 를 지원하지 않음.
 * 웹 빌드에 포함되지 않도록 필요할 때만 불러온다.
 */
async function shareNative(blob: Blob, name: string): Promise<boolean> {
  const { Filesystem, Directory } = await import('@capacitor/filesystem')
  const { Share } = await import('@capacitor/share')
  const target = { path: name.replace(/[\\/:*?"<>|]/g, '_'), directory: Directory.Cache }
  const { uri } = await Filesystem.writeFile({ ...target, data: await toBase64(blob.slice(0, CHUNK)) })
  for (let i = CHUNK; i < blob.size; i += CHUNK) {
    await Filesystem.appendFile({ ...target, data: await toBase64(blob.slice(i, i + CHUNK)) })
  }
  try {
    await Share.share({ title: name, files: [uri], dialogTitle: '저장 · 보내기' })
    return true
  } catch (e) {
    if (/cancel/i.test(String(e))) return false // 공유 화면에서 취소
    throw e
  }
}

/** @returns 취소했으면 false (모바일 앱만 알 수 있음) */
export async function saveBlob(blob: Blob, name: string): Promise<boolean> {
  if (isNative) return shareNative(blob, name)
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000) // 큰 파일을 다 저장할 때까지
  return true
}

/** 메모 첨부 파일의 원본 저장. 아직 이 기기에 없으면 false */
export async function saveAttachment(id: string, name: string): Promise<boolean> {
  const file = await getFile(id)
  if (!file) return false
  // 예전에 넣은 사진은 이름이 '사진'뿐이라 확장자를 붙인다
  await saveBlob(file.blob, name === '사진' ? '사진.jpg' : name)
  return true
}
