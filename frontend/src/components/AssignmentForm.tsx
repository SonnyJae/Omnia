import { useEffect, useId, useState, type FormEvent } from 'react'
import { STATUS_LABEL, STATUS_ORDER, type AssignmentInput, type AssignmentStatus } from '../api/assignment'
import type { Priority } from '../api/todo'
import { today } from '../lib/date'
import { draftTags, readDraft, saveDraft } from '../lib/draft'
import { useUnsaved } from '../lib/modalGuard'
import { useSubmitOnce } from '../lib/useSubmitOnce'
import { useToday } from '../lib/useToday'
import ChecklistEditor from './ChecklistEditor'
import DateInput from './DateInput'
import MemoEditor from './MemoEditor'
import TagInput from './TagInput'
import { useCompactForm } from './useCompactForm'

interface Props {
  initial?: AssignmentInput
  /** 자동완성용 지시자 목록 */
  requesters: string[]
  submitLabel?: string
  onSubmit: (input: AssignmentInput) => Promise<void> | void
  onCancel?: () => void
  /** 태그 자동완성 */
  allTags?: string[]
  /** 새 업무의 기본 태그 (태그로 걸러 보는 중이면 그 태그) */
  defaultTags?: string[]
}

const empty = (tags: string[] = []): AssignmentInput => ({
  title: '', requester: '', assignedDate: today(), dueDate: null, dueTime: null,
  status: 'RECEIVED', priority: 'MEDIUM', instructions: null, result: null, checklist: [], tags,
})

const DRAFT = 'assignment'
const hasText = (f: AssignmentInput) =>
  Boolean(f.title.trim() || f.instructions?.trim() || f.result?.trim() || f.checklist.length)

/** 쓰다 만 업무가 있으면 이어서 */
function startForm(defaultTags: string[]): AssignmentInput {
  const d = readDraft<AssignmentInput>(DRAFT)
  if (!d) return empty(defaultTags)
  return { ...d.form, assignedDate: d.form.assignedDate === d.day ? today() : d.form.assignedDate, tags: draftTags(d.form.tags, d.baseTags, defaultTags) }
}

export default function AssignmentForm({ initial, requesters, submitLabel = '추가', onSubmit, onCancel, allTags = [], defaultTags = [] }: Props) {
  const [form, setForm] = useState<AssignmentInput>(() =>
    initial ? { ...initial, checklist: initial.checklist ?? [], tags: initial.tags ?? [] } : startForm(defaultTags))
  const [start] = useState(form)
  const [showMore, setShowMore] = useState(Boolean(form.instructions || form.result || form.checklist.length))
  const listId = useId()

  const set = (patch: Partial<AssignmentInput>) => setForm((f) => ({ ...f, ...patch }))
  const { compact, formProps } = useCompactForm(!onCancel, () => !hasText(form))
  const submitOnce = useSubmitOnce()
  useUnsaved(Boolean(onCancel) && JSON.stringify(form) !== JSON.stringify(start))

  // 새 업무: 쓰던 내용 기억
  useEffect(() => {
    if (!onCancel) saveDraft(DRAFT, hasText(form) ? { form, baseTags: defaultTags, day: today() } : null)
  })

  // 켜 둔 채 자정이 지나면 기본 지시일도 새 오늘로
  const day = useToday()
  const [seenDay, setSeenDay] = useState(day)
  if (day !== seenDay) {
    setSeenDay(day)
    if (!onCancel && form.assignedDate === seenDay) set({ assignedDate: day })
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!form.title.trim()) return
    await submitOnce(async () => {
      await onSubmit({
        ...form,
        title: form.title.trim(),
        // 지시자를 비우면 내 일로
        requester: form.requester.trim() || '나',
        dueTime: form.dueDate ? form.dueTime?.slice(0, 5) || null : null,
        instructions: form.instructions?.trim() || null,
        result: form.result?.trim() || null,
        checklist: form.checklist.map((c) => ({ ...c, text: c.text.trim() })).filter((c) => c.text),
      })
      if (onCancel) return
      saveDraft(DRAFT, null)
      setForm(empty(defaultTags))
      setShowMore(false)
    })
  }

  return (
    <form className={`todo-form ${compact ? 'compact' : ''}`} onSubmit={handleSubmit} data-new-item={onCancel ? undefined : ''} {...formProps}>
      <input
        className="title-input"
        placeholder="+ 새 업무 (무엇을)"
        value={form.title}
        onChange={(e) => set({ title: e.target.value })}
        autoFocus={Boolean(onCancel)}
      />
      <div className="form-row">
        <span className="field-label wide">지시자</span>
        <input
          className="grow"
          placeholder="누가 (비우면 나)"
          list={listId}
          value={form.requester}
          onChange={(e) => set({ requester: e.target.value })}
        />
        <datalist id={listId}>
          {requesters.map((r) => <option key={r} value={r} />)}
        </datalist>
        <span className="field-label wide">지시일</span>
        <input type="date" required value={form.assignedDate} onChange={(e) => set({ assignedDate: e.target.value })} />
      </div>
      <div className="form-row">
        <span className="field-label wide">기한</span>
        <DateInput placeholder="기한 (선택)" value={form.dueDate} onChange={(dueDate) => set({ dueDate })} />
        {form.dueDate && (
          <input
            type="time"
            value={form.dueTime?.slice(0, 5) ?? ''}
            onChange={(e) => set({ dueTime: e.target.value || null })}
            aria-label="기한 시각 (선택)"
          />
        )}
        <select value={form.priority} onChange={(e) => set({ priority: e.target.value as Priority })} aria-label="우선순위">
          <option value="HIGH">높음</option>
          <option value="MEDIUM">보통</option>
          <option value="LOW">낮음</option>
        </select>
        <select
          value={form.status}
          onChange={(e) => {
            const status = e.target.value as AssignmentStatus
            set({ status })
            if (status === 'DONE') setShowMore(true) // 완료하면 처리 결과를 적을 수 있게
          }}
          aria-label="상태"
        >
          {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
      </div>
      <TagInput tags={form.tags ?? []} allTags={allTags} onChange={(tags) => set({ tags })} />
      <div className="form-row">
        <button type="button" className="ghost" onClick={() => setShowMore((v) => !v)}>
          {showMore ? '상세 닫기' : `지시 내용·체크리스트·결과${form.checklist.length ? ` (${form.checklist.length})` : ''}`}
        </button>
        <span className="spacer" />
        {onCancel && <button type="button" className="ghost" onClick={onCancel}>취소</button>}
        <button type="submit" className="primary">{submitLabel}</button>
      </div>
      {showMore && (
        <>
          <MemoEditor checklist={false} placeholder="지시 내용 (어떻게 하라고 했는지)" value={form.instructions ?? ''} onChange={(instructions) => set({ instructions })} />
          <ChecklistEditor items={form.checklist} onChange={(checklist) => set({ checklist })} />
          <MemoEditor checklist={false} placeholder="처리 결과 (어떻게 처리했는지)" rows={3} value={form.result ?? ''} onChange={(result) => set({ result })} />
        </>
      )}
    </form>
  )
}
