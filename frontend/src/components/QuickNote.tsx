import { useState, type KeyboardEvent } from 'react'
import { createNote } from '../db/store'

const DRAFT_KEY = 'omnia.quickNote'
const readDraft = () => {
  try { return localStorage.getItem(DRAFT_KEY) ?? '' } catch { return '' }
}

/** 빠른 메모 창 (데스크톱 전역 단축키). 저장하면 닫히고, 그냥 닫으면 쓰던 내용이 남는다 */
export default function QuickNote() {
  const [text, setText] = useState(readDraft)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const change = (next: string) => {
    setText(next)
    try { localStorage.setItem(DRAFT_KEY, next) } catch { /* 무시 */ }
  }

  const save = async () => {
    const content = text.trim()
    if (!content || busy) return
    setBusy(true)
    try {
      await createNote({ title: null, content, pinned: false, tags: [], links: [] })
      change('')
      window.close()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setBusy(false)
    }
  }

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !e.nativeEvent.isComposing) window.close()
    // 한글을 조합하는 중에도 한 번에 저장되도록 키 위치로 판단
    if ((e.ctrlKey || e.metaKey) && (e.code === 'Enter' || e.code === 'NumpadEnter')) {
      e.preventDefault()
      void save()
    }
  }

  return (
    <form className="quick-note" onKeyDown={onKey} onSubmit={(e) => { e.preventDefault(); void save() }}>
      <textarea autoFocus value={text} onChange={(e) => change(e.target.value)} placeholder="메모를 적어 보세요" aria-label="빠른 메모" />
      {error && <p className="error">{error}</p>}
      <div className="form-row">
        <span className="muted small-text">Ctrl+Enter 저장 · Esc 닫기</span>
        <span className="spacer" />
        <button type="submit" className="primary" disabled={busy || !text.trim()}>저장</button>
      </div>
    </form>
  )
}
