import { listFiles, saveFiles } from '../db/files'
import { exportAll, filesChanged, importAll, listFileRefs, type Backup, type ImportResult } from '../db/store'
import { desktop, isNative } from './platform'
import { saveBlob } from './saveFile'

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

/** 전체 데이터를 JSON 파일로 저장 (데스크톱: 저장 대화상자, 모바일 앱: 공유 화면, 웹: 다운로드) */
export async function exportToFile(): Promise<ExportOutcome> {
  const data = await exportAll()
  const json = JSON.stringify(data, null, 2)
  const name = backupFileName()

  if (desktop) {
    return { data, savedPath: await desktop.saveFile(name, json) }
  }
  if (isNative) {
    return { data, savedPath: (await saveBlob(new Blob([json]), name)) ? undefined : null }
  }
  await saveBlob(new Blob([json], { type: 'application/json' }), name)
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
  const result = await importAll(data)

  // 자동 백업은 첨부 파일이 JSON 옆 폴더에 따로 있다 → 거기서 마저 가져온다
  const have = new Set((await listFiles()).map((f) => f.id))
  let missingFiles = 0
  for (const { id } of (await listFileRefs()).filter((f) => !have.has(f.id))) {
    const bytes = await desktop?.readBackupFile?.(file, id)
    if (bytes) await saveFiles([{ id, blob: new Blob([bytes]) }])
    else missingFiles++
  }
  filesChanged()
  return { ...result, missingFiles }
}

export const importMessage = (r: ImportResult) =>
  `불러왔어요: 새 항목 ${r.added}개, 갱신 ${r.updated}개, 건너뜀 ${r.skipped}개`
  + (r.missingFiles ? `. 메모에 넣은 파일 ${r.missingFiles}개는 백업에 없어요. 자동 백업이라면 '첨부 파일' 폴더를 JSON 파일과 같은 곳에 두고 다시 불러오세요.` : '')
