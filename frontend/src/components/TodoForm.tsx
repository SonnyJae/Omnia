import { useState, type FormEvent } from 'react'
import type { Priority, TodoInput } from '../api/todo'

interface Props {
  initial?: TodoInput
  submitLabel?: string
  onSubmit: (input: TodoInput) => Promise<void> | void
  onCancel?: () => void
}

const empty: TodoInput = { title: '', dueDate: null, priority: 'MEDIUM', memo: null }

export default function TodoForm({ initial = empty, submitLabel = '추가', onSubmit, onCancel }: Props) {
  const [form, setForm] = useState<TodoInput>(initial)
  const [showMemo, setShowMemo] = useState(Boolean(initial.memo))

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!form.title.trim()) return
    await onSubmit({ ...form, title: form.title.trim(), memo: form.memo?.trim() || null })
    if (!onCancel) {
      setForm(empty)
      setShowMemo(false)
    }
  }

  return (
    <form className="todo-form" onSubmit={handleSubmit}>
      <input
        className="title-input"
        placeholder="할 일을 입력하세요"
        value={form.title}
        onChange={(e) => setForm({ ...form, title: e.target.value })}
        autoFocus={Boolean(onCancel)}
      />
      <div className="form-row">
        <input
          type="date"
          aria-label="마감일"
          title="마감일"
          value={form.dueDate ?? ''}
          onChange={(e) => setForm({ ...form, dueDate: e.target.value || null })}
        />
        <select
          value={form.priority}
          onChange={(e) => setForm({ ...form, priority: e.target.value as Priority })}
        >
          <option value="HIGH">높음</option>
          <option value="MEDIUM">보통</option>
          <option value="LOW">낮음</option>
        </select>
        <button type="button" className="ghost" onClick={() => setShowMemo((v) => !v)}>
          {showMemo ? '메모 닫기' : '메모'}
        </button>
        <span className="spacer" />
        {onCancel && (
          <button type="button" className="ghost" onClick={onCancel}>
            취소
          </button>
        )}
        <button type="submit" className="primary">
          {submitLabel}
        </button>
      </div>
      {showMemo && (
        <textarea
          placeholder="메모 (마크다운 가능)"
          rows={4}
          value={form.memo ?? ''}
          onChange={(e) => setForm({ ...form, memo: e.target.value })}
        />
      )}
    </form>
  )
}
