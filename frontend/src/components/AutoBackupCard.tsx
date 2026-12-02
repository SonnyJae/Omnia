import { useEffect, useState, useSyncExternalStore } from 'react'
import {
  INTERVAL_LABEL, KEEP_MAX, backupNow, getBackupSettings, getBackupState, setBackupSettings, subscribeBackup,
  type BackupInterval,
} from '../lib/autoBackup'
import { desktop } from '../lib/platform'

interface Props {
  run: (fn: () => Promise<void>) => Promise<void>
}

const INTERVALS = Object.keys(INTERVAL_LABEL) as BackupInterval[]

function formatDateTime(iso: string | null) {
  if (!iso) return '아직 없음'
  return new Date(iso).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })
}

/** 설정 → 자동 백업 (설치형 데스크톱 앱에서만 보임) */
export default function AutoBackupCard({ run }: Props) {
  const s = useSyncExternalStore(subscribeBackup, getBackupSettings)
  const state = useSyncExternalStore(subscribeBackup, getBackupState)
  const [defaultFolder, setDefaultFolder] = useState('')
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    void desktop?.defaultBackupFolder?.().then(setDefaultFolder)
  }, [])

  const folder = s.folder || defaultFolder

  return (
    <section className="card" id="set-backup">
      <h2>자동 백업</h2>
      <p className="muted">
        정한 주기마다 전체 데이터를 이 PC 폴더에 JSON 파일로 저장해요. 바뀐 내용이 없으면 건너뛰어요.
        되돌릴 때는 아래 '백업 · 데이터 옮기기'의 JSON 불러오기로 그 파일을 고르면 돼요.
      </p>

      <div className="form-row">
        <span className="field-label wide">주기</span>
        <div className="segmented" role="radiogroup" aria-label="자동 백업 주기">
          {INTERVALS.map((i) => (
            <button
              key={i}
              role="radio"
              aria-checked={s.interval === i}
              className={s.interval === i ? 'active' : ''}
              onClick={() => setBackupSettings({ ...s, interval: i })}
            >
              {INTERVAL_LABEL[i]}
            </button>
          ))}
        </div>
      </div>

      <div className="form-row">
        <span className="field-label wide">보관</span>
        <input
          type="number"
          className="interval-input"
          min={1}
          max={KEEP_MAX}
          value={s.keep}
          onChange={(e) => setBackupSettings({ ...s, keep: Number(e.target.value) || 1 })}
          aria-label="보관 개수"
        />
        <span className="muted small-text">개 (오래된 것부터 지움)</span>
      </div>

      <div className="form-row">
        <span className="field-label wide">폴더</span>
        <span className="break grow small-text">{folder}</span>
        <button
          className="ghost small"
          onClick={() => run(async () => {
            const picked = await desktop?.chooseFolder?.(folder)
            if (picked) setBackupSettings({ ...s, folder: picked === defaultFolder ? '' : picked })
          })}
        >
          바꾸기
        </button>
        {s.folder && <button className="ghost small" onClick={() => setBackupSettings({ ...s, folder: '' })}>기본 폴더로</button>}
      </div>

      <dl className="kv">
        <dt>마지막 백업</dt>
        <dd>{formatDateTime(state.lastAt)}</dd>
        {state.lastPath && (
          <>
            <dt>파일</dt>
            <dd className="break">{state.lastPath}</dd>
          </>
        )}
      </dl>
      {state.error && <p className="error">백업 실패: {state.error}</p>}

      <div className="form-row">
        <button
          className="primary"
          onClick={() => run(async () => {
            const path = await backupNow(true)
            setMessage(path ? `저장했어요: ${path}` : null)
          })}
        >
          지금 백업
        </button>
        <button className="ghost" onClick={() => run(async () => { await desktop?.openFolder?.(s.folder) })}>폴더 열기</button>
      </div>
      {message && <p className="notice break">{message}</p>}
    </section>
  )
}
