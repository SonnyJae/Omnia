/** 로컬 기준 'YYYY-MM-DD' */
export function ymd(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

export function today(): string {
  return ymd(new Date())
}

export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return ymd(new Date(y, m - 1, d + n))
}

/** 해당 월을 일요일 시작 6주(42칸) 그리드로 */
export function monthGrid(year: number, month: number): string[] {
  const first = new Date(year, month, 1)
  const start = new Date(year, month, 1 - first.getDay())
  return Array.from({ length: 42 }, (_, i) =>
    ymd(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)),
  )
}

/** 로컬 일시 문자열('YYYY-MM-DDTHH:mm:ss')에 분 더하기 */
export const addMinutes = (dt: string, n: number) =>
  n === 0 ? dt : new Date(Date.parse(`${dt}Z`) + n * 60_000).toISOString().slice(0, 19)

/** 'YYYY-MM-DDTHH:mm:ss' → 날짜 / 시각(HH:mm) */
export const datePart = (dt: string) => dt.slice(0, 10)
export const timePart = (dt: string) => dt.slice(11, 16)

/** 그 날이 속한 주의 일요일 (캘린더는 일요일 시작) */
export const sundayOf = (date: string) => {
  const [y, m, d] = date.split('-').map(Number)
  return addDays(date, -new Date(y, m - 1, d).getDay())
}

/** 그 날이 속한 주의 월요일 */
export function weekStart(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  const day = new Date(y, m - 1, d).getDay() // 0=일
  return addDays(date, day === 0 ? -6 : 1 - day)
}

/** ISO 시각 → 이 기기 기준 날짜 */
export const localDate = (iso: string) => ymd(new Date(iso))

export const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

export function formatDayTitle(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  const w = WEEKDAYS[new Date(y, m - 1, d).getDay()]
  return `${m}월 ${d}일 (${w})`
}
