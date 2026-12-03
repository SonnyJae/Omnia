import { useState, type KeyboardEvent } from 'react'
import type { ChecklistItem } from '../api/assignment'
import { afterPointer } from '../lib/pointer'

interface Props {
  items: ChecklistItem[]
  onChange: (items: ChecklistItem[]) => void
  title?: string
  placeholder?: string
  /** 새 항목 칸에 바로 커서 */
  autoFocus?: boolean
}

/** 업무 폼 안의 체크리스트 편집기: 추가(Enter) · 수정 · 완료 체크 · 삭제 · 순서 이동 */
export default function ChecklistEditor({ items, onChange, title = '체크리스트', placeholder = '세부 단계 추가 (Enter)', autoFocus }: Props) {
  const [draft, setDraft] = useState('')

  const add = () => {
    const text = draft.trim()
    if (!text) return
    onChange([...items, { text, done: false }])
    setDraft('')
  }

  /** 쓰던 항목을 넣은 직후 잠깐 빈 줄을 숨긴다 → 줄 수가 그대로라 누르던 버튼이 밀리지 않음 */
  const [settling, setSettling] = useState(false)
  const onBlur = () => {
    if (!draft.trim()) return
    add()
    setSettling(true)
    afterPointer(() => setSettling(false))
  }

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault() // 폼 제출 대신 항목 추가
      add()
    }
  }

  const update = (i: number, patch: Partial<ChecklistItem>) =>
    onChange(items.map((c, idx) => (idx === i ? { ...c, ...patch } : c)))

  const move = (i: number, delta: number) => {
    const j = i + delta
    if (j < 0 || j >= items.length) return
    const next = [...items]
    ;[next[i], next[j]] = [next[j], next[i]]
    onChange(next)
  }

  return (
    <div className="checklist-editor">
      <div className="memo-heading">{title} {items.length > 0 && `(${items.filter((c) => c.done).length}/${items.length})`}</div>
      {items.map((c, i) => (
        <div key={i} className="check-row">
          <input type="checkbox" checked={c.done} onChange={(e) => update(i, { done: e.target.checked })} aria-label="완료" />
          <input className="grow" value={c.text} onChange={(e) => update(i, { text: e.target.value })} aria-label={`항목 ${i + 1}`} />
          <button type="button" className="ghost small" onClick={() => move(i, -1)} disabled={i === 0} aria-label="위로">↑</button>
          <button type="button" className="ghost small" onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label="아래로">↓</button>
          <button type="button" className="ghost small danger" onClick={() => onChange(items.filter((_, idx) => idx !== i))} aria-label="삭제">×</button>
        </div>
      ))}
      {!settling && (
        <div className="check-row">
          <input
            className="grow"
            placeholder={placeholder}
            autoFocus={autoFocus}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKey}
            onBlur={onBlur}
          />
        </div>
      )}
    </div>
  )
}
