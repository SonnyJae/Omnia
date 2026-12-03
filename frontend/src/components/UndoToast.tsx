import { useEffect, useSyncExternalStore } from 'react'
import { dismissUndo, getUndo, runUndo, subscribeUndo } from '../lib/undo'

const SHOW_MS = 6000
/** 글을 쓰는 칸에서는 Ctrl+Z 가 글자 되돌리기 */
const TYPING = 'textarea, select, input:not([type=checkbox]):not([type=radio]):not([type=button])'

/** 화면 아래 '되돌리기' 안내 (삭제·완료·날짜 이동 직후) + Ctrl+Z */
export default function UndoToast({ run }: { run: (fn: () => Promise<void>) => Promise<void> }) {
  const notice = useSyncExternalStore(subscribeUndo, getUndo)

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => dismissUndo(notice), SHOW_MS)
    return () => clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // 한글 자판에서도 되도록 글자가 아니라 키 위치로 판단
      if (e.code !== 'KeyZ' || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.repeat) return
      if ((e.target as Element).closest?.(TYPING) || document.querySelector('.modal form')) return
      e.preventDefault()
      void run(() => runUndo())
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [run])

  if (!notice) return null
  return (
    <div className="undo-toast" role="status">
      <span className="undo-message">{notice.message}</span>
      {notice.entry && (
        <button className="undo-action" onClick={() => run(() => runUndo(notice.entry))}>{notice.again ? '하나 더' : '되돌리기'}</button>
      )}
      <button className="undo-close" onClick={() => dismissUndo(notice)} aria-label="닫기">✕</button>
    </div>
  )
}
