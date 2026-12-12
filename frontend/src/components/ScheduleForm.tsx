import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { Schedule, ScheduleInput } from '../api/schedule'
import { datePart, timePart, today } from '../lib/date'
import { readDraft, saveDraft } from '../lib/draft'
import { useUnsaved } from '../lib/modalGuard'
import { normalizeRule, type Recurrence } from '../lib/recurrence'
import { useSubmitOnce } from '../lib/useSubmitOnce'
import MemoEditor from './MemoEditor'
import RecurrenceEditor from './RecurrenceEditor'
import { useCompactForm } from './useCompactForm'

export interface TimeSlot { time: string }

interface Props {
  /** 반복 일정에서 이 날만 수정 중 (반복 설정 숨김) */
  single?: boolean
  /** 수정 시 기존 일정(반복 일정이면 원본), 추가 시 생략 */
  initial?: Schedule
  /** 추가 시 기본 날짜 */
  defaultDate: string
  /** 추가 시 시작 시각 (주 보기에서 누른 시간칸, 누를 때마다 새 객체) */
  slot?: TimeSlot | null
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

const DRAFT = 'schedule'
const hasText = (f: FormState) => Boolean(f.title.trim() || f.memo.trim() || f.location.trim())

const DEFAULT_MINUTES = 60
const minutesAt = (date: string, time: string) => Date.parse(`${date}T${time}:00Z`) / 60_000

/** 시작을 옮기면 종료도 같은 길이만큼 따라간다 */
function moveStart(f: FormState, startDate: string, startTime: string): FormState {
  const from = minutesAt(f.startDate, f.startTime)
  const to = minutesAt(startDate, startTime)
  const end = minutesAt(f.endDate, f.endTime)
  if (![from, to, end].every(Number.isFinite)) return { ...f, startDate, startTime } // 날짜·시각을 지우는 중
  const next = new Date((to + (end >= from ? end - from : DEFAULT_MINUTES)) * 60_000).toISOString()
  return { ...f, startDate, startTime, endDate: datePart(next), endTime: timePart(next) }
}

export default function ScheduleForm({ single, initial, defaultDate, slot = null, submitLabel = '추가', onSubmit, onCancel }: Props) {
  const [form, setForm] = useState<FormState>(() =>
    (initial ? undefined : readDraft<FormState>(DRAFT)?.form) ?? toState(initial, defaultDate))
  const [start] = useState(form)
  const [showMore, setShowMore] = useState(Boolean(form.location || form.memo))
  const [error, setError] = useState<string | null>(null)

  const set = (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch }))
  const { compact, formProps } = useCompactForm(!onCancel, () => !hasText(form))
  const submitOnce = useSubmitOnce()
  useUnsaved(Boolean(onCancel) && JSON.stringify(form) !== JSON.stringify(start))

  // 새 일정: 쓰던 내용 기억
  useEffect(() => {
    if (!onCancel) saveDraft(DRAFT, hasText(form) ? { form, baseTags: [], day: today() } : null)
  })

  // 달력에서 다른 날짜·시간칸을 고르면 쓰던 내용은 두고 날짜·시각만 바꾼다
  const [seen, setSeen] = useState({ defaultDate, slot })
  if (!onCancel && (seen.defaultDate !== defaultDate || seen.slot !== slot)) {
    setSeen({ defaultDate, slot })
    setForm(moveStart(form, defaultDate, slot?.time ?? form.startTime))
  }
  const titleInput = useRef<HTMLInputElement>(null)
  useEffect(() => {
    // 시간칸을 누르면 바로 제목을 쓸 수 있게 (휴대폰은 키보드가 갑자기 올라오지 않게 그대로)
    if (slot && window.matchMedia('(hover: hover)').matches) titleInput.current?.focus({ preventScroll: true })
  }, [slot])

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
    await submitOnce(async () => {
      await onSubmit({
        title: form.title.trim(),
        allDay: form.allDay,
        startAt,
        endAt,
        location: form.location.trim() || null,
        memo: form.memo.trim() || null,
        recurrence: form.recurrence,
      })
      if (onCancel) return
      saveDraft(DRAFT, null)
      setForm(toState(undefined, defaultDate))
      setShowMore(false)
    })
  }

  return (
    <form className={`todo-form ${compact ? 'compact' : ''}`} onSubmit={handleSubmit} data-new-item={onCancel ? undefined : ''} {...formProps}>
      <input
        ref={titleInput}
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
          onChange={(e) => setForm(moveStart(form, e.target.value, form.startTime))}
        />
        {!form.allDay && (
          <input type="time" required value={form.startTime} onChange={(e) => setForm(moveStart(form, form.startDate, e.target.value))} />
        )}
      </div>
      <div className="form-row">
        <span className="field-label">종료</span>
        <input type="date" required value={form.endDate} min={form.startDate} onChange={(e) => set({ endDate: e.target.value })} />
        {!form.allDay && (
          <input type="time" required value={form.endTime} onChange={(e) => set({ endTime: e.target.value })} />
        )}
      </div>
      {!single && <RecurrenceEditor value={form.recurrence} start={form.startDate} onChange={(recurrence) => set({ recurrence })} />}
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
