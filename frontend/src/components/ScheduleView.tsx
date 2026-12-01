import { useCallback, useEffect, useMemo, useState } from 'react'
import { scheduleApi, type Schedule } from '../api/schedule'
import { WEEKDAYS, datePart, formatDayTitle, monthGrid, today } from '../lib/date'
import ScheduleForm from './ScheduleForm'
import ScheduleItem from './ScheduleItem'

interface Props {
  run: (fn: () => Promise<void>) => Promise<void>
}

const MAX_CHIPS = 3

/** 해당 날짜에 걸쳐 있는 일정인지 */
const covers = (s: Schedule, day: string) => datePart(s.startAt) <= day && day <= datePart(s.endAt)

export default function ScheduleView({ run }: Props) {
  const [selected, setSelected] = useState(today)
  const [year, setYear] = useState(() => Number(selected.slice(0, 4)))
  const [month, setMonth] = useState(() => Number(selected.slice(5, 7)) - 1)
  const [schedules, setSchedules] = useState<Schedule[]>([])

  const grid = useMemo(() => monthGrid(year, month), [year, month])

  const reload = useCallback(
    () => run(async () => setSchedules(await scheduleApi.list(grid[0], grid[grid.length - 1]))),
    [run, grid],
  )

  useEffect(() => {
    reload()
  }, [reload])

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
            const items = schedules.filter((s) => covers(s, day))
            const outside = Number(day.slice(5, 7)) - 1 !== month
            const cls = [
              'cal-day',
              outside && 'outside',
              day === todayStr && 'today',
              day === selected && 'selected',
              i % 7 === 0 && 'sun',
              i % 7 === 6 && 'sat',
            ].filter(Boolean).join(' ')
            return (
              <button key={day} className={cls} onClick={() => selectDay(day)}>
                <span className="cal-date">{Number(day.slice(8))}</span>
                {items.slice(0, MAX_CHIPS).map((s) => (
                  <span key={s.id} className={`cal-chip ${s.allDay ? 'all-day' : ''}`}>{s.title}</span>
                ))}
                {items.length > MAX_CHIPS && <span className="cal-more">+{items.length - MAX_CHIPS}</span>}
                {items.length > 0 && <span className="cal-dot" />}
              </button>
            )
          })}
        </div>
      </section>

      <section className="day-panel">
        <h2>{formatDayTitle(selected)}</h2>
        <ScheduleForm
          key={selected}
          defaultDate={selected}
          onSubmit={(input) => run(async () => { await scheduleApi.create(input); await reload() })}
        />
        {daySchedules.length === 0 ? (
          <p className="muted empty">이 날은 일정이 없어요.</p>
        ) : (
          <ul className="todo-list">
            {daySchedules.map((s) => (
              <ScheduleItem
                key={s.id}
                schedule={s}
                day={selected}
                onSave={(input) => run(async () => { await scheduleApi.update(s.id, input); await reload() })}
                onDelete={() => run(async () => { await scheduleApi.remove(s.id); await reload() })}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
