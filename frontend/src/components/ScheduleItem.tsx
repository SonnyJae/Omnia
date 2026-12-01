import { useState } from 'react'
import type { Schedule, ScheduleInput } from '../api/schedule'
import { datePart, timePart } from '../lib/date'
import Markdown from './Markdown'
import ScheduleForm from './ScheduleForm'

interface Props {
  schedule: Schedule
  /** 목록을 보고 있는 날짜 (여러 날 일정의 시간 표시 기준) */
  day: string
  onSave: (input: ScheduleInput) => Promise<void>
  onDelete: () => void
}

function timeLabel(s: Schedule, day: string) {
  const startDay = datePart(s.startAt)
  const endDay = datePart(s.endAt)
  const multiDay = startDay !== endDay
  if (s.allDay) {
    return multiDay ? `종일 · ${startDay.slice(5)}~${endDay.slice(5)}` : '종일'
  }
  if (!multiDay) return `${timePart(s.startAt)}~${timePart(s.endAt)}`
  if (day === startDay) return `${timePart(s.startAt)}~`
  if (day === endDay) return `~${timePart(s.endAt)}`
  return '종일'
}

export default function ScheduleItem({ schedule, day, onSave, onDelete }: Props) {
  const [editing, setEditing] = useState(false)
  const [open, setOpen] = useState(false)
  const hasDetail = Boolean(schedule.location || schedule.memo)

  if (editing) {
    return (
      <li className="todo-item editing" data-item-id={schedule.id}>
        <ScheduleForm
          initial={schedule}
          defaultDate={day}
          submitLabel="저장"
          onSubmit={async (input) => {
            await onSave(input)
            setEditing(false)
          }}
          onCancel={() => setEditing(false)}
        />
      </li>
    )
  }

  return (
    <li className="todo-item" data-item-id={schedule.id}>
      <div className="todo-main">
        <span className="time-label">{timeLabel(schedule, day)}</span>
        <span className="todo-title" onClick={() => hasDetail && setOpen((v) => !v)}>
          {schedule.title}
          {hasDetail && <span className="memo-mark" title="장소·메모 있음">📝</span>}
        </span>
        <div className="actions">
          <button className="ghost small" onClick={() => setEditing(true)}>수정</button>
          <button className="ghost small danger" onClick={onDelete}>삭제</button>
        </div>
      </div>
      {open && hasDetail && (
        <div className="memo">
          {schedule.location && <div>📍 {schedule.location}</div>}
          {schedule.memo && <Markdown text={schedule.memo} className="memo-text" />}
        </div>
      )}
    </li>
  )
}
