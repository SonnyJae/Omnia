/**
 * 보관함: 완료한 지 N일이 지난 할 일·업무는 목록에서 숨긴다 (검색·캘린더·주간 리뷰에는 그대로).
 * 기기별 설정 (localStorage). 0 = 보관 안 함.
 */
const KEY = 'omnia.archiveDays'
export const DEFAULT_ARCHIVE_DAYS = 7

function load(): number {
  try {
    const v = Number(localStorage.getItem(KEY))
    return localStorage.getItem(KEY) !== null && Number.isFinite(v) ? Math.max(0, Math.min(365, Math.round(v))) : DEFAULT_ARCHIVE_DAYS
  } catch {
    return DEFAULT_ARCHIVE_DAYS
  }
}

let days = load()
const listeners = new Set<() => void>()

export const getArchiveDays = () => days

export function setArchiveDays(n: number) {
  days = Math.max(0, Math.min(365, Math.round(n) || 0))
  try { localStorage.setItem(KEY, String(days)) } catch { /* 무시 */ }
  listeners.forEach((fn) => fn())
}

export function subscribeArchive(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** 완료 항목이 보관 대상인지 (완료 시각, 없으면 마지막 수정 기준) */
export function isArchived(x: { completedAt?: string | null; editedAt: string }, done: boolean, now = Date.now()): boolean {
  if (!done || days === 0) return false
  return now - Date.parse(x.completedAt ?? x.editedAt) > days * 86_400_000
}
