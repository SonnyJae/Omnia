import { useSyncExternalStore } from 'react'
import { addDays, sundayOf, today } from './date'
import { daysBetween } from './recurrence'

const narrow = typeof window !== 'undefined' ? window.matchMedia('(max-width: 520px)') : null
const subscribe = (fn: () => void) => {
  narrow?.addEventListener('change', fn)
  return () => narrow?.removeEventListener('change', fn)
}

/** 주 보기에 한 번에 보여 줄 날 수: 휴대폰은 3일, 넓은 화면은 7일 */
export const useWeekSpan = () => useSyncExternalStore(subscribe, () => (narrow?.matches ? 3 : 7))

/** 주 보기의 날짜들. 3일씩이면 오늘부터 끊어서 → 보이는 날짜를 눌러도 화면이 움직이지 않는다 */
export function weekDays(selected: string, span: number): string[] {
  const now = today()
  const start = span === 7 ? sundayOf(selected) : addDays(now, Math.floor(daysBetween(now, selected) / span) * span)
  return Array.from({ length: span }, (_, i) => addDays(start, i))
}
