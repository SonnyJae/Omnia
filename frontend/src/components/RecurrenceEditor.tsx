import { WEEKDAYS } from '../lib/date'
import { FREQ_UNIT, describeRule, newRule, type Freq, type Recurrence } from '../lib/recurrence'

interface Props {
  value: Recurrence | null
  /** 회차 계산 시작일 (일정 시작일 / 할 일 마감일) — 요일·날짜 안내에 사용 */
  start: string
  onChange: (rule: Recurrence | null) => void
}

const FREQS: Freq[] = ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY']
const FREQ_LABEL: Record<Freq, string> = { DAILY: '매일', WEEKLY: '매주', MONTHLY: '매월', YEARLY: '매년' }

/** 반복 설정: 반복 안 함 / 매일·매주·매월·매년 + 간격, 요일(매주), 종료일 */
export default function RecurrenceEditor({ value, start, onChange }: Props) {
  const set = (patch: Partial<Recurrence>) => value && onChange({ ...value, ...patch })

  const toggleDay = (d: number) => {
    if (!value) return
    const startDay = new Date(`${start}T00:00:00`).getDay()
    const cur = value.weekdays.length ? value.weekdays : [startDay]
    const next = cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d].sort()
    set({ weekdays: next.length ? next : [startDay] })
  }

  return (
    <div className="recurrence">
      <div className="form-row">
        <span className="field-label">반복</span>
        <select
          value={value?.freq ?? ''}
          onChange={(e) => {
            const freq = e.target.value as Freq | ''
            onChange(freq ? { ...(value ?? newRule(freq)), freq, weekdays: freq === 'WEEKLY' ? value?.weekdays ?? [] : [] } : null)
          }}
          aria-label="반복"
        >
          <option value="">반복 안 함</option>
          {FREQS.map((f) => <option key={f} value={f}>{FREQ_LABEL[f]}</option>)}
        </select>
        {value && (
          <>
            <input
              type="number"
              className="interval-input"
              min={1}
              max={99}
              value={value.interval}
              onChange={(e) => set({ interval: Math.max(1, Math.min(99, Number(e.target.value) || 1)) })}
              aria-label="간격"
            />
            <span className="muted small-text">{FREQ_UNIT[value.freq]}마다</span>
          </>
        )}
      </div>
      {value?.freq === 'WEEKLY' && (
        <div className="form-row">
          <span className="field-label" />
          <div className="chips">
            {WEEKDAYS.map((w, d) => {
              const on = value.weekdays.length ? value.weekdays.includes(d) : new Date(`${start}T00:00:00`).getDay() === d
              return (
                <button type="button" key={w} className={`chip ${on ? 'active' : ''}`} onClick={() => toggleDay(d)}>
                  {w}
                </button>
              )
            })}
          </div>
        </div>
      )}
      {value && (
        <div className="form-row">
          <span className="field-label">까지</span>
          <input
            type="date"
            value={value.until ?? ''}
            min={start}
            onChange={(e) => set({ until: e.target.value || null })}
            aria-label="반복 종료일"
          />
          <span className="muted small-text">{value.until ? '' : '비우면 계속 · '}{describeRule(value, start)}</span>
        </div>
      )}
    </div>
  )
}
