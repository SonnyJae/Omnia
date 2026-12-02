import { useCallback, useState, type ReactNode } from 'react'
import { STATUS_LABEL, type Assignment } from '../api/assignment'
import type { Todo } from '../api/todo'
import { useLiveQuery } from '../db/hooks'
import { createNote, loadWeek, type WeekData } from '../db/store'
import { WEEKDAYS, addDays, datePart, localDate, today, weekStart } from '../lib/date'
import type { Go } from '../lib/nav'

interface Props {
  run: (fn: () => Promise<void>) => Promise<void>
  go: Go
}

/** 'MM-DD (요일)' */
function dayLabel(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  return `${m}/${d}(${WEEKDAYS[new Date(y, m - 1, d).getDay()]})`
}

const shortDate = (date: string) => {
  const [, m, d] = date.split('-').map(Number)
  return `${m}/${d}`
}

function Block({ title, count, tone, children }: { title: string; count: number; tone?: string; children: ReactNode }) {
  return (
    <section className={`today-section ${tone ?? ''}`}>
      <h3 className="panel-sub">{title} <span className="chip-count">{count}</span></h3>
      {count === 0 ? <p className="muted small-text review-empty">없음</p> : <ul className="todo-list compact">{children}</ul>}
    </section>
  )
}

/** 리뷰 내용을 메모(마크다운)로 — 회고를 덧붙여 기록으로 남기기 */
function toMarkdown(w: WeekData): string {
  const lines: string[] = []
  const done = w.doneAssignments.length + w.doneTodos.length
  lines.push(`## 한 일 (${done})`)
  w.doneAssignments.forEach((a) => lines.push(`- [x] ${a.title} — 업무 · ${a.requester}`))
  w.doneTodos.forEach((t) => lines.push(`- [x] ${t.title}`))
  if (done === 0) lines.push('- 없음')

  const late = [...w.overdueAssignments.map((a) => `- ${a.title} — 업무 · 기한 ${shortDate(a.dueDate!)}`),
    ...w.overdueTodos.map((t) => `- ${t.title} — 기한 ${shortDate(t.dueDate!)}`)]
  if (late.length) lines.push('', `## 밀린 일 (${late.length})`, ...late)

  if (w.inProgress.length + w.onHold.length) {
    lines.push('', '## 진행 중 업무')
    w.inProgress.forEach((a) => lines.push(`- ${a.title} — ${a.requester}`))
    w.onHold.forEach((a) => lines.push(`- (보류) ${a.title} — ${a.requester}`))
  }

  const nextItems = [
    ...w.next.schedules.map((s) => `- ${dayLabel(datePart(s.startAt))} ${s.title}`),
    ...w.next.assignments.map((a) => `- ${dayLabel(a.dueDate!)} ⏰ ${a.title}`),
    ...w.next.todos.map((t) => `- ${dayLabel(t.dueDate!)} ☐ ${t.title}`),
  ].sort()
  if (nextItems.length) lines.push('', '## 다음 주', ...nextItems)

  lines.push('', '## 회고', '- 잘한 점: ', '- 아쉬운 점: ', '- 다음 주에 할 것: ')
  return lines.join('\n')
}

export default function ReviewView({ run, go }: Props) {
  const [anchor, setAnchor] = useState(() => weekStart(today()))
  const data = useLiveQuery(useCallback(() => loadWeek(anchor), [anchor]))
  const [saved, setSaved] = useState(false)

  if (!data) return <p className="muted">불러오는 중…</p>
  const w = data

  const move = (weeks: number) => {
    setAnchor(addDays(anchor, weeks * 7))
    setSaved(false)
  }

  const saveNote = () => run(async () => {
    await createNote({
      title: `주간 리뷰 ${shortDate(w.start)}~${shortDate(w.end)}`,
      content: toMarkdown(w),
      pinned: false,
      tags: ['주간리뷰'],
    })
    setSaved(true)
  })

  const assignmentRow = (a: Assignment, extra?: ReactNode) => (
    <li key={a.id} className="todo-item">
      <div className="todo-main">
        <span className="badge">{STATUS_LABEL[a.status]}</span>
        <span className="todo-title link" onClick={() => go({ tab: 'assignment', id: a.id })}>{a.title}</span>
        {extra}
      </div>
      <div className="assignment-meta"><span>👤 {a.requester}</span></div>
    </li>
  )

  const todoRow = (t: Todo, extra?: ReactNode) => (
    <li key={t.id} className={`todo-item ${t.done ? 'done' : ''}`}>
      <div className="todo-main">
        <span className={`priority p-${t.priority.toLowerCase()}`} />
        <span className="todo-title link" onClick={() => go({ tab: 'todo', id: t.id })}>{t.title}</span>
        {extra}
      </div>
    </li>
  )

  const doneOn = (x: { completedAt?: string | null; editedAt: string }) =>
    <span className="muted small-text">{dayLabel(localDate(x.completedAt ?? x.editedAt))}</span>

  const doneCount = w.doneAssignments.length + w.doneTodos.length
  const lateCount = w.overdueAssignments.length + w.overdueTodos.length
  const nextCount = w.next.schedules.length + w.next.assignments.length + w.next.todos.length

  return (
    <div className="today review">
      <div className="cal-header">
        <button className="ghost small" onClick={() => move(-1)} aria-label="지난 주">‹</button>
        <h2 className="today-title">{shortDate(w.start)} ~ {shortDate(w.end)} 주간 리뷰</h2>
        <button className="ghost small" onClick={() => move(1)} aria-label="다음 주">›</button>
        <span className="spacer" />
        {!w.isCurrent && <button className="ghost small" onClick={() => { setAnchor(weekStart(today())); setSaved(false) }}>이번 주</button>}
      </div>

      <div className="today-summary">
        <span className="pill">완료 {doneCount}</span>
        {lateCount > 0 && <span className="pill danger">밀림 {lateCount}</span>}
        <span className="pill">새 업무 {w.newAssignments.length}</span>
        <span className="pill">일정 {w.schedules.length}</span>
        <span className="pill">메모 {w.notes.length}</span>
      </div>

      <Block title="✅ 한 일" count={doneCount}>
        {w.doneAssignments.map((a) => assignmentRow(a, doneOn(a)))}
        {w.doneTodos.map((t) => todoRow(t, doneOn(t)))}
      </Block>

      {lateCount > 0 && (
        <Block title="⚠️ 밀린 일" count={lateCount} tone="danger">
          {w.overdueAssignments.map((a) => assignmentRow(a, <span className="badge overdue">⏰ {shortDate(a.dueDate!)}</span>))}
          {w.overdueTodos.map((t) => todoRow(t, <span className="badge overdue">{shortDate(t.dueDate!)}</span>))}
        </Block>
      )}

      <Block title="🔄 진행 중 업무" count={w.inProgress.length + w.onHold.length}>
        {w.inProgress.map((a) => assignmentRow(a))}
        {w.onHold.map((a) => assignmentRow(a))}
      </Block>

      {w.newAssignments.length > 0 && (
        <Block title="📥 이번 주 받은 업무" count={w.newAssignments.length}>
          {w.newAssignments.map((a) => assignmentRow(a, <span className="muted small-text">{dayLabel(a.assignedDate)}</span>))}
        </Block>
      )}

      <Block title="📅 다음 주" count={nextCount}>
        {w.next.schedules.map((s) => (
          <li key={`${s.id}:${s.occurrence ?? ''}`} className="todo-item">
            <div className="todo-main">
              <span className="time-label">{dayLabel(datePart(s.startAt))}</span>
              <span className="todo-title link" onClick={() => go({ tab: 'schedule', date: datePart(s.startAt) })}>
                {s.series ? '🔁 ' : ''}{s.title}
              </span>
            </div>
          </li>
        ))}
        {w.next.assignments.map((a) => assignmentRow(a, <span className="badge">⏰ {dayLabel(a.dueDate!)}</span>))}
        {w.next.todos.map((t) => todoRow(t, <span className="badge">{dayLabel(t.dueDate!)}</span>))}
      </Block>

      <div className="form-row review-actions">
        <span className="muted small-text">회고를 덧붙여 기록으로 남겨 보세요.</span>
        <span className="spacer" />
        {saved ? (
          <button className="ghost" onClick={() => go({ tab: 'note' })}>저장됨 · 메모 보기 →</button>
        ) : (
          <button className="primary" onClick={saveNote}>📝 메모로 저장</button>
        )}
      </div>
    </div>
  )
}
