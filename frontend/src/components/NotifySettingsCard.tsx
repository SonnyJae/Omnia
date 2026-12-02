import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import {
  getExactAlarm, getPermission, notifySupport, openExactAlarmSetting, requestPermission, sendTestNotification,
  type Permission,
} from '../lib/notifier'
import { DEFAULT_NOTIFY, getNotifySettings, setNotifySettings, subscribeNotifySettings, type NotifySettings } from '../lib/notifySettings'
import { desktop } from '../lib/platform'

interface Props {
  run: (fn: () => Promise<void>) => Promise<void>
}

const SUPPORT_TEXT: Record<typeof notifySupport, string> = {
  desktop: '창을 닫아도 트레이에서 실행되는 동안 화면 오른쪽 아래에 Windows 알림으로 보여 드려요.',
  native: '앱이 꺼져 있어도 정한 시각에 알림이 와요 (앞으로 7일치를 기기에 예약).',
  web: '브라우저에서는 이 페이지가 열려 있는 동안만 알림이 와요. 꺼져 있어도 받으려면 설치형 앱을 쓰세요.',
  none: '이 환경에서는 알림을 지원하지 않아요.',
}

/** 한 줄: [체크] 이름 [시간/분 입력] 설명 */
function Row({ checked, onCheck, label, children, hint }: {
  checked: boolean
  onCheck: (v: boolean) => void
  label: string
  children?: ReactNode
  hint?: string
}) {
  return (
    <div className="notify-row">
      <div className="form-row">
        <label className="check">
          <input type="checkbox" checked={checked} onChange={(e) => onCheck(e.target.checked)} />
          {label}
        </label>
        {children}
      </div>
      {hint && <p className="muted small-text notify-hint">{hint}</p>}
    </div>
  )
}

function MinutesInput({ value, onChange, disabled }: { value: number; onChange: (v: number) => void; disabled: boolean }) {
  return (
    <span className="form-row inline">
      <input
        type="number"
        className="interval-input"
        min={0}
        max={1440}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Math.max(0, Math.min(1440, Number(e.target.value) || 0)))}
      />
      <span className="muted small-text">분 전</span>
    </span>
  )
}

export default function NotifySettingsCard({ run }: Props) {
  const s = useSyncExternalStore(subscribeNotifySettings, getNotifySettings)
  const [permission, setPermission] = useState<Permission | null>(null)
  const [exact, setExact] = useState<boolean | null>(null)
  const [autoLaunch, setAutoLaunch] = useState<boolean | null>(null)

  useEffect(() => {
    void getPermission().then(setPermission)
    void getExactAlarm().then(setExact)
    void desktop?.getAutoLaunch?.().then(setAutoLaunch)
    // 안드로이드 설정 화면에서 돌아왔을 때 다시 확인
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      void getPermission().then(setPermission)
      void getExactAlarm().then(setExact)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  const update = (patch: (cur: NotifySettings) => NotifySettings) => setNotifySettings(patch(getNotifySettings()))
  const off = !s.enabled

  if (notifySupport === 'none') {
    return (
      <section className="card">
        <h2>알림</h2>
        <p className="muted">{SUPPORT_TEXT.none}</p>
      </section>
    )
  }

  return (
    <section className="card notify-card" id="set-notify">
      <h2>알림</h2>
      <p className="muted">{SUPPORT_TEXT[notifySupport]} 이 기기에만 적용돼요.</p>

      {permission && permission !== 'granted' && (
        <div className="form-row">
          <span className={permission === 'denied' ? 'error' : 'notice'}>
            {permission === 'denied'
              ? '알림이 차단돼 있어요. 기기(브라우저) 설정에서 Omnia 알림을 허용해 주세요.'
              : '알림을 받으려면 권한을 허용해 주세요.'}
          </span>
          {permission === 'default' && (
            <button className="primary" onClick={() => run(async () => setPermission(await requestPermission()))}>알림 허용</button>
          )}
        </div>
      )}

      <label className="check toggle-row">
        <input type="checkbox" checked={s.enabled} onChange={(e) => update((c) => ({ ...c, enabled: e.target.checked }))} />
        알림 받기
      </label>

      <fieldset className="notify-list" disabled={off}>
        <Row
          checked={s.summary.enabled}
          onCheck={(v) => update((c) => ({ ...c, summary: { ...c.summary, enabled: v } }))}
          label="하루 요약"
          hint="오늘 일정·기한·밀린 일을 한 번에 알려 드려요. 하루에 한 번만 와요."
        >
          <input
            type="time"
            value={s.summary.time}
            disabled={!s.summary.enabled}
            onChange={(e) => e.target.value && update((c) => ({ ...c, summary: { ...c.summary, time: e.target.value } }))}
            aria-label="하루 요약 시각"
          />
        </Row>
        <div className="notify-sub">
          <label className="check">
            <input
              type="checkbox"
              checked={s.summary.onLaunch}
              disabled={!s.summary.enabled}
              onChange={(e) => update((c) => ({ ...c, summary: { ...c.summary, onLaunch: e.target.checked } }))}
            />
            그 시각 전이라도 그날 앱을 처음 켜면 바로 알림
          </label>
        </div>

        <Row
          checked={s.schedule.enabled}
          onCheck={(v) => update((c) => ({ ...c, schedule: { ...c.schedule, enabled: v } }))}
          label="일정 시작 전"
          hint="하루 종일 일정은 하루 요약에 들어가요."
        >
          <MinutesInput
            value={s.schedule.minutesBefore}
            disabled={!s.schedule.enabled}
            onChange={(v) => update((c) => ({ ...c, schedule: { ...c.schedule, minutesBefore: v } }))}
          />
        </Row>

        <Row
          checked={s.assignmentDue.enabled}
          onCheck={(v) => update((c) => ({ ...c, assignmentDue: { ...c.assignmentDue, enabled: v } }))}
          label="업무 마감 시각 전"
          hint="마감 시각을 적어 둔 업무만 해당돼요."
        >
          <MinutesInput
            value={s.assignmentDue.minutesBefore}
            disabled={!s.assignmentDue.enabled}
            onChange={(v) => update((c) => ({ ...c, assignmentDue: { ...c.assignmentDue, minutesBefore: v } }))}
          />
        </Row>

        <Row
          checked={s.evening.enabled}
          onCheck={(v) => update((c) => ({ ...c, evening: { ...c.evening, enabled: v } }))}
          label="남은 일 확인"
          hint="오늘까지인데 아직 안 끝낸 일·밀린 일이 있을 때만 알려 드려요."
        >
          <input
            type="time"
            value={s.evening.time}
            disabled={!s.evening.enabled}
            onChange={(e) => e.target.value && update((c) => ({ ...c, evening: { ...c.evening, time: e.target.value } }))}
            aria-label="남은 일 확인 시각"
          />
        </Row>
      </fieldset>

      {notifySupport === 'native' && exact === false && (
        <div className="form-row">
          <span className="muted small-text">'알람 및 리마인더'를 허용하지 않으면 알림이 몇 분 늦게 올 수 있어요.</span>
          <button className="ghost small" onClick={() => run(openExactAlarmSetting)}>정확한 시각 허용</button>
        </div>
      )}

      {notifySupport === 'desktop' && autoLaunch !== null && (
        <label className="check toggle-row">
          <input
            type="checkbox"
            checked={autoLaunch}
            onChange={(e) => run(async () => setAutoLaunch((await desktop?.setAutoLaunch?.(e.target.checked)) ?? false))}
          />
          Windows 로그인할 때 자동 실행 (트레이로 조용히 시작)
        </label>
      )}

      <div className="form-row">
        <button className="ghost" onClick={() => run(sendTestNotification)} disabled={off || permission === 'denied'}>테스트 알림</button>
        <span className="spacer" />
        <button className="ghost small" onClick={() => setNotifySettings(DEFAULT_NOTIFY)}>기본값으로</button>
      </div>
    </section>
  )
}
