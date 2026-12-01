import { exportAll, importAll, type Backup, type ImportResult } from '../db/store'
import { desktop, isNative } from './platform'

function backupFileName() {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `omnia-backup-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.json`
}

export interface ExportOutcome {
  data: Backup
  /** 데스크톱 앱: 저장한 경로 (취소하면 null). 웹·모바일 앱: undefined (모바일 앱은 공유 화면에서 취소하면 null) */
  savedPath?: string | null
}

/**
 * 모바일 앱: 앱 임시 폴더에 파일을 만들고 안드로이드 공유 화면을 띄운다
 * (드라이브·파일 앱·카톡 등으로 저장/전송). 안드로이드 WebView 는 <a download> 를 지원하지 않음.
 * 웹 빌드에 포함되지 않도록 필요할 때만 불러온다.
 */
async function shareFileNative(name: string, json: string): Promise<boolean> {
  const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem')
  const { Share } = await import('@capacitor/share')
  const { uri } = await Filesystem.writeFile({ path: name, data: json, directory: Directory.Cache, encoding: Encoding.UTF8 })
  try {
    await Share.share({ title: 'Omnia 백업', files: [uri], dialogTitle: '백업 파일 저장 · 보내기' })
    return true
  } catch (e) {
    if (/cancel/i.test(String(e))) return false // 공유 화면에서 취소
    throw e
  }
}

/** 전체 데이터를 JSON 파일로 저장 (데스크톱: 저장 대화상자, 모바일 앱: 공유 화면, 웹: 다운로드) */
export async function exportToFile(): Promise<ExportOutcome> {
  const data = await exportAll()
  const json = JSON.stringify(data, null, 2)
  const name = backupFileName()

  if (desktop) {
    return { data, savedPath: await desktop.saveFile(name, json) }
  }
  if (isNative) {
    return { data, savedPath: (await shareFileNative(name, json)) ? undefined : null }
  }
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
  return { data }
}

/** 선택한 JSON 파일을 읽어 합치기 (마지막 수정 우선) */
export async function importFromFile(file: File): Promise<ImportResult> {
  let data: unknown
  try {
    data = JSON.parse(await file.text())
  } catch {
    throw new Error('JSON 파일을 읽을 수 없습니다.')
  }
  return importAll(data)
}

export const importMessage = (r: ImportResult) =>
  `불러왔어요: 새 항목 ${r.added}개, 갱신 ${r.updated}개, 건너뜀 ${r.skipped}개`
