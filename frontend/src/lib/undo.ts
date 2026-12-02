/**
 * 실행 취소: 삭제·완료·날짜 이동 직후 잠깐 '되돌리기'를 보여 준다 (마지막 한 가지만).
 * 저장소(store)가 동작을 한 뒤 되돌리는 방법과 함께 등록하고, 화면(UndoToast)이 보여 준다.
 */
export interface UndoEntry {
  id: number
  message: string
  undo: () => Promise<void>
}

let current: UndoEntry | null = null
let seq = 0
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((fn) => fn())

export function showUndo(message: string, undo: () => Promise<void>) {
  current = { id: ++seq, message, undo }
  emit()
}

export function dismissUndo(id?: number) {
  if (id !== undefined && current?.id !== id) return // 그 사이 새 알림이 떴으면 그대로
  current = null
  emit()
}

/** 되돌리기 실행 (한 번만) */
export async function runUndo() {
  const entry = current
  if (!entry) return
  current = null
  emit()
  await entry.undo()
}

export const getUndo = () => current

export function subscribeUndo(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
