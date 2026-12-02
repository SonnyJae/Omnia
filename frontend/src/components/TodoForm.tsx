import { useState, type FormEvent } from 'react'
import type { Priority, TodoInput } from '../api/todo'
import { today } from '../lib/date'
import DateInput from './DateInput'
import MemoEditor from './MemoEditor'
import RecurrenceEditor from './RecurrenceEditor'
import TagInput from './TagInput'
import { useCompactForm } from './useCompactForm'

interface Props {
  initial?: TodoInput
  submitLabel?: string
  onSubmit: (input: TodoInput) => Promise<void> | void
  onCancel?: () => void
  /** 태그 자동완성 */
  allTags?: string[]
  /** 새 할 일의 기본 태그 (태그로 걸러 보는 중이면 그 태그) */
  defaultTags?: string[]
}

/** 새 할 일: 마감일은 오늘로 미리 채움 (✕ 로 비우면 마감일 없음) */
const emptyTodo = (tags: string[] = []): TodoInput => ({ title: '', dueDate: today(), priority: 'MEDIUM', memo: null, recurrence: null, tags })

export default function TodoForm({ initial, submitLabel = '추가', onSubmit, onCancel, allTags = [], defaultTags = [] }: Props) {
  const [form, setForm] = useState<TodoInput>(() => initial ?? emptyTodo(defaultTags))
  const [showMemo, setShowMemo] = useState(Boolean(initial?.memo))
  const [showRepeat, setShowRepeat] = useState(Boolean(initial?.recurrence))
  const [showTags, setShowTags] = useState(Boolean(initial?.tags?.length))
  const { compact, formProps } = useCompactForm(!onCancel, () => !form.title.trim())

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!form.title.trim()) return
    await onSubmit({ ...form, title: form.title.trim(), memo: form.memo?.trim() || null })
    if (!onCancel) {
      setForm(emptyTodo(defaultTags))
      setShowMemo(false)
      setShowRepeat(false)
      setShowTags(false)
    }
  }

  return (
    <form className={`todo-form ${compact ? 'compact' : ''}`} onSubmit={handleSubmit} {...formProps}>
      <input
        className="title-input"
        placeholder="+ 새 할 일"
        value={form.title}
        onChange={(e) => setForm({ ...form, title: e.target.value })}
        autoFocus={Boolean(onCancel)}
      />
      <div className="form-row">
        <DateInput
          placeholder="마감일 없음"
          value={form.dueDate}
          // 마감일을 지우면 반복도 해제 (반복은 마감일 기준)
          onChange={(dueDate) => setForm({ ...form, dueDate, recurrence: dueDate ? form.recurrence : null })}
        />
        <select
          value={form.priority}
          onChange={(e) => setForm({ ...form, priority: e.target.value as Priority })}
        >
          <option value="HIGH">높음</option>
          <option value="MEDIUM">보통</option>
          <option value="LOW">낮음</option>
        </select>
        <button type="button" className={`ghost ${form.recurrence ? 'on' : ''}`} onClick={() => setShowRepeat((v) => !v)}>
          {form.recurrence ? '🔁 반복' : '반복'}
        </button>
        <button type="button" className={`ghost ${form.tags?.length ? 'on' : ''}`} onClick={() => setShowTags((v) => !v)}>
          {form.tags?.length ? `#태그 ${form.tags.length}` : '태그'}
        </button>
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
      {showRepeat && (
        <RecurrenceEditor
          value={form.recurrence}
          start={form.dueDate ?? today()}
          // 마감일 없이 반복을 켜면 오늘을 마감일로
          onChange={(recurrence) => setForm({ ...form, recurrence, dueDate: recurrence && !form.dueDate ? today() : form.dueDate })}
        />
      )}
      {showTags && <TagInput tags={form.tags ?? []} allTags={allTags} onChange={(tags) => setForm({ ...form, tags })} />}
      {showMemo && (
        <MemoEditor
          placeholder="메모 (선택)"
          value={form.memo ?? ''}
          onChange={(memo) => setForm({ ...form, memo })}
        />
      )}
    </form>
  )
}
