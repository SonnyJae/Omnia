import { useCallback, useMemo, useState } from 'react'
import { STATUS_LABEL, STATUS_ORDER, type Assignment } from '../api/assignment'
import type { Schedule } from '../api/schedule'
import type { Todo } from '../api/todo'
import { useLiveQuery } from '../db/hooks'
import {
  createSchedule, deleteSchedule, listCalendar, setAssignmentStatus, toggleTodo, updateSchedule,
} from '../db/store'
import { WEEKDAYS, datePart, formatDayTitle, monthGrid, today } from '../lib/date'
import { isOverdue } from '../lib/due'
import ScheduleForm from './ScheduleForm'
import ScheduleItem from './ScheduleItem'
import StatusSelect from './StatusSelect'

interface Props {
  run: (fn: () => Promise<void>) => Promise<void>
  /** 처음 선택할 날짜 (검색·오늘 화면에서 이동해 왔을 때) */
  initialDate?: string
}

const MAX_CHIPS = 3

/** 해당 날짜에 걸쳐 있는 일정인지 */
const covers = (s: Schedule, day: string) => datePart(s.startAt) <= day && day <= datePart(s.endAt)

/** 캘린더 칸에 들어가는 항목 하나 (일정 / 업무 기한 / 할 일 마감) */
interface Chip {
  key: string
  label: string
  className: string
}

function chipsFor(day: string, schedules: Schedule[], assignments: Assignment[], todos: Todo[]): Chip[] {
  return [
    ...schedules.filter((s) => covers(s, day)).map((s) => ({
      key: s.id,
      label: s.title,
      className: `cal-chip ${s.allDay ? 'all-day' : ''}`,
    })),
    ...assignments.filter((a) => a.dueDate === day).map((a) => ({
      key: a.id,
      label: `⏰ ${a.title}`,
      className: `cal-chip task st-${a.status.toLowerCase()} ${isOverdue(a.dueDate, a.status === 'DONE') ? 'overdue' : ''}`,
    })),
    ...todos.filter((t) => t.dueDate === day).map((t) => ({
      key: t.id,
      label: `${t.done ? '☑' : '☐'} ${t.title}`,
      className: `cal-chip todo ${t.done ? 'done' : ''}`,
    })),
  ]
}

export default function ScheduleView({ run, initialDate }: Props) {
  const [selected, setSelected] = useState(() => initialDate ?? today())
  const [year, setYear] = useState(() => Number(selected.slice(0, 4)))
  const [month, setMonth] = useState(() => Number(selected.slice(5, 7)) - 1)

  const grid = useMemo(() => monthGrid(year, month), [year, month])
  const data = useLiveQuery(useCallback(() => listCalendar(grid[0], grid[grid.length - 1]), [grid]))
  const schedules = data?.schedules ?? []
  const assignments = data?.assignments ?? []
  const todos = data?.todos ?? []

  const moveMonth = (delta: number) => {
    const d = new Date(year, month + delta, 1)
    setYear(d.getFullYear())
    setMonth(d.getMonth())
  }

  const goToday = () => selectDay(today())

  function selectDay(day: string) {
    setSelected(day)
    const [y, m] = day.split('-').map(Number)
    if (y !== year || m - 1 !== month) {
      setYear(y)
      setMonth(m - 1)
    }
  }

  const todayStr = today()
  const daySchedules = schedules.filter((s) => covers(s, selected))
  const dayAssignments = assignments.filter((a) => a.dueDate === selected)
  const dayTodos = todos.filter((t) => t.dueDate === selected)

  return (
    <div className="schedule-layout">
      <section className="calendar">
        <div className="cal-header">
          <button className="ghost small" onClick={() => moveMonth(-1)} aria-label="이전 달">‹</button>
          <strong>{year}년 {month + 1}월</strong>
          <button className="ghost small" onClick={() => moveMonth(1)} aria-label="다음 달">›</button>
          <span className="spacer" />
          <button className="ghost small" onClick={goToday}>오늘</button>
        </div>
        <div className="cal-grid">
          {WEEKDAYS.map((w, i) => (
            <div key={w} className={`cal-weekday ${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}`}>{w}</div>
          ))}
          {grid.map((day, i) => {
            const chips = chipsFor(day, schedules, assignments, todos)
            const outside = Number(day.slice(5, 7)) - 1 !== month
            const cls = [
              'cal-day',
              outside && 'outside',
              day === todayStr && 'today',
              day === selected && 'selected',
              i % 7 === 0 && 'sun',
              i % 7 === 6 && 'sat',
            ].filter(Boolean).join(' ')
            // 모바일: 종류별 점 (일정 / 업무 / 할 일)
            const dots = [
              schedules.some((s) => covers(s, day)) && 'dot-schedule',
              assignments.some((a) => a.dueDate === day && a.status !== 'DONE') && 'dot-task',
              todos.some((t) => t.dueDate === day && !t.done) && 'dot-todo',
            ].filter(Boolean) as string[]
            return (
              <button key={day} className={cls} onClick={() => selectDay(day)}>
                <span className="cal-date">{Number(day.slice(8))}</span>
                {chips.slice(0, MAX_CHIPS).map((c) => <span key={c.key} className={c.className}>{c.label}</span>)}
                {chips.length > MAX_CHIPS && <span className="cal-more">+{chips.length - MAX_CHIPS}</span>}
                {dots.length > 0 && (
                  <span className="cal-dots">{dots.map((d) => <span key={d} className={`cal-dot ${d}`} />)}</span>
                )}
              </button>
            )
          })}
        </div>
        <div className="cal-legend">
          <span><i className="lg lg-schedule" />일정</span>
          {STATUS_ORDER.map((s) => (
            <span key={s}><i className={`lg lg-task st-${s.toLowerCase()}`} />업무 {STATUS_LABEL[s]}</span>
          ))}
          <span><i className="lg lg-todo" />할 일 마감</span>
        </div>
      </section>

      <section className="day-panel">
        <h2>{formatDayTitle(selected)}</h2>
        <ScheduleForm
          key={selected}
          defaultDate={selected}
          onSubmit={(input) => run(() => createSchedule(input))}
        />

        {daySchedules.length === 0 && dayAssignments.length === 0 && dayTodos.length === 0 && (
          <p className="muted empty">이 날은 일정·기한이 없어요.</p>
        )}

        {daySchedules.length > 0 && (
          <ul className="todo-list">
            {daySchedules.map((s) => (
              <ScheduleItem
                key={s.id}
                schedule={s}
                day={selected}
                onSave={(input) => run(() => updateSchedule(s.id, input))}
                onDelete={() => run(() => deleteSchedule(s.id))}
              />
            ))}
          </ul>
        )}

        {dayAssignments.length > 0 && (
          <>
            <h3 className="panel-sub">⏰ 업무 기한</h3>
            <ul className="todo-list compact">
              {dayAssignments.map((a) => (
                <li key={a.id} className={`todo-item ${a.status === 'DONE' ? 'done' : ''}`} data-item-id={a.id}>
                  <div className="todo-main">
                    <StatusSelect status={a.status} onChange={(status) => run(() => setAssignmentStatus(a.id, status))} />
                    <span className="todo-title">{a.title}</span>
                    <span className="muted small-text">
                      👤 {a.requester}{a.dueTime ? ` · ${a.dueTime.slice(0, 5)}` : ''}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}

        {dayTodos.length > 0 && (
          <>
            <h3 className="panel-sub">☐ 할 일 마감</h3>
            <ul className="todo-list compact">
              {dayTodos.map((t) => (
                <li key={t.id} className={`todo-item ${t.done ? 'done' : ''}`} data-item-id={t.id}>
                  <div className="todo-main">
                    <input type="checkbox" checked={t.done} onChange={() => run(() => toggleTodo(t.id))} aria-label="완료" />
                    <span className="todo-title">{t.title}</span>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  )
}
