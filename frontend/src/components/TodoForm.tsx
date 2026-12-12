import { useEffect, useState, type FormEvent } from 'react'
import { TODO_STATUS_LABEL, TODO_STATUS_ORDER, type Priority, type TodoInput, type TodoStatus } from '../api/todo'
import { today } from '../lib/date'
import { draftTags, readDraft, saveDraft } from '../lib/draft'
import { useUnsaved } from '../lib/modalGuard'
import { useSubmitOnce } from '../lib/useSubmitOnce'
import { useToday } from '../lib/useToday'
import ChecklistEditor from './ChecklistEditor'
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
const emptyTodo = (tags: string[] = []): TodoInput => ({
  title: '', dueDate: today(), priority: 'MEDIUM', memo: null, recurrence: null, tags,
  dueTime: null, status: null, result: null, checklist: [],
})

const DRAFT = 'todo'
const hasText = (f: TodoInput) => Boolean(f.title.trim() || f.memo?.trim() || f.result?.trim() || f.checklist?.length)

/** 자세히 항목(마감 시각·상태·체크리스트·결과)이 하나라도 있으면 펼쳐서 시작 */
const hasDetails = (f: TodoInput) =>
  Boolean(f.dueTime || (f.status && f.status !== 'TODO') || f.result?.trim() || f.checklist?.length)

/** 쓰다 만 할 일이 있으면 이어서 (어제 쓰던 것의 '오늘'은 오늘로) */
function startForm(defaultTags: string[]): TodoInput {
  const d = readDraft<TodoInput>(DRAFT)
  if (!d) return emptyTodo(defaultTags)
  return { ...d.form, dueDate: d.form.dueDate === d.day ? today() : d.form.dueDate, tags: draftTags(d.form.tags, d.baseTags, defaultTags) }
}

export default function TodoForm({ initial, submitLabel = '추가', onSubmit, onCancel, allTags = [], defaultTags = [] }: Props) {
  const [form, setForm] = useState<TodoInput>(() => initial ?? startForm(defaultTags))
  const [start] = useState(form)
  const [showMemo, setShowMemo] = useState(Boolean(form.memo))
  const [showRepeat, setShowRepeat] = useState(Boolean(form.recurrence))
  const [showTags, setShowTags] = useState(Boolean(initial?.tags?.length))
  const [showDetail, setShowDetail] = useState(hasDetails(form))
  const checklist = form.checklist ?? []
  const { compact, formProps } = useCompactForm(!onCancel, () => !hasText(form))
  const submitOnce = useSubmitOnce()
  useUnsaved(Boolean(onCancel) && JSON.stringify(form) !== JSON.stringify(start))

  // 새 할 일: 쓰던 내용 기억
  useEffect(() => {
    if (!onCancel) saveDraft(DRAFT, hasText(form) ? { form, baseTags: defaultTags, day: today() } : null)
  })

  // 켜 둔 채 자정이 지나면 기본 마감일도 새 오늘로
  const day = useToday()
  const [seenDay, setSeenDay] = useState(day)
  if (day !== seenDay) {
    setSeenDay(day)
    if (!onCancel && form.dueDate === seenDay) setForm({ ...form, dueDate: day })
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!form.title.trim()) return
    await submitOnce(async () => {
      await onSubmit({ ...form, title: form.title.trim(), memo: form.memo?.trim() || null })
      if (onCancel) return
      saveDraft(DRAFT, null)
      setForm(emptyTodo(defaultTags))
      setShowMemo(false)
      setShowRepeat(false)
      setShowTags(false)
      setShowDetail(false)
    })
  }

  return (
    <form className={`todo-form ${compact ? 'compact' : ''}`} onSubmit={handleSubmit} data-new-item={onCancel ? undefined : ''} {...formProps}>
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
        <button type="button" className={`ghost ${hasDetails(form) ? 'on' : ''}`} onClick={() => setShowDetail((v) => !v)}>
          {showDetail ? '자세히 닫기' : `자세히${checklist.length ? ` (${checklist.length})` : ''}`}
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
      {showDetail && (
        <div className="todo-detail-fields">
          <div className="form-row">
            <span className="field-label wide">상태</span>
            <select
              value={form.status ?? 'TODO'}
              onChange={(e) => setForm({ ...form, status: e.target.value as TodoStatus })}
              aria-label="상태"
            >
              {TODO_STATUS_ORDER.map((st) => <option key={st} value={st}>{TODO_STATUS_LABEL[st]}</option>)}
            </select>
            <span className="field-label wide">마감 시각</span>
            {form.dueDate ? (
              <input
                type="time"
                value={form.dueTime?.slice(0, 5) ?? ''}
                onChange={(e) => setForm({ ...form, dueTime: e.target.value || null })}
                aria-label="마감 시각 (선택)"
              />
            ) : (
              <span className="muted small-text">마감일을 정하면 시각도 넣을 수 있어요</span>
            )}
          </div>
          <ChecklistEditor items={checklist} onChange={(checklist) => setForm({ ...form, checklist })} />
          <MemoEditor
            checklist={false}
            placeholder="처리 결과 (어떻게 했는지)"
            rows={3}
            value={form.result ?? ''}
            onChange={(result) => setForm({ ...form, result })}
          />
        </div>
      )}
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
