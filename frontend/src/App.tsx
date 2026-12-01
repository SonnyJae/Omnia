import { useCallback, useEffect, useState } from 'react'
import AssignmentView from './components/AssignmentView'
import NotesView from './components/NotesView'
import ScheduleView from './components/ScheduleView'
import SettingsView from './components/SettingsView'
import SyncBadge from './components/SyncBadge'
import TodoView from './components/TodoView'
import { startSync } from './db/sync'

type Tab = 'todo' | 'assignment' | 'schedule' | 'note' | 'settings'

/** 하단(모바일)/상단 탭. 설정은 헤더의 ⚙ 버튼으로 */
const TABS: { key: Tab; label: string }[] = [
  { key: 'todo', label: '할 일' },
  { key: 'assignment', label: '업무' },
  { key: 'schedule', label: '일정' },
  { key: 'note', label: '메모' },
]

/** 넓은 화면을 쓰는 탭 */
const WIDE: Tab[] = ['schedule', 'note']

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
    <div className={`app ${WIDE.includes(tab) ? 'wide' : ''}`}>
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
        <button
          className={`ghost icon-btn ${tab === 'settings' ? 'active' : ''}`}
          onClick={() => changeTab('settings')}
          aria-label="설정"
          title="설정"
        >
          ⚙
        </button>
      </header>

      {error && <p className="error">{error}</p>}

      {tab === 'todo' && <TodoView run={run} />}
      {tab === 'assignment' && <AssignmentView run={run} />}
      {tab === 'schedule' && <ScheduleView run={run} />}
      {tab === 'note' && <NotesView run={run} />}
      {tab === 'settings' && <SettingsView run={run} />}
    </div>
  )
}
