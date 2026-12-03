/**
 * 실행 취소: 저장소(store)가 동작을 한 뒤 되돌리는 방법을 쌓아 두고, Ctrl+Z 나 '되돌리기'로 최근 것부터 되돌린다.
 * 추가·수정처럼 흔한 동작은 조용히 쌓기만 하고(recordUndo), 삭제·완료·이동은 화면 아래에 안내도 띄운다(showUndo).
 * 앱이 켜져 있는 동안만 기억한다.
 */
interface Entry {
  id: number
  message: string
  undo: () => Promise<void>
  /** 관련 항목 id (완전히 삭제하면 기록에서도 뺀다) */
  item?: string
}

export interface UndoNotice {
  message: string
  /** 버튼을 누르면 되돌릴 기록 (없으면 버튼 숨김) */
  entry?: number
  /** 방금 되돌린 뒤 → '하나 더' */
  again?: boolean
}

const LIMIT = 50
let history: Entry[] = []
let notice: UndoNotice | null = null
let seq = 0
let queue: Promise<unknown> = Promise.resolve()
const listeners = new Set<() => void>()

function setNotice(next: UndoNotice | null) {
  notice = next
  listeners.forEach((fn) => fn())
}

export function recordUndo(message: string, undo: () => Promise<void>, item?: string): number {
  const id = ++seq
  history = [...history, { id, message, undo, item }].slice(-LIMIT)
  return id
}

export function showUndo(message: string, undo: () => Promise<void>, item?: string) {
  setNotice({ message, entry: recordUndo(message, undo, item) })
}

/** 안내 닫기 (그 사이 새 안내가 떴으면 그대로) */
export function dismissUndo(shown: UndoNotice) {
  if (notice === shown) setNotice(null)
}

/** 되돌리기: 기록을 지정하지 않으면 가장 최근 것. 연달아 눌러도 하나씩 차례로 */
export function runUndo(id = history.at(-1)?.id): Promise<void> {
  const entry = history.find((e) => e.id === id)
  if (!entry) {
    setNotice({ message: '더 되돌릴 것이 없어요' })
    return Promise.resolve()
  }
  history = history.filter((e) => e !== entry)
  const done = queue.then(entry.undo).then(() => {
    setNotice({ message: `되돌렸어요: ${entry.message}`, entry: history.at(-1)?.id, again: true })
  })
  queue = done.catch(() => {})
  return done
}

/** 완전히 삭제한 항목의 기록 빼기 (생략하면 전부) */
export function forgetUndo(items?: string[]) {
  history = items ? history.filter((e) => !e.item || !items.includes(e.item)) : []
  if (notice?.entry && !history.some((e) => e.id === notice?.entry)) setNotice(null)
}

export const getUndo = () => notice

export function subscribeUndo(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
