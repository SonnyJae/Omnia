/** 알림 미루기: 미룬 알림을 이 기기에 적어 두고, 알림 예약(notifier)이 다른 알림과 함께 건다 */
import type { Reminder } from './reminders'

/** 알림에 붙는 버튼 (데스크톱 main.cjs 의 버튼 순서와 같아야 함) */
export const SNOOZE_ACTIONS = [
  { id: 'snooze10', minutes: 10, title: '10분 뒤 다시' },
  { id: 'snooze60', minutes: 60, title: '1시간 뒤 다시' },
]

/** 다시 알리는 데 필요한 것 */
export type Snoozable = Pick<Reminder, 'key' | 'title' | 'body' | 'target' | 'laterTitle'>

const KEY = 'omnia.notify.snoozed'
/** 지난 것은 이만큼 뒤에 지운다 (늦게라도 알릴 수 있는 시간보다 길게) */
const KEEP_MS = 2 * 3_600_000

export function getSnoozed(): Reminder[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((r: Reminder) => r.at > Date.now() - KEEP_MS) : []
  } catch {
    return []
  }
}

export function addSnooze(r: Snoozable, minutes: number): Reminder {
  const at = Date.now() + minutes * 60_000
  // '10분 후 일정'처럼 시간이 지나면 틀리는 제목은 바꿔서
  const snoozed: Reminder = { ...r, title: r.laterTitle ?? r.title, key: `snooze:${at}:${r.key.replace(/^snooze:\d+:/, '')}`, at }
  try {
    localStorage.setItem(KEY, JSON.stringify([...getSnoozed(), snoozed]))
  } catch { /* 무시 */ }
  return snoozed
}
