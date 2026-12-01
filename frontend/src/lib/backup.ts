import { exportAll, importAll, type Backup, type ImportResult } from '../db/store'
import { desktop } from './platform'

function backupFileName() {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `omnia-backup-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.json`
}

export interface ExportOutcome {
  data: Backup
  /** 데스크톱 앱: 저장한 경로 (취소하면 null). 웹: 다운로드 폴더로 저장되므로 undefined */
  savedPath?: string | null
}

/** 전체 데이터를 JSON 파일로 저장 (데스크톱: 저장 대화상자, 웹: 다운로드) */
export async function exportToFile(): Promise<ExportOutcome> {
  const data = await exportAll()
  const json = JSON.stringify(data, null, 2)
  const name = backupFileName()

  if (desktop) {
    return { data, savedPath: await desktop.saveFile(name, json) }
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
