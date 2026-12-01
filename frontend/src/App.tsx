import { useCallback, useState } from 'react'
import ScheduleView from './components/ScheduleView'
import TodoView from './components/TodoView'

type Tab = 'todo' | 'schedule'

const TABS: { key: Tab; label: string }[] = [
  { key: 'todo', label: '할 일' },
  { key: 'schedule', label: '일정' },
]

export default function App() {
  const [tab, setTab] = useState<Tab>('todo')
  const [error, setError] = useState<string | null>(null)

  /** API 호출 공통 에러 처리 */
  const run = useCallback(async (fn: () => Promise<void>) => {
    try {
      setError(null)
      await fn()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }, [])

  return (
    <div className={`app ${tab === 'schedule' ? 'wide' : ''}`}>
      <header className="app-header">
        <h1>Omnia</h1>
        <nav className="tabs">
          {TABS.map((t) => (
            <button
              key={t.key}
              className={`tab ${tab === t.key ? 'active' : ''}`}
              onClick={() => { setError(null); setTab(t.key) }}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      {error && <p className="error">{error}</p>}

      {tab === 'todo' ? <TodoView run={run} /> : <ScheduleView run={run} />}
    </div>
  )
}
