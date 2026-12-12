// 캘린더 주간 보기(시간대 격자) · 목록 보기(앞으로의 일정). 월간 보기는 ScheduleView 안에 있다.
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { ScheduleOccurrence } from '../api/schedule'
import { useCalendar } from '../db/hooks'
import { WEEKDAYS, addDays, datePart, formatDayTitle, timePart, today } from '../lib/date'
import { holidayName } from '../lib/holidays'
import { minutesOf, useWeekDrag, type WeekDrag } from '../lib/useWeekDrag'
import { useWeekSpan, weekDays } from '../lib/weekSpan'

interface ViewProps {
  selected: string
  onSelect: (day: string) => void
  /** 일정을 눌렀을 때: 상세 보기 */
  onOpen?: (s: ScheduleOccurrence) => void
  /** 목록 보기: 업무·할 일을 눌렀을 때 */
  onOpenItem?: (kind: 'assignments' | 'todos', id: string) => void
  /** 주 보기: 빈 시간칸을 눌렀을 때 ('HH:mm') */
  onSlot?: (day: string, time: string) => void
  /** 주 보기: 일정을 끌어 다른 날짜·시각(분)에 놓았을 때 */
  onMove?: (s: ScheduleOccurrence, day: string, start: number) => void
}

const HOUR_PX = 40
/** 왼쪽 시각 칸 폭 (index.css 의 .week-grid 와 같게) */
const GUTTER_PX = 40
const SCROLL_TO_HOUR = 7
const MIN_EVENT_MIN = 25

const clock = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
/** 누른 높이 → 30분 단위 시각 */
function slotTime(y: number) {
  const half = Math.max(0, Math.min(47, Math.floor((y / HOUR_PX) * 2)))
  return `${String(Math.floor(half / 2)).padStart(2, '0')}:${half % 2 ? '30' : '00'}`
}
const isTimedOneDay = (s: ScheduleOccurrence) => !s.allDay && datePart(s.startAt) === datePart(s.endAt)
const covers = (s: ScheduleOccurrence, day: string) => datePart(s.startAt) <= day && day <= datePart(s.endAt)
const keyOf = (s: ScheduleOccurrence) => `${s.id}:${s.occurrence ?? ''}`

/** 겹치는 일정은 나란히: 각 일정의 칸 번호와 그 묶음의 칸 수 */
function layout(events: ScheduleOccurrence[]) {
  const sorted = [...events].sort((a, b) => a.startAt.localeCompare(b.startAt) || b.endAt.localeCompare(a.endAt))
  const out = new Map<string, { col: number; cols: number }>()
  let cluster: { s: ScheduleOccurrence; col: number }[] = []
  let clusterEnd = -1
  const flush = () => {
    const cols = Math.max(1, ...cluster.map((c) => c.col + 1))
    cluster.forEach((c) => out.set(keyOf(c.s), { col: c.col, cols }))
    cluster = []
  }
  for (const s of sorted) {
    const start = minutesOf(s.startAt)
    const end = Math.max(minutesOf(s.endAt), start + MIN_EVENT_MIN)
    if (cluster.length && start >= clusterEnd) flush()
    const used = new Set(cluster.filter((c) => Math.max(minutesOf(c.s.endAt), minutesOf(c.s.startAt) + MIN_EVENT_MIN) > start).map((c) => c.col))
    let col = 0
    while (used.has(col)) col++
    cluster.push({ s, col })
    clusterEnd = Math.max(clusterEnd, end)
  }
  flush()
  return out
}

/** 주간 보기: 위에는 하루 종일·여러 날 일정과 기한, 아래는 시간대 격자 */
export function CalendarWeek({ selected, onSelect, onOpen, onSlot, onMove }: ViewProps) {
  const days = weekDays(selected, useWeekSpan())
  const data = useCalendar(days[0], days[days.length - 1])
  const scroller = useRef<HTMLDivElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const { drag, begin } = useWeekDrag({ days, hourPx: HOUR_PX, gutterPx: GUTTER_PX, grid, scroller, onMove })
  const todayStr = today()
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = SCROLL_TO_HOUR * HOUR_PX
    const t = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(t)
  }, [])

  const schedules = data?.schedules ?? []
  const nowMin = now.getHours() * 60 + now.getMinutes()

  return (
    <div className="week" style={{ '--days': days.length } as CSSProperties}>
      <div className="week-head">
        <div className="week-gutter" />
        {days.map((d) => {
          const h = holidayName(d)
          const wd = new Date(`${d}T00:00`).getDay()
          return (
            <button
              key={d}
              className={`week-day ${d === selected ? 'selected' : ''} ${d === todayStr ? 'today' : ''} ${wd === 0 || h ? 'sun' : wd === 6 ? 'sat' : ''}`}
              onClick={() => onSelect(d)}
              title={h ?? undefined}
            >
              <span className="week-wd">{WEEKDAYS[wd]}</span>
              <span className="week-date">{Number(d.slice(8))}</span>
            </button>
          )
        })}
      </div>

      <div className="week-allday">
        <div className="week-gutter muted small-text">종일</div>
        {days.map((d) => {
          const h = holidayName(d)
          const items = [
            ...(h ? [{ key: `h:${d}`, label: h, cls: 'holiday' }] : []),
            ...schedules.filter((s) => !isTimedOneDay(s) && covers(s, d)).map((s) => ({ key: keyOf(s), label: `${s.series ? '🔁 ' : ''}${s.title}`, cls: 'all-day' })),
            ...(data?.assignments ?? []).filter((a) => a.dueDate === d).map((a) => ({ key: a.id, label: `⏰ ${a.title}`, cls: `task st-${a.status.toLowerCase()}` })),
            ...(data?.todos ?? []).filter((t) => t.dueDate === d).map((t) => ({ key: t.id, label: `${t.done ? '☑' : '☐'} ${t.title}`, cls: `todo ${t.done ? 'done' : ''}` })),
          ]
          return (
            <div key={d} className={`week-allday-cell ${d === selected ? 'selected' : ''}`} onClick={() => onSelect(d)}>
              {items.slice(0, 4).map((x) => <span key={x.key} className={`cal-chip ${x.cls}`} title={x.label}>{x.label}</span>)}
              {items.length > 4 && <span className="cal-more">+{items.length - 4}</span>}
            </div>
          )
        })}
      </div>

      <div className="week-scroll" ref={scroller}>
        <div className={`week-grid ${drag ? 'moving' : ''}`} ref={grid} style={{ height: 24 * HOUR_PX }}>
          <div className="week-gutter">
            {Array.from({ length: 24 }, (_, h) => (
              <span key={h} className="week-hour" style={{ top: h * HOUR_PX }}>{h === 0 ? '' : `${h}시`}</span>
            ))}
          </div>
          {days.map((d) => {
            const events = schedules.filter((s) => isTimedOneDay(s) && datePart(s.startAt) === d)
            const pos = layout(events)
            return (
              <div key={d} className={`week-col ${d === selected ? 'selected' : ''}`} title="누른 시간에 새 일정" onClick={(e) => {
                onSelect(d)
                onSlot?.(d, slotTime(e.clientY - e.currentTarget.getBoundingClientRect().top))
              }}>
                {Array.from({ length: 24 }, (_, h) => <div key={h} className="week-line" style={{ top: h * HOUR_PX }} />)}
                {d === todayStr && <div className="week-now" style={{ top: (nowMin / 60) * HOUR_PX }} />}
                {events.map((s) => {
                  const p = pos.get(keyOf(s)) ?? { col: 0, cols: 1 }
                  const top = (minutesOf(s.startAt) / 60) * HOUR_PX
                  const height = (Math.max(minutesOf(s.endAt) - minutesOf(s.startAt), MIN_EVENT_MIN) / 60) * HOUR_PX
                  return (
                    <div
                      key={keyOf(s)}
                      className={`week-event ${drag && keyOf(drag.schedule) === keyOf(s) ? 'dragging' : ''}`}
                      role="button"
                      tabIndex={0}
                      onPointerDown={(e) => begin(e, s)}
                      onClick={(e) => { e.stopPropagation(); onSelect(d); onOpen?.(s) }}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); onOpen?.(s) } }}
                      style={{ top, height, left: `${(p.col / p.cols) * 100}%`, width: `${100 / p.cols}%` }}
                      title={`${timePart(s.startAt)}~${timePart(s.endAt)} ${s.title}${s.location ? ` · ${s.location}` : ''}`}
                    >
                      <span className="week-event-time">{timePart(s.startAt)}</span>
                      <span className="week-event-title">{s.series ? '🔁 ' : ''}{s.title}</span>
                    </div>
                  )
                })}
                {drag?.day === d && <WeekDragGhost drag={drag} />}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

/** 끄는 동안 놓일 자리와 새 시각을 보여 준다 */
function WeekDragGhost({ drag: { schedule: s, start } }: { drag: WeekDrag }) {
  const duration = minutesOf(s.endAt) - minutesOf(s.startAt)
  return (
    <div
      className="week-event week-ghost"
      style={{ top: (start / 60) * HOUR_PX, height: (Math.max(duration, MIN_EVENT_MIN) / 60) * HOUR_PX, left: 0, width: '100%' }}
    >
      <span className="week-event-time">{clock(start)}</span>
      <span className="week-event-title">{s.title}</span>
    </div>
  )
}

const AGENDA_DAYS = 60

/** 목록 보기: 선택한 날부터 앞으로의 일정·기한을 날짜별로 (빈 날은 건너뜀) */
export function CalendarAgenda({ selected, onSelect, onOpen, onOpenItem }: ViewProps) {
  const [span, setSpan] = useState(AGENDA_DAYS)
  const to = addDays(selected, span - 1)
  const data = useCalendar(selected, to)
  const todayStr = today()

  if (!data) return <p className="muted">불러오는 중…</p>

  const groups = Array.from({ length: span }, (_, i) => addDays(selected, i))
    .map((day) => ({
      day,
      holiday: holidayName(day),
      schedules: data.schedules.filter((s) => covers(s, day)),
      assignments: data.assignments.filter((a) => a.dueDate === day),
      todos: data.todos.filter((t) => t.dueDate === day),
    }))
    .filter((g) => g.schedules.length + g.assignments.length + g.todos.length > 0)

  const timeOf = (s: ScheduleOccurrence, day: string) => {
    if (s.allDay) return '종일'
    const sd = datePart(s.startAt)
    const ed = datePart(s.endAt)
    if (sd === ed) return `${timePart(s.startAt)}~${timePart(s.endAt)}`
    return day === sd ? `${timePart(s.startAt)}~` : day === ed ? `~${timePart(s.endAt)}` : '종일'
  }

  return (
    <div className="agenda">
      {groups.length === 0 && <p className="muted empty">앞으로 {span}일 동안 일정·기한이 없어요.</p>}
      {groups.map((g) => (
        <section key={g.day} className={`agenda-day ${g.day === todayStr ? 'today' : ''}`}>
          <h3 className="agenda-title" onClick={() => onSelect(g.day)}>
            {formatDayTitle(g.day)}
            {g.day === todayStr && <span className="pill">오늘</span>}
            {g.holiday && <span className="holiday-tag">{g.holiday}</span>}
          </h3>
          <ul className="todo-list compact">
            {g.schedules.map((s) => (
              <li key={keyOf(s)} className="todo-item" onClick={() => { onSelect(g.day); onOpen?.(s) }}>
                <div className="todo-main">
                  <span className="time-label">{timeOf(s, g.day)}</span>
                  <span className="todo-title">{s.series ? '🔁 ' : ''}{s.title}</span>
                  {s.location && <span className="muted small-text">📍 {s.location}</span>}
                </div>
              </li>
            ))}
            {g.assignments.map((a) => (
              <li key={a.id} className={`todo-item ${a.status === 'DONE' ? 'done' : ''}`} onClick={() => { onSelect(g.day); onOpenItem?.('assignments', a.id) }}>
                <div className="todo-main">
                  <span className="time-label">⏰ {a.dueTime ? a.dueTime.slice(0, 5) : '기한'}</span>
                  <span className="todo-title">{a.title}</span>
                  <span className="muted small-text">👤 {a.requester}</span>
                </div>
              </li>
            ))}
            {g.todos.map((t) => (
              <li key={t.id} className={`todo-item ${t.done ? 'done' : ''}`} onClick={() => { onSelect(g.day); onOpenItem?.('todos', t.id) }}>
                <div className="todo-main">
                  <span className="time-label">{t.done ? '☑' : '☐'} 마감</span>
                  <span className="todo-title">{t.title}</span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <div className="form-row">
        <span className="muted small-text">{formatDayTitle(selected)} ~ {formatDayTitle(to)}</span>
        <span className="spacer" />
        <button className="ghost small" onClick={() => setSpan((n) => n + AGENDA_DAYS)}>더 보기 (+{AGENDA_DAYS}일)</button>
      </div>
    </div>
  )
}
