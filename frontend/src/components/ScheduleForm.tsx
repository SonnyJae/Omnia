import { useState, type FormEvent } from 'react'
import type { Schedule, ScheduleInput } from '../api/schedule'
import { datePart, timePart } from '../lib/date'
import { normalizeRule, type Recurrence } from '../lib/recurrence'
import MemoEditor from './MemoEditor'
import RecurrenceEditor from './RecurrenceEditor'
import { useCompactForm } from './useCompactForm'

interface Props {
  /** 수정 시 기존 일정(반복 일정이면 원본), 추가 시 생략 */
  initial?: Schedule
  /** 추가 시 기본 날짜 */
  defaultDate: string
  submitLabel?: string
  onSubmit: (input: ScheduleInput) => Promise<void> | void
  onCancel?: () => void
}

interface FormState {
  title: string
  allDay: boolean
  startDate: string
  startTime: string
  endDate: string
  endTime: string
  location: string
  memo: string
  recurrence: Recurrence | null
}

function toState(s: Schedule | undefined, date: string): FormState {
  if (!s) {
    return {
      title: '', allDay: false,
      startDate: date, startTime: '09:00',
      endDate: date, endTime: '10:00',
      location: '', memo: '', recurrence: null,
    }
  }
  return {
    title: s.title,
    allDay: s.allDay,
    startDate: datePart(s.startAt),
    startTime: s.allDay ? '09:00' : timePart(s.startAt),
    endDate: datePart(s.endAt),
    endTime: s.allDay ? '10:00' : timePart(s.endAt),
    location: s.location ?? '',
    memo: s.memo ?? '',
    recurrence: normalizeRule(s.recurrence),
  }
}

export default function ScheduleForm({ initial, defaultDate, submitLabel = '추가', onSubmit, onCancel }: Props) {
  const [form, setForm] = useState<FormState>(() => toState(initial, defaultDate))
  const [showMore, setShowMore] = useState(Boolean(initial?.location || initial?.memo))
  const [error, setError] = useState<string | null>(null)

  const set = (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch }))
  const { compact, formProps } = useCompactForm(!onCancel, () => !form.title.trim())

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!form.title.trim()) return
    const startAt = `${form.startDate}T${form.allDay ? '00:00' : form.startTime}:00`
    const endAt = `${form.endDate}T${form.allDay ? '00:00' : form.endTime}:00`
    if (endAt < startAt) {
      setError('종료가 시작보다 빠릅니다.')
      return
    }
    setError(null)
    await onSubmit({
      title: form.title.trim(),
      allDay: form.allDay,
      startAt,
      endAt,
      location: form.location.trim() || null,
      memo: form.memo.trim() || null,
      recurrence: form.recurrence,
    })
    if (!onCancel) {
      setForm(toState(undefined, defaultDate))
      setShowMore(false)
    }
  }

  return (
    <form className={`todo-form ${compact ? 'compact' : ''}`} onSubmit={handleSubmit} {...formProps}>
      <input
        className="title-input"
        placeholder="+ 새 일정"
        value={form.title}
        onChange={(e) => set({ title: e.target.value })}
        autoFocus={Boolean(onCancel)}
      />
      <div className="form-row">
        <label className="check">
          <input type="checkbox" checked={form.allDay} onChange={(e) => set({ allDay: e.target.checked })} />
          하루 종일
        </label>
      </div>
      <div className="form-row">
        <span className="field-label">시작</span>
        <input
          type="date"
          required
          value={form.startDate}
          onChange={(e) => {
            const startDate = e.target.value
            // 시작일을 종료일 뒤로 옮기면 종료일도 따라간다
            set(startDate > form.endDate ? { startDate, endDate: startDate } : { startDate })
          }}
        />
        {!form.allDay && (
          <input type="time" required value={form.startTime} onChange={(e) => set({ startTime: e.target.value })} />
        )}
      </div>
      <div className="form-row">
        <span className="field-label">종료</span>
        <input type="date" required value={form.endDate} min={form.startDate} onChange={(e) => set({ endDate: e.target.value })} />
        {!form.allDay && (
          <input type="time" required value={form.endTime} onChange={(e) => set({ endTime: e.target.value })} />
        )}
      </div>
      <RecurrenceEditor value={form.recurrence} start={form.startDate} onChange={(recurrence) => set({ recurrence })} />
      {initial?.recurrence && <p className="muted small-text">🔁 반복 일정 전체가 함께 바뀌어요.</p>}
      <div className="form-row">
        <button type="button" className="ghost" onClick={() => setShowMore((v) => !v)}>
          {showMore ? '장소·메모 닫기' : '장소·메모'}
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
      {showMore && (
        <>
          <input placeholder="장소" value={form.location} onChange={(e) => set({ location: e.target.value })} />
          <MemoEditor placeholder="메모 (선택)" value={form.memo} onChange={(memo) => set({ memo })} />
        </>
      )}
      {error && <p className="error">{error}</p>}
    </form>
  )
}
