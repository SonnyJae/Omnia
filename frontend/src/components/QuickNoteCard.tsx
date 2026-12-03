import { useEffect, useState } from 'react'
import { desktop, type QuickShortcut } from '../lib/platform'

/** 설정: 빠른 메모 단축키 (데스크톱) */
export default function QuickNoteCard({ run }: { run: (fn: () => Promise<void>) => Promise<void> }) {
  const [state, setState] = useState<QuickShortcut | null>(null)
  useEffect(() => { void desktop?.getQuickShortcut?.().then(setState) }, [])
  if (!state) return null

  return (
    <section className="card" id="set-quick">
      <h2>빠른 메모</h2>
      <p className="muted">다른 프로그램을 쓰는 중에도 단축키를 누르면 작은 메모 창이 떠요. Omnia 가 트레이에 켜져 있어야 해요.</p>
      <div className="form-row">
        <label className="field-label wide" htmlFor="quick-shortcut">단축키</label>
        <select
          id="quick-shortcut"
          value={state.shortcut}
          onChange={(e) => {
            const next = e.target.value
            void run(async () => setState((await desktop?.setQuickShortcut?.(next)) ?? state))
          }}
        >
          {state.options.map((o) => <option key={o} value={o}>{o.replace('Control', 'Ctrl').replaceAll('+', ' + ')}</option>)}
          <option value="">사용 안 함</option>
        </select>
      </div>
      {!state.ok && <p className="error">다른 프로그램이 이미 쓰는 단축키예요. 다른 것을 골라 주세요.</p>}
    </section>
  )
}
