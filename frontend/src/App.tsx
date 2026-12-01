import { useCallback, useEffect, useState } from 'react'
import ScheduleView from './components/ScheduleView'
import SettingsView from './components/SettingsView'
import SyncBadge from './components/SyncBadge'
import TodoView from './components/TodoView'
import { startSync } from './db/sync'

type Tab = 'todo' | 'schedule' | 'settings'

const TABS: { key: Tab; label: string }[] = [
  { key: 'todo', label: '할 일' },
  { key: 'schedule', label: '일정' },
  { key: 'settings', label: '설정' },
]

export default function App() {
  const [tab, setTab] = useState<Tab>('todo')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => startSync(), [])

  /** 공통 에러 처리 */
  const run = useCallback(async (fn: () => Promise<void>) => {
    try {
      setError(null)
      await fn()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }, [])

  const changeTab = (t: Tab) => {
    setError(null)
    setTab(t)
  }

  return (
    <div className={`app ${tab === 'schedule' ? 'wide' : ''}`}>
      <header className="app-header">
        <h1>Omnia</h1>
        <SyncBadge onClick={() => changeTab('settings')} />
        <span className="spacer" />
        <nav className="tabs">
          {TABS.map((t) => (
            <button
              key={t.key}
              className={`tab ${tab === t.key ? 'active' : ''}`}
              onClick={() => changeTab(t.key)}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      {error && <p className="error">{error}</p>}

      {tab === 'todo' && <TodoView run={run} />}
      {tab === 'schedule' && <ScheduleView run={run} />}
      {tab === 'settings' && <SettingsView run={run} />}
    </div>
  )
}
