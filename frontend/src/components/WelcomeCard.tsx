import { useRef, useState, type ChangeEvent } from 'react'
import { importFromFile, importMessage } from '../lib/backup'
import type { Go } from '../lib/nav'
import { isDesktop } from '../lib/platform'

interface Props {
  run: (fn: () => Promise<void>) => Promise<void>
  go: Go
  onDismiss: () => void
}

/** 첫 실행(데이터가 하나도 없을 때) 안내: 백업 파일로 시작 / 서버 연결 / 빈 상태로 시작 */
export default function WelcomeCard({ run, go, onDismiss }: Props) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState<string | null>(null)

  const handleFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    run(async () => setMessage(importMessage(await importFromFile(file))))
  }

  return (
    <section className="card welcome">
      <h2>Omnia를 시작해요 👋</h2>
      <p className="muted">
        이 기기에는 아직 데이터가 없어요. 다른 기기에서 내보낸 <b>백업 파일(JSON)</b>이 있으면 그 상태에서 바로 시작할 수 있어요.
      </p>
      <div className="welcome-actions">
        <button className="primary" onClick={() => fileInput.current?.click()}>📂 백업 파일로 시작하기</button>
        {isDesktop && (
          <button className="ghost" onClick={() => go({ tab: 'settings' })}>🔗 동기화 서버 연결하기</button>
        )}
        <button className="ghost" onClick={onDismiss}>빈 상태로 시작</button>
      </div>
      <input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={handleFile} />
      {message && <p className="notice">{message}</p>}
    </section>
  )
}
