// 알림 목록 계산 (기기 데이터 + 알림 설정 → 언제 무엇을 알릴지). 실제로 띄우는 건 notifier.
import { listAssignments, listCalendar, listTodos } from '../db/store'
import { addDays, datePart, timePart, ymd } from './date'
import type { NavTarget } from './nav'
import type { NotifySettings } from './notifySettings'

export interface Reminder {
  /** 같은 알림을 두 번 보내지 않기 위한 고유 키 */
  key: string
  /** 알릴 시각 (ms) */
  at: number
  title: string
  /** 미뤘다가 다시 알릴 때의 제목 ('10분 후'가 틀린 말이 되므로) */
  laterTitle?: string
  body: string
  /** 눌렀을 때 이동할 화면 */
  target: NavTarget
}

/** 'YYYY-MM-DD' + 'HH:mm' → 이 기기 시간대 기준 ms */
export function localTime(day: string, hhmm: string): number {
  const [y, m, d] = day.split('-').map(Number)
  const [h, min] = hhmm.split(':').map(Number)
  return new Date(y, m - 1, d, h, min).getTime()
}

export const summaryKey = (day: string) => `sum:${day}`

const MAX_LINES = 4
const list = (lines: string[]) =>
  lines.length > MAX_LINES ? [...lines.slice(0, MAX_LINES), `외 ${lines.length - MAX_LINES}개`].join('\n') : lines.join('\n')

/** from~to(ms) 사이에 알릴 것들 (시각 순) */
export async function computeReminders(s: NotifySettings, from: number, to: number): Promise<Reminder[]> {
  if (!s.enabled) return []
  const fromDay = ymd(new Date(from))
  const toDay = ymd(new Date(to))
  const [cal, assignments, todos] = await Promise.all([
    // 요약에 '밀린 일'을 세려면 과거 기한도 필요 → 업무·할 일은 전체 목록에서
    listCalendar(fromDay, addDays(toDay, 1)), listAssignments(), listTodos(),
  ])
  const openAssignments = assignments.filter((a) => a.status !== 'DONE')
  const openTodos = todos.filter((t) => !t.done)
  const out: Reminder[] = []
  const push = (r: Reminder) => { if (r.at >= from && r.at < to) out.push(r) }

  for (let day = fromDay; day <= toDay; day = addDays(day, 1)) {
    const daySchedules = cal.schedules.filter((x) => datePart(x.startAt) <= day && day <= datePart(x.endAt))
    const dueA = openAssignments.filter((a) => a.dueDate === day)
    const dueT = openTodos.filter((t) => t.dueDate === day)
    const late = openAssignments.filter((a) => a.dueDate && a.dueDate < day).length
      + openTodos.filter((t) => t.dueDate && t.dueDate < day).length

    if (s.summary.enabled) {
      const head = [`일정 ${daySchedules.length}`, `기한 ${dueA.length + dueT.length}`, ...(late ? [`밀린 일 ${late}`] : [])].join(' · ')
      const lines = [
        ...daySchedules.map((x) => `${x.allDay || datePart(x.startAt) !== day ? '종일' : timePart(x.startAt)} ${x.title}`),
        ...dueA.map((a) => `⏰ ${a.title}${a.dueTime ? ` (${a.dueTime.slice(0, 5)})` : ''}`),
        ...dueT.map((t) => `☐ ${t.title}`),
      ]
      push({
        key: summaryKey(day),
        at: localTime(day, s.summary.time),
        title: `오늘의 Omnia — ${head}`,
        body: lines.length ? list(lines) : late ? '오늘 일정·기한은 없어요. 밀린 일을 확인해 보세요.' : '오늘은 일정도 기한도 없어요 🎉',
        target: { tab: 'today' },
      })
    }

    if (s.evening.enabled) {
      const left = [...dueA.map((a) => `⏰ ${a.title}`), ...dueT.map((t) => `☐ ${t.title}`)]
      if (left.length + late > 0) {
        push({
          key: `eve:${day}`,
          at: localTime(day, s.evening.time),
          title: `아직 남은 일 ${left.length + late}개`,
          body: list([...left, ...(late ? [`밀린 일 ${late}개`] : [])]),
          target: { tab: 'today' },
        })
      }
    }
  }

  if (s.schedule.enabled) {
    for (const x of cal.schedules) {
      if (x.allDay) continue
      const start = localTime(datePart(x.startAt), timePart(x.startAt))
      const lead = s.schedule.minutesBefore
      push({
        key: `sch:${x.id}:${x.startAt}`,
        at: start - lead * 60_000,
        title: lead ? `${lead}분 후 일정: ${x.title}` : `일정 시작: ${x.title}`,
        laterTitle: `일정: ${x.title}`,
        body: [`${timePart(x.startAt)}~${timePart(x.endAt)}`, x.location && `📍 ${x.location}`].filter(Boolean).join('  '),
        target: { tab: 'schedule', date: datePart(x.startAt), id: x.id },
      })
    }
  }

  if (s.assignmentDue.enabled) {
    for (const a of openAssignments) {
      if (!a.dueDate || !a.dueTime) continue
      const due = localTime(a.dueDate, a.dueTime.slice(0, 5))
      const lead = s.assignmentDue.minutesBefore
      push({
        key: `asg:${a.id}:${a.dueDate}T${a.dueTime.slice(0, 5)}`,
        at: due - lead * 60_000,
        title: lead ? `업무 마감 ${lead}분 전: ${a.title}` : `업무 마감: ${a.title}`,
        laterTitle: `업무 마감: ${a.title}`,
        body: `👤 ${a.requester} · ${a.dueTime.slice(0, 5)} 마감`,
        target: { tab: 'assignment', id: a.id },
      })
    }
  }

  // 마감 시각을 넣은 할 일도 같은 설정(마감 시각 전 알림)으로
  if (s.assignmentDue.enabled) {
    for (const t of openTodos) {
      if (!t.dueDate || !t.dueTime) continue
      const due = localTime(t.dueDate, t.dueTime.slice(0, 5))
      const lead = s.assignmentDue.minutesBefore
      push({
        key: `todo:${t.id}:${t.dueDate}T${t.dueTime.slice(0, 5)}`,
        at: due - lead * 60_000,
        title: lead ? `할 일 마감 ${lead}분 전: ${t.title}` : `할 일 마감: ${t.title}`,
        laterTitle: `할 일 마감: ${t.title}`,
        body: `${t.dueTime.slice(0, 5)} 마감`,
        target: { tab: 'todo', id: t.id },
      })
    }
  }

  return out.sort((a, b) => a.at - b.at)
}
