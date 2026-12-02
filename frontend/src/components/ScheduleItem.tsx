import { useState, type ReactNode } from 'react'
import type { Schedule, ScheduleInput, ScheduleOccurrence } from '../api/schedule'
import { datePart, timePart } from '../lib/date'
import { describeRule, normalizeRule } from '../lib/recurrence'
import ItemActions from './ItemActions'
import Markdown from './Markdown'
import { toggleMemoTask } from '../db/store'
import ScheduleForm from './ScheduleForm'

interface Props {
  /** 반복 일정이면 그 회차 (series = 원본) */
  schedule: ScheduleOccurrence
  /** 목록을 보고 있는 날짜 (여러 날 일정의 시간 표시 기준) */
  day: string
  onSave: (input: ScheduleInput) => Promise<void>
  /** 반복 일정 전체(또는 일반 일정) 삭제 */
  onDelete: () => void
  /** 반복 일정의 이 회차만 삭제 */
  onDeleteOccurrence?: () => void
  /** 다른 날짜로 끌기 손잡이 */
  handle?: ReactNode
  /** 상세 맨 아래: 연결된 메모 (LinkedNotes) */
  links?: ReactNode
  linkCount?: number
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

export default function ScheduleItem({ schedule, day, onSave, onDelete, onDeleteOccurrence, handle, links, linkCount = 0 }: Props) {
  const [editing, setEditing] = useState(false)
  const [open, setOpen] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const series = schedule.series
  const rule = normalizeRule(series?.recurrence)
  const hasDetail = Boolean(schedule.location || schedule.memo || links)

  if (editing) {
    return (
      <li className="todo-item editing" data-item-id={schedule.id}>
        <ScheduleForm
          initial={series ?? schedule}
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
        {handle}
        <span className="time-label">{timeLabel(schedule, day)}</span>
        <span className="todo-title" onClick={() => hasDetail && setOpen((v) => !v)}>
          {schedule.title}
          {(schedule.location || schedule.memo || linkCount > 0) && (
            <span className="memo-mark" title={linkCount ? `연결된 메모 ${linkCount}개` : '장소·메모 있음'}>📝{linkCount > 0 ? linkCount : ''}</span>
          )}
          {rule && series && (
            <span className="repeat-mark" title={describeRule(rule, datePart(series.startAt))}>🔁</span>
          )}
        </span>
        {confirming ? (
          <div className="actions">
            <button className="ghost small danger" onClick={() => { setConfirming(false); onDeleteOccurrence?.() }}>이 날만</button>
            <button className="ghost small danger" onClick={() => { setConfirming(false); onDelete() }}>반복 전체</button>
            <button className="ghost small" onClick={() => setConfirming(false)}>취소</button>
          </div>
        ) : (
          <ItemActions onEdit={() => setEditing(true)} onDelete={() => (rule && onDeleteOccurrence ? setConfirming(true) : onDelete())} />
        )}
      </div>
      {open && hasDetail && (
        <div className="memo">
          {rule && series && <div>🔁 {describeRule(rule, datePart(series.startAt))}</div>}
          {schedule.location && <div>📍 {schedule.location}</div>}
          {schedule.memo && (
            <Markdown text={schedule.memo} className="memo-text" onToggleTask={(i) => void toggleMemoTask('schedules', schedule.id, 'memo', i)} />
          )}
          {links}
        </div>
      )}
    </li>
  )
}
