import { DndContext, DragOverlay, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { useCallback, useMemo, useState } from 'react'
import { STATUS_LABEL, STATUS_ORDER, type Assignment } from '../api/assignment'
import type { ScheduleOccurrence } from '../api/schedule'
import type { Todo } from '../api/todo'
import { useLiveQuery } from '../db/hooks'
import {
  createSchedule, deleteSchedule, deleteScheduleOccurrence, listCalendar, moveAssignmentDue, moveSchedule, moveTodoDue,
  listNotes, setAssignmentStatus, toggleTodo,
} from '../db/store'
import { WEEKDAYS, addDays, datePart, formatDayTitle, monthGrid, today } from '../lib/date'
import type { Go } from '../lib/nav'
import { isOverdue } from '../lib/due'
import { holidayName } from '../lib/holidays'
import { useToday } from '../lib/useToday'
import { minutesOf } from '../lib/useWeekDrag'
import { useWeekSpan, weekDays } from '../lib/weekSpan'
import { DragHandle, DraggableChip, DroppableDay, type DragItem } from './CalendarDnd'
import { CalendarAgenda, CalendarWeek } from './CalendarViews'
import type { DetailMode } from './ItemDetail'
import ItemViewer, { type ViewTarget } from './ItemViewer'
import ScheduleForm, { type TimeSlot } from './ScheduleForm'
import ScheduleItem from './ScheduleItem'
import StatusSelect from './StatusSelect'

interface Props {
  run: (fn: () => Promise<void>) => Promise<void>
  go: Go
  /** 처음 선택할 날짜 (검색·오늘 화면에서 이동해 왔을 때) */
  initialDate?: string
  /** 이동해 온 일정: 상세 창을 바로 연다 (반복 일정은 initialDate 의 회차) */
  focusId?: string
}

const MAX_CHIPS = 3

type Mode = 'month' | 'week' | 'list'
const MODES: { key: Mode; label: string }[] = [
  { key: 'month', label: '월' },
  { key: 'week', label: '주' },
  { key: 'list', label: '목록' },
]
const MODE_KEY = 'omnia.calendarMode'
const readMode = (): Mode => {
  try {
    const v = localStorage.getItem(MODE_KEY)
    return v === 'week' || v === 'list' ? v : 'month'
  } catch {
    return 'month'
  }
}
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`

/** 해당 날짜에 걸쳐 있는 일정인지 */
const covers = (s: ScheduleOccurrence, day: string) => datePart(s.startAt) <= day && day <= datePart(s.endAt)

/** 캘린더 칸에 들어가는 항목 하나 (일정 / 업무 기한 / 할 일 마감) */
interface Chip {
  key: string
  className: string
  drag: DragItem
}

/** 반복 일정은 회차마다 같은 id 라서 회차 날짜를 붙여 구분 */
const occKey = (s: ScheduleOccurrence) => (s.occurrence ? `${s.id}:${s.occurrence}` : s.id)

const scheduleDrag = (s: ScheduleOccurrence, day: string): DragItem =>
  ({ kind: 'schedule', id: s.id, occurrence: s.occurrence, fromDay: day, label: s.series ? `🔁 ${s.title}` : s.title })

function chipsFor(day: string, schedules: ScheduleOccurrence[], assignments: Assignment[], todos: Todo[]): Chip[] {
  return [
    ...schedules.filter((s) => covers(s, day)).map((s) => ({
      key: occKey(s),
      className: `cal-chip ${s.allDay ? 'all-day' : ''}`,
      drag: scheduleDrag(s, day),
    })),
    ...assignments.filter((a) => a.dueDate === day).map((a) => ({
      key: a.id,
      drag: { kind: 'assignment' as const, id: a.id, fromDay: day, label: `⏰ ${a.title}` },
      className: `cal-chip task st-${a.status.toLowerCase()} ${isOverdue(a.dueDate, a.status === 'DONE') ? 'overdue' : ''}`,
    })),
    ...todos.filter((t) => t.dueDate === day).map((t) => ({
      key: t.id,
      drag: { kind: 'todo' as const, id: t.id, fromDay: day, label: `${t.done ? '☑' : '☐'} ${t.title}` },
      className: `cal-chip todo ${t.done ? 'done' : ''}`,
    })),
  ]
}

export default function ScheduleView({ run, go, initialDate, focusId }: Props) {
  const [selected, setSelected] = useState(() => initialDate ?? today())
  // 켜 둔 채 자정이 지나면 '오늘'을 보고 있던 화면도 새 오늘로
  const now = useToday()
  const [seenDay, setSeenDay] = useState(now)
  if (now !== seenDay) {
    setSeenDay(now)
    if (selected === seenDay) setSelected(now)
  }
  const [mode, setModeState] = useState<Mode>(readMode)
  const notes = useLiveQuery(listNotes) ?? []
  /** 주 보기에서 누른 시간칸 → 새 일정의 시작 시각 */
  const [slot, setSlot] = useState<TimeSlot | null>(null)
  /** 상세 창 (반복 일정이면 회차 날짜까지) */
  const [viewer, setViewer] = useState<ViewTarget | null>(
    focusId ? { kind: 'schedules', id: focusId, occurrence: initialDate } : null,
  )
  const openSchedule = (s: ScheduleOccurrence, mode: DetailMode = 'view') => setViewer({ kind: 'schedules', id: s.id, occurrence: s.occurrence, mode })
  const setMode = (m: Mode) => {
    setModeState(m)
    try { localStorage.setItem(MODE_KEY, m) } catch { /* 무시 */ }
  }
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
    setSlot(null)
    const [y, m] = day.split('-').map(Number)
    if (y !== year || m - 1 !== month) {
      setYear(y)
      setMonth(m - 1)
    }
  }

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))
  const [dragging, setDragging] = useState<DragItem | null>(null)

  /** 놓은 칸으로 옮기고 그 날짜를 선택 (반복 일정 회차는 그 회차만 따로 떼어 옮김) */
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDragging(null)
    const item = active.data.current as DragItem | undefined
    const to = over ? String(over.id) : null
    if (!item || !to || to === item.fromDay) return
    void run(async () => {
      if (item.kind === 'schedule') await moveSchedule(item.id, item.fromDay, to, item.occurrence)
      else if (item.kind === 'assignment') await moveAssignmentDue(item.id, to)
      else await moveTodoDue(item.id, to)
      selectDay(to)
    })
  }

  /** 주 보기에서 끌어 놓은 날짜·시각으로 (반복 일정은 그 회차만) */
  const moveInWeek = (s: ScheduleOccurrence, day: string, start: number) => void run(async () => {
    await moveSchedule(s.id, datePart(s.startAt), day, s.occurrence, start - minutesOf(s.startAt))
    selectDay(day)
  })

  const span = useWeekSpan()
  const week = weekDays(selected, span)
  const todayStr = today()
  const daySchedules = schedules.filter((s) => covers(s, selected))
  const dayAssignments = assignments.filter((a) => a.dueDate === selected)
  const dayTodos = todos.filter((t) => t.dueDate === selected)

  return (
    <DndContext
      sensors={sensors}
      onDragStart={({ active }) => setDragging((active.data.current as DragItem | undefined) ?? null)}
      onDragEnd={onDragEnd}
      onDragCancel={() => setDragging(null)}
    >
    <div className="schedule-layout">
      <section className="calendar">
        <div className="cal-header">
          {mode === 'month' && (
            <>
              <button className="ghost small" onClick={() => moveMonth(-1)} aria-label="이전 달">‹</button>
              <strong>{year}년 {month + 1}월</strong>
              <button className="ghost small" onClick={() => moveMonth(1)} aria-label="다음 달">›</button>
            </>
          )}
          {mode === 'week' && (
            <>
              <button className="ghost small" onClick={() => selectDay(addDays(selected, -span))} aria-label={span === 7 ? '이전 주' : `${span}일 전`}>‹</button>
              <strong>{md(week[0])} ~ {md(week[span - 1])}</strong>
              <button className="ghost small" onClick={() => selectDay(addDays(selected, span))} aria-label={span === 7 ? '다음 주' : `${span}일 뒤`}>›</button>
            </>
          )}
          {mode === 'list' && (
            <>
              <button className="ghost small" onClick={() => selectDay(addDays(selected, -30))} aria-label="30일 전">‹</button>
              <strong>{md(selected)}부터</strong>
              <button className="ghost small" onClick={() => selectDay(addDays(selected, 30))} aria-label="30일 뒤">›</button>
            </>
          )}
          <span className="spacer" />
          <div className="segmented small" role="radiogroup" aria-label="캘린더 보기">
            {MODES.map((m) => (
              <button key={m.key} role="radio" aria-checked={mode === m.key} className={mode === m.key ? 'active' : ''} onClick={() => setMode(m.key)}>
                {m.label}
              </button>
            ))}
          </div>
          <button className="ghost small" onClick={goToday}>오늘</button>
        </div>
        {mode === 'week' && <CalendarWeek selected={selected} onSelect={selectDay} onOpen={openSchedule} onSlot={(_day, time) => setSlot({ time })} onMove={moveInWeek} />}
        {mode === 'list' && (
          <CalendarAgenda selected={selected} onSelect={selectDay} onOpen={openSchedule} onOpenItem={(kind, id) => setViewer({ kind, id })} />
        )}
        {mode === 'month' && (
        <>
        <div className="cal-grid">
          {WEEKDAYS.map((w, i) => (
            <div key={w} className={`cal-weekday ${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}`}>{w}</div>
          ))}
          {grid.map((day, i) => {
            const chips = chipsFor(day, schedules, assignments, todos)
            const outside = Number(day.slice(5, 7)) - 1 !== month
            const holiday = holidayName(day)
            const cls = [
              'cal-day',
              outside && 'outside',
              day === todayStr && 'today',
              day === selected && 'selected',
              i % 7 === 0 && 'sun',
              holiday && 'holiday',
              i % 7 === 6 && 'sat',
            ].filter(Boolean).join(' ')
            // 모바일: 종류별 점 (일정 / 업무 / 할 일)
            const dots = [
              schedules.some((s) => covers(s, day)) && 'dot-schedule',
              assignments.some((a) => a.dueDate === day && a.status !== 'DONE') && 'dot-task',
              todos.some((t) => t.dueDate === day && !t.done) && 'dot-todo',
            ].filter(Boolean) as string[]
            return (
              <DroppableDay key={day} day={day} className={cls} onClick={() => selectDay(day)}>
                <span className="cal-date">{Number(day.slice(8))}</span>
                {holiday && <span className="cal-holiday" title={holiday}>{holiday}</span>}
                {chips.slice(0, MAX_CHIPS).map((c) => <DraggableChip key={c.key} item={c.drag} className={c.className} />)}
                {chips.length > MAX_CHIPS && <span className="cal-more">+{chips.length - MAX_CHIPS}</span>}
                {dots.length > 0 && (
                  <span className="cal-dots">{dots.map((d) => <span key={d} className={`cal-dot ${d}`} />)}</span>
                )}
              </DroppableDay>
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
        </>
        )}
      </section>

      <section className="day-panel">
        <h2>
          {formatDayTitle(selected)}
          {holidayName(selected) && <span className="holiday-tag">{holidayName(selected)}</span>}
        </h2>
        <ScheduleForm
          defaultDate={selected}
          slot={slot}
          onSubmit={(input) => run(() => createSchedule(input))}
        />

        {daySchedules.length === 0 && dayAssignments.length === 0 && dayTodos.length === 0 && (
          <p className="muted empty">이 날은 일정·기한이 없어요.</p>
        )}

        {daySchedules.length > 0 && (
          <ul className="todo-list">
            {daySchedules.map((s) => (
              <ScheduleItem
                key={occKey(s)}
                schedule={s}
                day={selected}
                onOpen={() => openSchedule(s)}
                onEdit={() => openSchedule(s, 'edit')}
                onDelete={() => run(() => deleteSchedule(s.id))}
                onDeleteOccurrence={s.occurrence ? () => run(() => deleteScheduleOccurrence(s.id, s.occurrence!)) : undefined}
                handle={<DragHandle item={scheduleDrag(s, selected)} />}
                linkCount={notes.filter((n) => n.links?.includes(`schedules:${s.id}`)).length}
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
                    <DragHandle item={{ kind: 'assignment', id: a.id, fromDay: selected, label: `⏰ ${a.title}` }} />
                    <StatusSelect status={a.status} onChange={(status) => run(() => setAssignmentStatus(a.id, status))} />
                    <button type="button" className="todo-title title-button" onClick={() => setViewer({ kind: 'assignments', id: a.id })}>{a.title}</button>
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
                    <DragHandle item={{ kind: 'todo', id: t.id, fromDay: selected, label: `☐ ${t.title}` }} />
                    <input type="checkbox" checked={t.done} onChange={() => run(() => toggleTodo(t.id))} aria-label="완료" />
                    <button type="button" className="todo-title title-button" onClick={() => setViewer({ kind: 'todos', id: t.id })}>{t.title}</button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
    {viewer && (
      <ItemViewer key={`${viewer.id}:${viewer.occurrence ?? ''}`} target={viewer} onClose={() => setViewer(null)} run={run} go={go} />
    )}
    <DragOverlay dropAnimation={null}>
      {dragging && <span className="cal-chip drag-ghost">{dragging.label}</span>}
    </DragOverlay>
    </DndContext>
  )
}
