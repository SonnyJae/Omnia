import { addDays, today } from './date'

/** 기한 배지 문구: 오늘 / 내일 / D-3 / 2일 지남 */
export function dueLabel(dueDate: string, dueTime?: string | null): string {
  const t = today()
  const time = dueTime ? ` ${dueTime.slice(0, 5)}` : ''
  if (dueDate === t) return `오늘${time}`
  if (dueDate === addDays(t, 1)) return `내일${time}`
  const diff = Math.round((Date.parse(dueDate) - Date.parse(t)) / 86_400_000)
  return diff > 0 ? `D-${diff}${time}` : `${-diff}일 지남`
}

export const isOverdue = (dueDate: string | null, finished: boolean) => !finished && !!dueDate && dueDate < today()
