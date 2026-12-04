import { useRef, useState, useSyncExternalStore, type ChangeEvent, type FormEvent } from 'react'

/** 설정 위쪽 바로가기 */
const SECTIONS: { id: string; label: string; desktopOnly?: boolean }[] = [
  { id: 'set-theme', label: '테마' },
  { id: 'set-notify', label: '알림' },
  { id: 'set-quick', label: '빠른 메모', desktopOnly: true },
  { id: 'set-sync', label: '동기화' },
  { id: 'set-backup', label: '자동 백업', desktopOnly: true },
  { id: 'set-archive', label: '보관함' },
  { id: 'set-trash', label: '휴지통' },
  { id: 'set-data', label: '백업·옮기기' },
]
import { useSyncState, useTheme } from '../db/hooks'
import { ACCENTS, setAccent, setTheme, type ThemePref } from '../lib/theme'
import { syncLabel, syncNow, testServer, updateSyncConfig } from '../db/sync'
import { exportToFile, importFromFile, importMessage } from '../lib/backup'
import { isDesktop, isNative, isStandalone } from '../lib/platform'
import { canSync } from '../lib/syncConfig'
import type { Go } from '../lib/nav'
import { useLiveQuery } from '../db/hooks'
import { TRASH_DAYS, listTrash } from '../db/store'
import AutoBackupCard from './AutoBackupCard'
import { getArchiveDays, setArchiveDays, subscribeArchive } from '../lib/archive'
import NotifySettingsCard from './NotifySettingsCard'
import NumberInput from './NumberInput'
import QuickNoteCard from './QuickNoteCard'

// 안드로이드 파일 선택기는 .json 을 다른 형식으로 인식해 회색 처리하는 경우가 있어 앱에서는 거르지 않음
const jsonAccept = isNative ? undefined : 'application/json,.json'

interface Props {
  run: (fn: () => Promise<void>) => Promise<void>
  go: Go
}

function formatDateTime(iso: string | null) {
  if (!iso) return '아직 없음'
  return new Date(iso).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })
}

const THEME_OPTIONS: { value: ThemePref; label: string }[] = [
  { value: 'system', label: '🖥 시스템 설정 따름' },
  { value: 'light', label: '☀️ 라이트' },
  { value: 'dark', label: '🌙 다크' },
]

export default function SettingsView({ run, go }: Props) {
  const trashCount = useLiveQuery(listTrash)?.length ?? 0
  const archiveDays = useSyncExternalStore(subscribeArchive, getArchiveDays)
  const sync = useSyncState()
  const theme = useTheme()
  const fileInput = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [serverDraft, setServerDraft] = useState(sync.config.serverUrl)
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null)
  const [testing, setTesting] = useState(false)

  const active = canSync(sync.config)

  const handleExport = () => run(async () => {
    const { data, savedPath } = await exportToFile()
    if (savedPath === null) return // 저장 취소
    const live = (xs: { deleted: boolean }[]) => xs.filter((x) => !x.deleted).length
    const counts = `할 일 ${live(data.todos)}개, 일정 ${live(data.schedules)}개, 업무 ${live(data.assignments)}개, 메모 ${live(data.notes)}개`
    const skipped = data.photos ? '' : ' — 메모에 넣은 파일은 모두 합쳐 100MB가 넘어 빠졌어요. 메모에서 따로 저장해 주세요.'
    setMessage((savedPath ? `저장했어요 (${counts}): ${savedPath}` : `내보냈어요: ${counts}`) + skipped)
  })

  const handleImport = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = '' // 같은 파일을 다시 고를 수 있도록
    if (!file) return
    run(async () => setMessage(importMessage(await importFromFile(file))))
  }

  const handleTest = async () => {
    setTesting(true)
    setTestResult(null)
    const r = await testServer(serverDraft)
    setTestResult(r.ok ? { ok: true, text: '연결 성공! 저장하면 동기화를 시작해요.' } : { ok: false, text: r.message })
    setTesting(false)
  }

  const handleSaveServer = (e: FormEvent) => {
    e.preventDefault()
    run(() => updateSyncConfig({ enabled: serverDraft.trim() !== '', serverUrl: serverDraft }))
  }

  return (
    <div className="settings">
      <nav className="chips settings-nav" aria-label="설정 바로가기">
        {SECTIONS.filter((x) => !x.desktopOnly || isDesktop).map((x) => (
          <button key={x.id} className="chip" onClick={() => document.getElementById(x.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
            {x.label}
          </button>
        ))}
      </nav>
      <section className="card" id="set-theme">
        <h2>화면 테마</h2>
        <p className="muted">이 기기에만 적용돼요. 헤더의 🌙/☀️ 버튼으로도 바로 바꿀 수 있어요.</p>
        <div className="segmented" role="radiogroup" aria-label="화면 테마">
          {THEME_OPTIONS.map((o) => (
            <button
              key={o.value}
              role="radio"
              aria-checked={theme.pref === o.value}
              className={theme.pref === o.value ? 'active' : ''}
              onClick={() => setTheme(o.value)}
            >
              {o.label}
            </button>
          ))}
        </div>
        <p className="muted accent-label" id="accent-label">색깔</p>
        <div className="accent-options" role="radiogroup" aria-labelledby="accent-label">
          {ACCENTS.map((a) => (
            <button
              key={a.value}
              role="radio"
              aria-checked={theme.accent === a.value}
              className={theme.accent === a.value ? 'active' : ''}
              onClick={() => setAccent(a.value)}
            >
              <span className={theme.dark ? 'accent-swatch dark' : 'accent-swatch'} data-accent={a.value} aria-hidden="true" />
              {a.label}
            </button>
          ))}
        </div>
      </section>

      <NotifySettingsCard run={run} />
      {isDesktop && <QuickNoteCard run={run} />}

      <section className="card" id="set-sync">
        <h2>동기화</h2>
        <p className="muted">
          데이터는 이 기기에 먼저 저장돼요. 동기화를 켜면 같은 서버에 연결된 모든 기기가 자동으로 같은 데이터를 가져요.
          {isStandalone && ' 폐쇄망처럼 서버에 연결할 수 없는 곳에서는 끄고(로컬 전용) 쓰면 돼요.'}
        </p>

        {isStandalone ? (
          <form className="server-form" onSubmit={handleSaveServer}>
            <label className="field-label block" htmlFor="server-url">동기화 서버 주소</label>
            <div className="form-row">
              <input
                id="server-url"
                className="grow"
                placeholder="예: https://내PC이름.tailnet.ts.net (비우면 로컬 전용)"
                value={serverDraft}
                onChange={(e) => {
                  setServerDraft(e.target.value)
                  setTestResult(null)
                }}
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
              />
            </div>
            <div className="form-row">
              <button type="button" className="ghost" onClick={handleTest} disabled={!serverDraft.trim() || testing}>
                {testing ? '확인 중…' : '연결 테스트'}
              </button>
              <span className="spacer" />
              {sync.config.serverUrl && (
                <button
                  type="button"
                  className="ghost danger"
                  onClick={() => {
                    setServerDraft('')
                    run(() => updateSyncConfig({ enabled: false, serverUrl: '' }))
                  }}
                >
                  로컬 전용으로
                </button>
              )}
              <button type="submit" className="primary" disabled={serverDraft.trim() === sync.config.serverUrl && active}>
                저장
              </button>
            </div>
            {testResult && <p className={testResult.ok ? 'notice' : 'error'}>{testResult.text}</p>}
          </form>
        ) : (
          <label className="check toggle-row">
            <input
              type="checkbox"
              checked={sync.config.enabled}
              onChange={(e) => run(() => updateSyncConfig({ ...sync.config, enabled: e.target.checked }))}
            />
            이 주소의 서버와 동기화
          </label>
        )}

        <dl className="kv">
          <dt>상태</dt>
          <dd className={`sync-text ${sync.status}`}>{syncLabel(sync)}</dd>
          {isStandalone && (
            <>
              <dt>서버</dt>
              <dd className="break">{sync.config.serverUrl || '없음 (로컬 전용)'}</dd>
            </>
          )}
          <dt>서버 반영 대기</dt>
          <dd>{sync.pending}개{!active && sync.pending > 0 && ' (동기화를 켜면 올라가요)'}</dd>
          <dt>마지막 동기화</dt>
          <dd>{formatDateTime(sync.lastSyncedAt)}</dd>
        </dl>
        {sync.error && <p className="error">{sync.error}</p>}
        {active && (
          <div className="form-row">
            <button className="primary" onClick={() => void syncNow()} disabled={sync.status === 'syncing'}>
              지금 동기화
            </button>
          </div>
        )}
      </section>

      {isDesktop && <AutoBackupCard run={run} />}

      <section className="card" id="set-archive">
        <h2>보관함</h2>
        <p className="muted">완료한 지 오래된 할 일·업무는 목록에서 숨겨 '🗄 보관함'으로 모아요. 검색·캘린더·주간 리뷰에는 그대로 나와요. 이 기기에만 적용돼요.</p>
        <div className="form-row">
          <span className="muted">완료 후</span>
          <NumberInput lazy min={0} max={365} value={archiveDays} onChange={setArchiveDays} aria-label="보관까지 일수" />
          <span className="muted">일 지나면 보관 (0 = 보관 안 함)</span>
        </div>
      </section>

      <section className="card" id="set-trash">
        <h2>휴지통</h2>
        <p className="muted">삭제한 할 일·업무·일정·메모는 {TRASH_DAYS}일 동안 휴지통에서 되살릴 수 있어요.</p>
        <div className="form-row">
          <button className="ghost" onClick={() => go({ tab: 'trash' })}>🗑 휴지통 열기 ({trashCount})</button>
        </div>
      </section>

      <section className="card" id="set-data">
        <h2>백업 · 데이터 옮기기</h2>
        <p className="muted">
          할 일·업무·일정·메모 전체를 JSON 파일로 저장하거나 불러와요.
          폐쇄망 PC로 반입할 때는 이 파일을 함께 가져가서 불러오면 그 상태에서 시작할 수 있어요.
          불러오면 같은 항목은 더 나중에 수정된 쪽이 남아요.
        </p>
        <div className="form-row">
          <button className="ghost" onClick={handleExport}>JSON 내보내기</button>
          <button className="ghost" onClick={() => fileInput.current?.click()}>JSON 불러오기</button>
          <input ref={fileInput} type="file" accept={jsonAccept} hidden onChange={handleImport} />
        </div>
        {message && <p className="notice break">{message}</p>}
      </section>
    </div>
  )
}
