/**
 * 알림 띄우기 — 실행 형태별:
 * - 데스크톱 앱: 앱이 켜져 있는 동안(창을 닫아도 트레이에서) 타이머로 Windows 토스트
 * - 안드로이드 앱: 앞으로 7일치를 기기에 예약 (앱이 꺼져 있어도 울림)
 * - 브라우저: 페이지가 열려 있는 동안만 (Notification API)
 * 데이터·설정이 바뀌면 다시 계산한다.
 */
import { subscribe } from '../db/store'
import { today } from './date'
import type { Go, NavTarget } from './nav'
import {
  getNotifySettings, markFired, subscribeNotifySettings, wasFired, type NotifySettings,
} from './notifySettings'
import { desktop, isDesktop, isNative } from './platform'
import { computeReminders, localTime, summaryKey, type Reminder } from './reminders'
import { SNOOZE_ACTIONS, addSnooze, getSnoozed, type Snoozable } from './snooze'

export type NotifySupport = 'desktop' | 'native' | 'web' | 'none'

export const notifySupport: NotifySupport = isDesktop
  ? 'desktop'
  : isNative
    ? 'native'
    : typeof window !== 'undefined' && 'Notification' in window ? 'web' : 'none'

const HOUR = 3_600_000
const DAY = 24 * HOUR
/** 타이머 방식: 앞으로 이만큼만 타이머를 건다 (그 뒤는 주기적 재계산 때) */
const TIMER_WINDOW = 36 * HOUR
/** 안드로이드: 앞으로 이만큼 예약 */
const NATIVE_WINDOW = 7 * DAY
const NATIVE_MAX = 60
/** PC 절전 등으로 늦어진 알림은 이 이상 늦으면 버린다 */
const LATE_LIMIT = 30 * 60_000
const RECHECK_MS = 30 * 60_000
const DEBOUNCE_MS = 800

// ─── 권한 ───────────────────────────────────────────────────

export type Permission = 'granted' | 'denied' | 'default' | 'unsupported'

export async function getPermission(): Promise<Permission> {
  if (notifySupport === 'desktop') return 'granted'
  if (notifySupport === 'native') {
    const { LocalNotifications } = await import('@capacitor/local-notifications')
    const p = await LocalNotifications.checkPermissions()
    return p.display === 'granted' ? 'granted' : p.display === 'denied' ? 'denied' : 'default'
  }
  if (notifySupport === 'web') return Notification.permission
  return 'unsupported'
}

export async function requestPermission(): Promise<Permission> {
  if (notifySupport === 'native') {
    const { LocalNotifications } = await import('@capacitor/local-notifications')
    const p = await LocalNotifications.requestPermissions()
    return p.display === 'granted' ? 'granted' : p.display === 'denied' ? 'denied' : 'default'
  }
  if (notifySupport === 'web') return Notification.requestPermission()
  return getPermission()
}

/** 안드로이드 12+: '알람 및 리마인더'(정확한 시각) 허용 여부. 없으면 몇 분 늦게 울릴 수 있음 */
export async function getExactAlarm(): Promise<boolean | null> {
  if (notifySupport !== 'native') return null
  const { LocalNotifications } = await import('@capacitor/local-notifications')
  try {
    return (await LocalNotifications.checkExactNotificationSetting()).exact_alarm === 'granted'
  } catch {
    return null
  }
}

export async function openExactAlarmSetting() {
  const { LocalNotifications } = await import('@capacitor/local-notifications')
  await LocalNotifications.changeExactNotificationSetting()
}

// ─── 띄우기 ─────────────────────────────────────────────────

let navigate: Go | null = null

const snoozable = ({ key, title, laterTitle, body, target }: Snoozable): Snoozable => ({ key, title, laterTitle, body, target })

/** 켜 둔 알림 + 미뤄 둔 알림 (시각 순) */
async function upcoming(s: NotifySettings, from: number, to: number): Promise<Reminder[]> {
  if (!s.enabled) return []
  const list = await computeReminders(s, from, to)
  return [...list, ...getSnoozed().filter((r) => r.at >= from && r.at < to)].sort((a, b) => a.at - b.at)
}

function show(r: Snoozable) {
  if (notifySupport === 'desktop') {
    desktop?.notify?.({ title: r.title, body: r.body, target: r.target, snooze: snoozable(r) })
  } else if (notifySupport === 'web' && Notification.permission === 'granted') {
    const n = new Notification(r.title, { body: r.body, tag: r.key, icon: './icons/icon-192.png' })
    n.onclick = () => {
      window.focus()
      navigate?.(r.target)
      n.close()
    }
  }
}

/** 설정 화면의 '테스트 알림' */
export async function sendTestNotification() {
  const r = { key: `test:${Date.now()}`, title: 'Omnia 알림 테스트', body: '알림이 이렇게 표시돼요.', target: { tab: 'settings' } as NavTarget }
  if (notifySupport === 'native') {
    const { LocalNotifications } = await import('@capacitor/local-notifications')
    await LocalNotifications.schedule({
      notifications: [{ ...nativeNotification({ ...r, at: Date.now() + 1000 }, false), id: 1 }],
    })
    return
  }
  show(r)
}

// ─── 타이머 방식 (데스크톱 / 브라우저) ─────────────────────────

function createTimerScheduler() {
  let timers: ReturnType<typeof setTimeout>[] = []
  const clear = () => {
    timers.forEach(clearTimeout)
    timers = []
  }

  async function reschedule(s: NotifySettings) {
    clear()
    const now = Date.now()
    // 오늘 요약 시각이 지났는데 못 보냈으면(꺼져 있었거나 절전) 지금 보낸다 — 요약은 늦어도 쓸모 있음
    if (s.enabled && s.summary.enabled && now >= localTime(today(), s.summary.time)) await launchSummary(s)
    const list = await upcoming(s, now - LATE_LIMIT, now + TIMER_WINDOW)
    for (const r of list) {
      if (wasFired(r.key)) continue
      timers.push(setTimeout(() => {
        if (wasFired(r.key)) return
        markFired(r.key)
        if (Date.now() - r.at <= LATE_LIMIT) show(r)
      }, Math.max(0, r.at - now)))
    }
  }

  /** 그날 처음 켰을 때 요약 (이미 보냈으면 생략) */
  async function launchSummary(s: NotifySettings) {
    const day = today()
    const key = summaryKey(day)
    if (wasFired(key)) return
    const start = localTime(day, '00:00')
    const [r] = await computeReminders(summaryOnly(s), start, start + DAY)
    if (!r) return
    markFired(key)
    show(r)
  }

  return { reschedule, launchSummary, stop: clear }
}

/** 요약 하나만 켠 설정 (켤 때 요약 계산용) */
const summaryOnly = (s: NotifySettings): NotifySettings => ({
  ...s,
  summary: { ...s.summary, enabled: true },
  schedule: { ...s.schedule, enabled: false },
  assignmentDue: { ...s.assignmentDue, enabled: false },
  evening: { ...s.evening, enabled: false },
})

// ─── 예약 방식 (안드로이드) ───────────────────────────────────

/** 알림 키 → 안드로이드 알림 id (양의 32비트 정수, 1은 테스트용) */
function nativeId(key: string): number {
  let h = 0
  for (let i = 0; i < key.length; i++) h = (Math.imul(31, h) + key.charCodeAt(i)) | 0
  return (Math.abs(h) % 2_000_000_000) + 2
}

const ACTION_TYPE = 'reminder'

const nativeNotification = (r: Reminder, exact: boolean) => ({
  id: nativeId(r.key),
  title: r.title,
  body: r.body,
  largeBody: r.body,
  actionTypeId: ACTION_TYPE,
  extra: { target: r.target, snooze: snoozable(r) },
  schedule: { at: new Date(r.at), allowWhileIdle: true },
  // 권한 없으면 설정 화면을 띄우지 않고 조용히 '대략적인 시각'으로
  isExactNotification: exact,
})

/** 알림의 '다시 알림' 버튼: 안드로이드는 버튼을 누르면 앱이 열리므로, 예약하고 바로 내려간다 */
async function snoozeNative(r: Snoozable, minutes: number) {
  const { LocalNotifications } = await import('@capacitor/local-notifications')
  const { App } = await import('@capacitor/app')
  const later = addSnooze(r, minutes) // 먼저 적어 두어야 동시에 도는 재예약에서 빠지지 않는다
  await LocalNotifications.schedule({ notifications: [nativeNotification(later, (await getExactAlarm()) === true)] })
  await App.minimizeApp()
}

const SCHEDULED_KEY = 'omnia.notify.scheduled'

function createNativeScheduler() {
  let listenerAdded = false

  async function reschedule(s: NotifySettings) {
    const { LocalNotifications } = await import('@capacitor/local-notifications')
    if (!listenerAdded) {
      listenerAdded = true
      await LocalNotifications.registerActionTypes({ types: [{ id: ACTION_TYPE, actions: SNOOZE_ACTIONS.map(({ id, title }) => ({ id, title })) }] })
      await LocalNotifications.addListener('localNotificationActionPerformed', (e) => {
        const action = SNOOZE_ACTIONS.find((a) => a.id === e.actionId)
        const snooze = e.notification.extra?.snooze as Snoozable | undefined
        if (action && snooze) {
          void snoozeNative(snooze, action.minutes).catch((err) => console.warn('알림 미루기 실패', err))
          return
        }
        const target = e.notification.extra?.target as NavTarget | undefined
        if (target) navigate?.(target)
      })
    }
    const pending = await LocalNotifications.getPending()
    if (pending.notifications.length) {
      await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) })
    }
    if ((await getPermission()) !== 'granted') return
    const exact = (await getExactAlarm()) === true
    const now = Date.now()
    const list = (await upcoming(s, now + 5_000, now + NATIVE_WINDOW))
      .filter((r) => !wasFired(r.key))
      .slice(0, NATIVE_MAX)
    if (!list.length) return
    await LocalNotifications.schedule({
      notifications: list.map((r) => nativeNotification(r, exact)),
    })
    // 예약해 둔 요약 시각 기록 → 그 시각이 지난 뒤 앱을 켜면 이미 울린 것으로 보고 다시 띄우지 않음
    try {
      localStorage.setItem(SCHEDULED_KEY, JSON.stringify(Object.fromEntries(
        list.filter((r) => r.key.startsWith('sum:')).map((r) => [r.key, r.at]),
      )))
    } catch { /* 무시 */ }
  }

  async function launchSummary(s: NotifySettings) {
    const day = today()
    const key = summaryKey(day)
    if (wasFired(key)) return
    let scheduled: Record<string, number> = {}
    try { scheduled = JSON.parse(localStorage.getItem(SCHEDULED_KEY) ?? '{}') } catch { /* 무시 */ }
    if (scheduled[key] && scheduled[key] <= Date.now()) {
      markFired(key, scheduled[key]) // 예약 알림이 이미 울렸음
      return
    }
    if ((await getPermission()) !== 'granted') return
    const start = localTime(day, '00:00')
    const [r] = await computeReminders(summaryOnly(s), start, start + DAY)
    if (!r) return
    markFired(key) // 오늘 예약분은 다음 reschedule 에서 빠진다
    const { LocalNotifications } = await import('@capacitor/local-notifications')
    await LocalNotifications.schedule({
      notifications: [nativeNotification({ ...r, key: `${key}:launch`, at: Date.now() + 1000 }, false)],
    })
  }

  return { reschedule, launchSummary, stop: () => {} }
}

// ─── 시작 ───────────────────────────────────────────────────

/** 앱 시작 시 한 번. 반환값으로 정리 */
export function startNotifier(go: Go): () => void {
  if (notifySupport === 'none') return () => {}
  navigate = go
  const scheduler = notifySupport === 'native' ? createNativeScheduler() : createTimerScheduler()
  let debounce: ReturnType<typeof setTimeout> | undefined

  const run = (fn: () => Promise<void>) => fn().catch((e) => console.warn('알림 예약 실패', e))
  const refresh = () => {
    clearTimeout(debounce)
    debounce = setTimeout(() => run(() => scheduler.reschedule(getNotifySettings())), DEBOUNCE_MS)
  }

  // 그날 처음 켤 때 요약 → 그다음 예약
  const s = getNotifySettings()
  run(async () => {
    if (s.enabled && s.summary.enabled && s.summary.onLaunch) await scheduler.launchSummary(s)
    await scheduler.reschedule(getNotifySettings())
  })

  // 데스크톱 토스트의 '다시 알림' 버튼
  const offSnooze = desktop?.onSnooze?.((r, index) => {
    const action = SNOOZE_ACTIONS[index]
    if (!action) return
    addSnooze(r as Snoozable, action.minutes)
    refresh()
  })

  const offData = subscribe(refresh)
  const offSettings = subscribeNotifySettings(refresh)
  // 날짜가 바뀌거나 절전에서 깨어났을 때 다시 계산
  const tick = setInterval(refresh, RECHECK_MS)
  const onVisible = () => { if (document.visibilityState === 'visible') refresh() }
  document.addEventListener('visibilitychange', onVisible)

  return () => {
    clearTimeout(debounce)
    clearInterval(tick)
    offData()
    offSnooze?.()
    offSettings()
    document.removeEventListener('visibilitychange', onVisible)
    scheduler.stop()
    navigate = null
  }
}
