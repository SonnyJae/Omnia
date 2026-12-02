import { useState, type ReactNode } from 'react'
import type { Assignment } from '../api/assignment'
import type { Schedule } from '../api/schedule'
import type { Todo } from '../api/todo'
import { useLiveQuery } from '../db/hooks'
import { loadToday, setAssignmentStatus, toggleTodo } from '../db/store'
import { addDays, datePart, formatDayTitle, timePart } from '../lib/date'
import { dueLabel, isOverdue } from '../lib/due'
import { holidayName } from '../lib/holidays'
import type { Go } from '../lib/nav'
import StatusSelect from './StatusSelect'
import WelcomeCard from './WelcomeCard'

interface Props {
  run: (fn: () => Promise<void>) => Promise<void>
  go: Go
}

function Section({ title, count, tone, children }: { title: string; count: number; tone?: string; children: ReactNode }) {
  if (count === 0) return null
  return (
    <section className={`today-section ${tone ?? ''}`}>
      <h3 className="panel-sub">{title} <span className="chip-count">{count}</span></h3>
      <ul className="todo-list compact">{children}</ul>
    </section>
  )
}

function scheduleTime(s: Schedule, day: string) {
  if (s.allDay) return '종일'
  const sd = datePart(s.startAt)
  const ed = datePart(s.endAt)
  if (sd === ed) return `${timePart(s.startAt)}~${timePart(s.endAt)}`
  if (day === sd) return `${timePart(s.startAt)}~`
  if (day === ed) return `~${timePart(s.endAt)}`
  return '종일'
}

const WELCOME_KEY = 'omnia.welcomeDismissed'

function readDismissed() {
  try {
    return localStorage.getItem(WELCOME_KEY) === '1'
  } catch {
    return false
  }
}

export default function TodayView({ run, go }: Props) {
  const data = useLiveQuery(loadToday)
  const [welcomeDismissed, setWelcomeDismissed] = useState(readDismissed)
  if (!data) return <p className="muted">불러오는 중…</p>

  if (data.empty && !welcomeDismissed) {
    return (
      <WelcomeCard
        run={run}
        go={go}
        onDismiss={() => {
          try { localStorage.setItem(WELCOME_KEY, '1') } catch { /* 무시 */ }
          setWelcomeDismissed(true)
        }}
      />
    )
  }

  const { today, upcoming } = data
  const overdueCount = data.overdueAssignments.length + data.overdueTodos.length

  const assignmentRow = (a: Assignment) => (
    <li key={a.id} className="todo-item">
      <div className="todo-main">
        <StatusSelect status={a.status} onChange={(status) => run(() => setAssignmentStatus(a.id, status))} />
        <span className="todo-title link" onClick={() => go({ tab: 'assignment', id: a.id })}>{a.title}</span>
        {a.checklist.length > 0 && (
          <span className="badge progress">☑ {a.checklist.filter((c) => c.done).length}/{a.checklist.length}</span>
        )}
        {a.dueDate && (
          <span className={`badge ${isOverdue(a.dueDate, false) ? 'overdue' : ''}`}>⏰ {dueLabel(a.dueDate, a.dueTime)}</span>
        )}
      </div>
      <div className="assignment-meta"><span>👤 {a.requester}</span></div>
    </li>
  )

  const todoRow = (t: Todo) => (
    <li key={t.id} className="todo-item">
      <div className="todo-main">
        <input type="checkbox" checked={t.done} onChange={() => run(() => toggleTodo(t.id))} aria-label="완료" />
        <span className={`priority p-${t.priority.toLowerCase()}`} />
        <span className="todo-title link" onClick={() => go({ tab: 'todo', id: t.id })}>{t.title}</span>
        {t.dueDate && <span className={`badge ${isOverdue(t.dueDate, t.done) ? 'overdue' : ''}`}>{dueLabel(t.dueDate)}</span>}
      </div>
    </li>
  )

  // 다가오는 7일: 날짜별로 묶기
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i + 1))
  const upcomingDays = days
    .map((day) => ({
      day,
      schedules: upcoming.schedules.filter((s) => datePart(s.startAt) <= day && day <= datePart(s.endAt)),
      assignments: upcoming.assignments.filter((a) => a.dueDate === day),
      todos: upcoming.todos.filter((t) => t.dueDate === day),
    }))
    .filter((d) => d.schedules.length + d.assignments.length + d.todos.length > 0)

  const nothingToday = overdueCount + data.schedules.length + data.dueAssignments.length + data.dueTodos.length === 0

  return (
    <div className="today">
      <div className="form-row">
        <h2 className="today-title">
          {formatDayTitle(today)}
          {holidayName(today) && <span className="holiday-tag">{holidayName(today)}</span>}
        </h2>
        <span className="spacer" />
        <button className="ghost small" onClick={() => go({ tab: 'review' })}>📋 주간 리뷰</button>
      </div>
      <div className="today-summary">
        {overdueCount > 0 && <span className="pill danger">기한 지남 {overdueCount}</span>}
        <span className="pill">오늘 일정 {data.schedules.length}</span>
        <span className="pill">오늘 기한 {data.dueAssignments.length + data.dueTodos.length}</span>
        <span className="pill">진행중 업무 {data.inProgress.length + data.dueAssignments.filter((a) => a.status === 'IN_PROGRESS').length}</span>
      </div>

      {nothingToday && <p className="muted empty">오늘은 일정도 기한도 없어요 🎉</p>}

      <Section title="⚠ 기한 지남" count={overdueCount} tone="danger">
        {data.overdueAssignments.map(assignmentRow)}
        {data.overdueTodos.map(todoRow)}
      </Section>

      <Section title="📅 오늘 일정" count={data.schedules.length}>
        {data.schedules.map((s) => (
          <li key={`${s.id}:${s.occurrence ?? ''}`} className="todo-item">
            <div className="todo-main">
              <span className="time-label">{scheduleTime(s, today)}</span>
              <span className="todo-title link" onClick={() => go({ tab: 'schedule', date: today, id: s.id })}>{s.title}</span>
              {s.location && <span className="muted small-text">📍 {s.location}</span>}
            </div>
          </li>
        ))}
      </Section>

      <Section title="⏰ 오늘 기한 업무" count={data.dueAssignments.length}>
        {data.dueAssignments.map(assignmentRow)}
      </Section>

      <Section title="☐ 오늘 마감 할 일" count={data.dueTodos.length}>
        {data.dueTodos.map(todoRow)}
      </Section>

      <Section title="▶ 진행 중인 업무" count={data.inProgress.length}>
        {data.inProgress.map(assignmentRow)}
      </Section>

      {upcomingDays.length > 0 && (
        <section className="today-section">
          <h3 className="panel-sub">🗓 다가오는 7일</h3>
          <div className="upcoming">
            {upcomingDays.map((d) => (
              <button key={d.day} className="upcoming-day" onClick={() => go({ tab: 'schedule', date: d.day })}>
                <span className="upcoming-date">{formatDayTitle(d.day)}</span>
                <span className="upcoming-items">
                  {d.schedules.map((s) => (
                    <span key={`${s.id}:${s.occurrence ?? ''}`} className="cal-chip">{s.series ? '🔁 ' : ''}{s.title}</span>
                  ))}
                  {d.assignments.map((a) => (
                    <span key={a.id} className={`cal-chip task st-${a.status.toLowerCase()}`}>⏰ {a.title}</span>
                  ))}
                  {d.todos.map((t) => <span key={t.id} className="cal-chip todo">☐ {t.title}</span>)}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {data.pinnedNotes.length > 0 && (
        <section className="today-section">
          <h3 className="panel-sub">📌 고정 메모</h3>
          <div className="chips">
            {data.pinnedNotes.map((n) => (
              <button key={n.id} className="chip" onClick={() => go({ tab: 'note', id: n.id })}>
                {n.title || (n.content ?? '').split('\n')[0].replace(/^#+\s*/, '').slice(0, 30) || '(빈 메모)'}
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
