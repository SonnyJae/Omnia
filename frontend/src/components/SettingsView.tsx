import { useRef, useState, type ChangeEvent } from 'react'
import { useSyncState } from '../db/hooks'
import { exportAll, importAll } from '../db/store'
import { syncLabel, syncNow } from '../db/sync'

interface Props {
  run: (fn: () => Promise<void>) => Promise<void>
}

function formatDateTime(iso: string | null) {
  if (!iso) return '아직 없음'
  return new Date(iso).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })
}

function backupFileName() {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `omnia-backup-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.json`
}

export default function SettingsView({ run }: Props) {
  const sync = useSyncState()
  const fileInput = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState<string | null>(null)

  const handleExport = () => run(async () => {
    const data = await exportAll()
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = backupFileName()
    a.click()
    URL.revokeObjectURL(url)
    const live = (xs: { deleted: boolean }[]) => xs.filter((x) => !x.deleted).length
    setMessage(`내보냈어요: 할 일 ${live(data.todos)}개, 일정 ${live(data.schedules)}개, `
      + `업무 ${live(data.assignments)}개, 메모 ${live(data.notes)}개`)
  })

  const handleImport = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = '' // 같은 파일을 다시 고를 수 있도록
    if (!file) return
    run(async () => {
      let data: unknown
      try {
        data = JSON.parse(await file.text())
      } catch {
        throw new Error('JSON 파일을 읽을 수 없습니다.')
      }
      const r = await importAll(data)
      setMessage(`불러왔어요: 새 항목 ${r.added}개, 갱신 ${r.updated}개, 건너뜀 ${r.skipped}개`)
    })
  }

  return (
    <div className="settings">
      <section className="card">
        <h2>동기화</h2>
        <p className="muted">
          데이터는 이 기기에 먼저 저장되고, 서버에 연결되면 자동으로 동기화돼요.
          오프라인에서도 그대로 사용할 수 있어요.
        </p>
        <dl className="kv">
          <dt>상태</dt>
          <dd className={`sync-text ${sync.status}`}>{syncLabel(sync)}</dd>
          <dt>서버 반영 대기</dt>
          <dd>{sync.pending}개</dd>
          <dt>마지막 동기화</dt>
          <dd>{formatDateTime(sync.lastSyncedAt)}</dd>
        </dl>
        {sync.error && <p className="error">{sync.error}</p>}
        <div className="form-row">
          <button className="primary" onClick={() => void syncNow()} disabled={sync.status === 'syncing'}>
            지금 동기화
          </button>
        </div>
      </section>

      <section className="card">
        <h2>백업</h2>
        <p className="muted">
          이 기기의 할 일·업무·일정·메모를 JSON 파일로 저장하거나 불러와요.
          불러오면 같은 항목은 더 나중에 수정된 쪽이 남고, 다음 동기화 때 서버에도 반영돼요.
        </p>
        <div className="form-row">
          <button className="ghost" onClick={handleExport}>JSON 내보내기</button>
          <button className="ghost" onClick={() => fileInput.current?.click()}>JSON 불러오기</button>
          <input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={handleImport} />
        </div>
        {message && <p className="notice">{message}</p>}
      </section>
    </div>
  )
}
