/**
 * 한국 공휴일 (오프라인에서도 쓰도록 앱에 내장).
 * - 양력 공휴일 + 음력 공휴일(설·추석·부처님오신날, 2024~2035 양력 환산표) + 선거일·임시공휴일
 * - 대체공휴일은 「공휴일에 관한 법률」 규칙대로 계산:
 *   · 설·추석 연휴가 일요일이나 다른 공휴일과 겹치면 → 연휴 다음 첫 평일(비공휴일) 하루
 *   · 삼일절·노동절·어린이날·부처님오신날·제헌절·광복절·개천절·한글날·성탄절이
 *     토·일요일이거나 다른 공휴일과 겹치면 → 다음 첫 평일(비공휴일) 하루
 *   · 신정·현충일·선거일·임시공휴일은 대체공휴일 없음
 * 정부가 새로 정하는 임시공휴일은 EXTRA 에 추가한다.
 */

const LUNAR: Record<number, { seol: string; chuseok: string; buddha: string }> = {
  2024: { seol: '02-10', chuseok: '09-17', buddha: '05-15' },
  2025: { seol: '01-29', chuseok: '10-06', buddha: '05-05' },
  2026: { seol: '02-17', chuseok: '09-25', buddha: '05-24' },
  2027: { seol: '02-07', chuseok: '09-15', buddha: '05-13' },
  2028: { seol: '01-27', chuseok: '10-03', buddha: '05-02' },
  2029: { seol: '02-13', chuseok: '09-22', buddha: '05-20' },
  2030: { seol: '02-03', chuseok: '09-12', buddha: '05-09' },
  2031: { seol: '01-23', chuseok: '10-01', buddha: '05-28' },
  2032: { seol: '02-11', chuseok: '09-19', buddha: '05-16' },
  2033: { seol: '01-31', chuseok: '09-08', buddha: '05-06' },
  2034: { seol: '02-19', chuseok: '09-27', buddha: '05-25' },
  2035: { seol: '02-08', chuseok: '09-16', buddha: '05-15' },
}

/** 양력 공휴일. sub = 대체공휴일 적용, from = 공휴일이 된 해 */
const FIXED: { md: string; name: string; sub: boolean; from?: number }[] = [
  { md: '01-01', name: '신정', sub: false },
  { md: '03-01', name: '삼일절', sub: true },
  { md: '05-01', name: '노동절', sub: true, from: 2026 },
  { md: '05-05', name: '어린이날', sub: true },
  { md: '06-06', name: '현충일', sub: false },
  { md: '07-17', name: '제헌절', sub: true, from: 2026 },
  { md: '08-15', name: '광복절', sub: true },
  { md: '10-03', name: '개천절', sub: true },
  { md: '10-09', name: '한글날', sub: true },
  { md: '12-25', name: '성탄절', sub: true },
]

/** 선거일·임시공휴일 (대체공휴일 없음) */
const EXTRA: Record<string, string> = {
  '2024-04-10': '국회의원 선거',
  '2024-10-01': '임시공휴일',
  '2025-01-27': '임시공휴일',
  '2025-06-03': '대통령 선거',
  '2026-06-03': '지방선거',
}

export const HOLIDAY_YEARS = { from: 2024, to: 2035 }

const DAY = 86_400_000
const utc = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)))
const shift = (d: string, n: number) => new Date(utc(d) + n * DAY).toISOString().slice(0, 10)
const weekday = (d: string) => new Date(utc(d)).getUTCDay()
const isWeekend = (d: string) => weekday(d) === 0 || weekday(d) === 6

const cache = new Map<number, Map<string, string>>()

/** 그 해의 공휴일: 날짜 → 이름 (같은 날 겹치면 '·'로 이어 붙임) */
export function holidaysOf(year: number): Map<string, string> {
  const hit = cache.get(year)
  if (hit) return hit
  const names = new Map<string, string[]>()
  const add = (d: string, name: string) => names.set(d, [...(names.get(d) ?? []), name])

  /** 대체공휴일이 필요한 경우: 기준 날짜 (그 뒤로 첫 비공휴일 평일) */
  const triggers: string[] = []
  const lunar = LUNAR[year]

  const singles: { d: string; name: string; sub: boolean }[] = FIXED
    .filter((h) => !h.from || year >= h.from)
    .map((h) => ({ d: `${year}-${h.md}`, name: h.name, sub: h.sub }))
  if (lunar) singles.push({ d: `${year}-${lunar.buddha}`, name: '부처님오신날', sub: true })
  singles.forEach((h) => add(h.d, h.name))
  for (const [d, name] of Object.entries(EXTRA)) if (d.startsWith(`${year}-`)) add(d, name)

  // 설·추석: 전날·당일·다음날 3일
  const blocks: string[][] = []
  if (lunar) {
    for (const [md, name] of [[lunar.seol, '설날'], [lunar.chuseok, '추석']] as const) {
      const day = `${year}-${md}`
      const block = [shift(day, -1), day, shift(day, 1)]
      block.forEach((d, i) => add(d, i === 1 ? name : `${name} 연휴`))
      blocks.push(block)
    }
  }
  const inBlock = (d: string) => blocks.some((b) => b.includes(d))

  for (const block of blocks) {
    const collides = block.some((d) => (names.get(d)?.length ?? 0) > 1)
    if (block.some((d) => weekday(d) === 0) || collides) triggers.push(block[2])
  }
  const counted = new Set<string>()
  for (const h of singles) {
    if (!h.sub || counted.has(h.d)) continue
    const shared = (names.get(h.d)?.length ?? 0) > 1
    // 설·추석과 겹친 건 위에서 연휴 쪽으로 한 번만 센다
    if (isWeekend(h.d) || (shared && !inBlock(h.d))) {
      triggers.push(h.d)
      counted.add(h.d)
    }
  }

  // 기준 날짜 순서대로, 그 뒤 첫 '평일이면서 공휴일·이미 정한 대체공휴일이 아닌 날'
  for (const t of triggers.sort()) {
    let d = shift(t, 1)
    while (isWeekend(d) || names.has(d)) d = shift(d, 1)
    add(d, '대체공휴일')
  }

  const out = new Map([...names.entries()].sort().map(([d, n]) => [d, n.join('·')]))
  cache.set(year, out)
  return out
}

/** 그 날이 공휴일이면 이름, 아니면 null */
export function holidayName(date: string): string | null {
  return holidaysOf(Number(date.slice(0, 4))).get(date) ?? null
}
