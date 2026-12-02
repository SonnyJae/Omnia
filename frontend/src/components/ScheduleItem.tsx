import { useState, type ReactNode } from 'react'
import type { Schedule, ScheduleOccurrence } from '../api/schedule'
import { datePart, timePart } from '../lib/date'
import { describeRule, normalizeRule } from '../lib/recurrence'
import ItemActions from './ItemActions'

interface Props {
  /** 반복 일정이면 그 회차 (series = 원본) */
  schedule: ScheduleOccurrence
  /** 목록을 보고 있는 날짜 (여러 날 일정의 시간 표시 기준) */
  day: string
  /** 제목을 눌렀을 때: 상세 보기 */
  onOpen: () => void
  /** ⋯ → 수정: 바로 수정 */
  onEdit: () => void
  /** 반복 일정 전체(또는 일반 일정) 삭제 */
  onDelete: () => void
  /** 반복 일정의 이 회차만 삭제 */
  onDeleteOccurrence?: () => void
  /** 다른 날짜로 끌기 손잡이 */
  handle?: ReactNode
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

/** 날짜 패널의 일정 한 줄 — 제목을 누르면 상세 창 */
export default function ScheduleItem({ schedule, day, onOpen, onEdit, onDelete, onDeleteOccurrence, handle, linkCount = 0 }: Props) {
  const [confirming, setConfirming] = useState(false)
  const series = schedule.series
  const rule = normalizeRule(series?.recurrence)

  return (
    <li className="todo-item" data-item-id={schedule.id}>
      <div className="todo-main">
        {handle}
        <span className="time-label">{timeLabel(schedule, day)}</span>
        <button type="button" className="todo-title title-button" onClick={onOpen} title="눌러서 자세히 보기">
          {schedule.title}
          {(schedule.location || schedule.memo || linkCount > 0) && (
            <span className="memo-mark" title={linkCount ? `연결된 메모 ${linkCount}개` : '장소·메모 있음'}>📝{linkCount > 0 ? linkCount : ''}</span>
          )}
          {rule && series && (
            <span className="repeat-mark" title={describeRule(rule, datePart(series.startAt))}>🔁</span>
          )}
        </button>
        {confirming ? (
          <div className="actions">
            <button className="ghost small danger" onClick={() => { setConfirming(false); onDeleteOccurrence?.() }}>이 날만</button>
            <button className="ghost small danger" onClick={() => { setConfirming(false); onDelete() }}>반복 전체</button>
            <button className="ghost small" onClick={() => setConfirming(false)}>취소</button>
          </div>
        ) : (
          <ItemActions onEdit={onEdit} onDelete={() => (rule && onDeleteOccurrence ? setConfirming(true) : onDelete())} />
        )}
      </div>
    </li>
  )
}
