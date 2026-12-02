import { useEffect, useSyncExternalStore } from 'react'
import { dismissUndo, getUndo, runUndo, subscribeUndo } from '../lib/undo'

const SHOW_MS = 6000

/** 화면 아래 '되돌리기' 안내 (삭제·완료·날짜 이동 직후) */
export default function UndoToast({ run }: { run: (fn: () => Promise<void>) => Promise<void> }) {
  const entry = useSyncExternalStore(subscribeUndo, getUndo)

  useEffect(() => {
    if (!entry) return
    const timer = setTimeout(() => dismissUndo(entry.id), SHOW_MS)
    return () => clearTimeout(timer)
  }, [entry])

  if (!entry) return null
  return (
    <div className="undo-toast" role="status">
      <span className="undo-message">{entry.message}</span>
      <button className="undo-action" onClick={() => run(runUndo)}>되돌리기</button>
      <button className="undo-close" onClick={() => dismissUndo(entry.id)} aria-label="닫기">✕</button>
    </div>
  )
}
