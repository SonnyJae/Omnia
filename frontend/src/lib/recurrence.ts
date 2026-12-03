// 반복 규칙: 서버는 저장·검증만 하고 회차 계산은 여기(기기)에서 한다.
import { WEEKDAYS, addDays } from './date'

export type Freq = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY'

export interface Recurrence {
  freq: Freq
  /** N 단위마다 (1~99) */
  interval: number
  /** WEEKLY 의 요일 (0=일 ~ 6=토). 비면 시작일의 요일 */
  weekdays: number[]
  /** 이 날짜까지 (포함). null = 끝없음 */
  until: string | null
  /** 건너뛸 날짜 (일정 '이 날만 삭제') */
  except: string[]
  /** 회차 계산 기준일 (할 일: 첫 마감일). null = 항목 자신의 날짜 */
  anchor: string | null
}

export const FREQ_UNIT: Record<Freq, string> = { DAILY: '일', WEEKLY: '주', MONTHLY: '개월', YEARLY: '년' }

export function newRule(freq: Freq): Recurrence {
  return { freq, interval: 1, weekdays: [], until: null, except: [], anchor: null }
}

/** 서버·예전 데이터의 빈 필드를 채운다 (recurrence 가 없던 항목은 null) */
export function normalizeRule(r: Partial<Recurrence> | null | undefined): Recurrence | null {
  if (!r || !r.freq) return null
  return {
    freq: r.freq,
    interval: Math.max(1, Math.min(99, Math.floor(r.interval ?? 1))),
    weekdays: r.freq === 'WEEKLY' ? [...new Set(r.weekdays ?? [])].sort() : [],
    until: r.until ?? null,
    except: [...new Set(r.except ?? [])].sort(),
    anchor: r.anchor ?? null,
  }
}

// ─── 날짜 계산 (UTC 기준 일 단위) ──────────────────────────────

const DAY = 86_400_000
const utc = (d: string) => {
  const [y, m, day] = d.split('-').map(Number)
  return Date.UTC(y, m - 1, day)
}
const fromUtc = (t: number) => new Date(t).toISOString().slice(0, 10)
/** b - a (일) */
export const daysBetween = (a: string, b: string) => Math.round((utc(b) - utc(a)) / DAY)
const weekday = (d: string) => new Date(utc(d)).getUTCDay()
const lastDayOf = (y: number, m0: number) => new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate()

/** 월·년 반복: 그 달에 없는 날(31일 등)은 말일로 */
function monthStep(start: string, months: number): string {
  const [y, m, d] = start.split('-').map(Number)
  const total = (m - 1) + months
  const yy = y + Math.floor(total / 12)
  const mm = ((total % 12) + 12) % 12
  return fromUtc(Date.UTC(yy, mm, Math.min(d, lastDayOf(yy, mm))))
}

/**
 * start 부터 순서대로 회차 날짜를 낸다 (except 포함, until 까지).
 * @param from 이 날짜 이전 회차는 건너뛰어도 됨 (계산 단축용 힌트)
 */
function* iterate(rule: Recurrence, start: string, from: string): Generator<string> {
  const n = Math.max(1, rule.interval)
  const done = (d: string) => rule.until !== null && d > rule.until
  const gap = Math.max(0, daysBetween(start, from))

  if (rule.freq === 'DAILY') {
    for (let k = Math.floor(gap / n); ; k++) {
      const d = addDays(start, k * n)
      if (done(d)) return
      yield d
    }
  }
  if (rule.freq === 'WEEKLY') {
    const days = rule.weekdays.length ? rule.weekdays : [weekday(start)]
    const weekStart = addDays(start, -weekday(start)) // 시작일이 있는 주의 일요일
    for (let w = Math.floor(gap / 7 / n); ; w++) {
      const base = addDays(weekStart, w * n * 7)
      for (const wd of days) {
        const d = addDays(base, wd)
        if (d < start) continue
        if (done(d)) return
        yield d
      }
    }
  }
  const months = rule.freq === 'MONTHLY' ? n : n * 12
  const approx = rule.freq === 'MONTHLY' ? gap / 31 : gap / 366
  for (let k = Math.floor(approx / n); ; k++) {
    const d = monthStep(start, k * months)
    if (done(d)) return
    yield d
  }
}

const MAX_RESULTS = 1000

/** start 에서 시작하는 반복의 회차 중 from~to(포함)에 드는 날짜 */
export function occurrencesBetween(rule: Recurrence, start: string, from: string, to: string): string[] {
  const out: string[] = []
  const skip = new Set(rule.except)
  for (const d of iterate(rule, start, from)) {
    if (d > to || out.length >= MAX_RESULTS) break
    if (d >= from && !skip.has(d)) out.push(d)
  }
  return out
}

/**
 * 할 일 완료 시 다음 마감일. 지난 회차는 건너뛰고 오늘 이후 첫 회차로 (밀린 매일 할 일이 쌓이지 않게).
 * 끝(until)을 넘으면 null.
 */
export function nextDue(rule: Recurrence, due: string, today: string): string | null {
  const start = rule.anchor ?? due
  // 오늘·미래 마감 → 그 다음 회차, 밀린 마감 → 오늘 포함 첫 회차
  const after = due >= today ? due : addDays(today, -1)
  const skip = new Set(rule.except)
  let guard = 0
  for (const d of iterate(rule, start, after)) {
    if (++guard > 5000) return null
    if (d > after && !skip.has(d)) return d
  }
  return null
}

/** 반복 일정의 오늘 이후 첫 회차 (이미 끝난 반복이면 마지막 회차) */
export function upcomingDay(rule: Recurrence, start: string, today: string): string {
  const from = start > today ? start : today
  const skip = new Set(rule.except)
  let guard = 0
  for (const d of iterate(rule, start, from)) {
    if (d >= from && !skip.has(d)) return d
    if (++guard > 5000) break
  }
  return occurrencesBetween(rule, start, start, rule.until ?? start).at(-1) ?? start
}

/** 이번 회차만 다른 날로 미룰 때: 원래 요일·기준일을 적어 두어 다음 회차는 원래대로 */
export function keepPattern(rule: Recurrence, due: string): Recurrence {
  const anchor = rule.anchor ?? due
  return { ...rule, anchor, weekdays: rule.freq === 'WEEKLY' && !rule.weekdays.length ? [weekday(anchor)] : rule.weekdays }
}

/** "매주 월·수", "2개월마다 (31일)", "매년 · ~2027-06-30" */
export function describeRule(rule: Recurrence, start: string): string {
  const n = rule.interval
  let text: string
  switch (rule.freq) {
    case 'DAILY':
      text = n === 1 ? '매일' : `${n}일마다`
      break
    case 'WEEKLY': {
      const days = (rule.weekdays.length ? rule.weekdays : [weekday(start)]).map((d) => WEEKDAYS[d]).join('·')
      text = `${n === 1 ? '매주' : `${n}주마다`} ${days}`
      break
    }
    case 'MONTHLY':
      text = `${n === 1 ? '매월' : `${n}개월마다`} ${Number((rule.anchor ?? start).slice(8))}일`
      break
    case 'YEARLY': {
      const s = rule.anchor ?? start
      text = `${n === 1 ? '매년' : `${n}년마다`} ${Number(s.slice(5, 7))}월 ${Number(s.slice(8))}일`
      break
    }
  }
  return rule.until ? `${text} · ~${rule.until}` : text
}
