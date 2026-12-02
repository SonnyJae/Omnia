/**
 * 알림 설정 (기기별, localStorage). 기본은 '하루 요약' 하나만 켜져 있다:
 * 그날 앱을 처음 켤 때 또는 정한 시각(08:30) 중 먼저 오는 때에 한 번.
 */
export interface NotifySettings {
  enabled: boolean
  /** 하루 요약: 오늘 일정·기한·밀린 일 */
  summary: { enabled: boolean; time: string; onLaunch: boolean }
  /** 일정 시작 N분 전 (하루 종일 일정 제외) */
  schedule: { enabled: boolean; minutesBefore: number }
  /** 업무 마감 시각 N분 전 (마감 시각이 있는 업무) */
  assignmentDue: { enabled: boolean; minutesBefore: number }
  /** 저녁 확인: 오늘까지인데 안 끝난 일 */
  evening: { enabled: boolean; time: string }
}

export const DEFAULT_NOTIFY: NotifySettings = {
  enabled: true,
  summary: { enabled: true, time: '08:30', onLaunch: true },
  schedule: { enabled: false, minutesBefore: 10 },
  assignmentDue: { enabled: false, minutesBefore: 30 },
  evening: { enabled: false, time: '18:00' },
}

const KEY = 'omnia.notify'
const FIRED_KEY = 'omnia.notify.fired'
const FIRED_KEEP_MS = 3 * 86_400_000

const isTime = (v: unknown): v is string => typeof v === 'string' && /^\d{2}:\d{2}$/.test(v)
const minutes = (v: unknown, def: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(24 * 60, Math.round(v))) : def
const bool = (v: unknown, def: boolean) => (typeof v === 'boolean' ? v : def)

/** 저장된 값이 일부만 있거나 깨져 있어도 기본값으로 채운다 */
function normalize(raw: unknown): NotifySettings {
  const r = (raw ?? {}) as Partial<Record<keyof NotifySettings, Record<string, unknown>>> & { enabled?: unknown }
  const d = DEFAULT_NOTIFY
  return {
    enabled: bool(r.enabled, d.enabled),
    summary: {
      enabled: bool(r.summary?.enabled, d.summary.enabled),
      time: isTime(r.summary?.time) ? r.summary.time : d.summary.time,
      onLaunch: bool(r.summary?.onLaunch, d.summary.onLaunch),
    },
    schedule: {
      enabled: bool(r.schedule?.enabled, d.schedule.enabled),
      minutesBefore: minutes(r.schedule?.minutesBefore, d.schedule.minutesBefore),
    },
    assignmentDue: {
      enabled: bool(r.assignmentDue?.enabled, d.assignmentDue.enabled),
      minutesBefore: minutes(r.assignmentDue?.minutesBefore, d.assignmentDue.minutesBefore),
    },
    evening: {
      enabled: bool(r.evening?.enabled, d.evening.enabled),
      time: isTime(r.evening?.time) ? r.evening.time : d.evening.time,
    },
  }
}

function load(): NotifySettings {
  try {
    return normalize(JSON.parse(localStorage.getItem(KEY) ?? 'null'))
  } catch {
    return DEFAULT_NOTIFY
  }
}

let current = load()
const listeners = new Set<() => void>()

export const getNotifySettings = () => current

export function setNotifySettings(next: NotifySettings) {
  current = normalize(next)
  try {
    localStorage.setItem(KEY, JSON.stringify(current))
  } catch {
    // 저장 실패해도 이번 실행 동안은 적용
  }
  listeners.forEach((fn) => fn())
}

export function subscribeNotifySettings(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

// ─── 이미 보낸 알림 기록 (같은 알림 두 번 방지) ─────────────────────

function readFired(): Record<string, number> {
  try {
    const v = JSON.parse(localStorage.getItem(FIRED_KEY) ?? '{}')
    return v && typeof v === 'object' ? v : {}
  } catch {
    return {}
  }
}

export const wasFired = (key: string) => key in readFired()

export function markFired(key: string, at = Date.now()) {
  const now = Date.now()
  const kept = Object.fromEntries(Object.entries(readFired()).filter(([, t]) => now - t < FIRED_KEEP_MS))
  kept[key] = at
  try {
    localStorage.setItem(FIRED_KEY, JSON.stringify(kept))
  } catch {
    // 무시
  }
}
