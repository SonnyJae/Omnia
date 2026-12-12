import { useCallback, useEffect, useRef, useState } from 'react'
import AssignmentView from './components/AssignmentView'
import NotesView from './components/NotesView'
import ReviewView from './components/ReviewView'
import ScheduleView from './components/ScheduleView'
import SearchView from './components/SearchView'
import SettingsView from './components/SettingsView'
import SyncBadge from './components/SyncBadge'
import TodayView from './components/TodayView'
import TodoView from './components/TodoView'
import TrashView from './components/TrashView'
import UndoToast from './components/UndoToast'
import { useTheme } from './db/hooks'
import { cleanFiles } from './db/store'
import { startSync } from './db/sync'
import { startAutoBackup } from './lib/autoBackup'
import { onBack, startBackButton } from './lib/backButton'
import { startNotifier } from './lib/notifier'
import { desktop } from './lib/platform'
import type { NavTarget, Tab } from './lib/nav'
import { keyHint, startShortcuts, TAB_KEYS } from './lib/shortcuts'
import { toggleTheme } from './lib/theme'

/** 하단(모바일)/상단 탭. 검색·설정은 헤더 아이콘으로 */
const TABS: { key: Tab; label: string }[] = [
  { key: 'today', label: '오늘' },
  { key: 'todo', label: '할 일' },
  { key: 'assignment', label: '업무' },
  { key: 'schedule', label: '일정' },
  { key: 'note', label: '메모' },
]

const FLASH_MS = 1600
const FIND_RETRY_FRAMES = 30

interface NavState extends NavTarget {
  seq: number
  /** 뒤로가기로 돌아갈 화면들 (오늘 화면이 맨 처음) */
  back: NavTarget[]
}

export default function App() {
  const [nav, setNav] = useState<NavState>({ tab: 'today', seq: 0, back: [] })
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const theme = useTheme()
  const tab = nav.tab

  useEffect(() => startSync(), [])
  useEffect(() => { void cleanFiles() }, [])
  // 데스크톱: 정한 주기마다 자동 백업
  useEffect(() => startAutoBackup(), [])

  /** 공통 에러 처리 */
  const run = useCallback(async (fn: () => Promise<void>) => {
    try {
      setError(null)
      await fn()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }, [])

  /** 화면 이동 (seq 로 같은 탭 재이동도 새로 그리게) */
  const go = useCallback((target: NavTarget) => {
    setError(null)
    setNav((prev) => ({
      ...target,
      seq: prev.seq + 1,
      // 열었던 항목(id)은 빼고 화면만 기억
      back: target.tab === 'today' ? [] : [...prev.back, { tab: prev.tab, date: prev.date, tag: prev.tag }].filter((t) => t.tab !== target.tab),
    }))
  }, [])

  // 안드로이드 뒤로가기: 이전 화면으로
  const navNow = useRef(nav)
  useEffect(() => { navNow.current = nav })
  useEffect(() => startBackButton(), [])
  useEffect(() => onBack(() => {
    const { back, seq } = navNow.current
    const target = back.at(-1)
    if (!target) return false
    setError(null)
    setNav({ ...target, seq: seq + 1, back: back.slice(0, -1) })
    return true
  }), [])

  // 알림 (데스크톱 토스트 / 안드로이드 예약 / 브라우저) — 누르면 해당 화면으로
  useEffect(() => startNotifier(go), [go])
  // 데스크톱: 키보드 단축키
  useEffect(() => startShortcuts(go), [go])
  useEffect(() => desktop?.onNavigate?.((target) => go(target as NavTarget)), [go])

  // 이동 대상 항목으로 스크롤 + 잠깐 강조 (데이터가 비동기로 그려지므로 몇 프레임 재시도)
  useEffect(() => {
    if (!nav.id) return
    let frame = 0
    let raf = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    const find = () => {
      const el = document.querySelector<HTMLElement>(`[data-item-id="${nav.id}"]`)
      if (el) {
        el.scrollIntoView({ block: 'center', behavior: 'smooth' })
        el.classList.add('flash')
        timer = setTimeout(() => el.classList.remove('flash'), FLASH_MS)
      } else if (frame++ < FIND_RETRY_FRAMES) {
        raf = requestAnimationFrame(find)
      }
    }
    raf = requestAnimationFrame(find)
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(timer)
    }
  }, [nav])

  const viewKey = `${tab}-${nav.seq}`

  return (
    <div className="app">
      <header className="app-header">
        <h1 onClick={() => go({ tab: 'today' })} className="brand">Omnia</h1>
        <SyncBadge onClick={() => go({ tab: 'settings' })} />
        <span className="spacer" />
        <nav className="tabs">
          {TABS.map((t) => (
            <button key={t.key} className={`tab ${tab === t.key ? 'active' : ''}`} onClick={() => go({ tab: t.key })} title={keyHint(String(TAB_KEYS.indexOf(t.key) + 1))}>
              {t.label}
            </button>
          ))}
        </nav>
        <button
          className="ghost icon-btn"
          onClick={toggleTheme}
          aria-label={theme.dark ? '라이트 모드로' : '다크 모드로'}
          title={theme.dark ? '라이트 모드로' : '다크 모드로'}
        >
          {theme.dark ? '☀️' : '🌙'}
          <span className="side-label">{theme.dark ? '라이트 모드' : '다크 모드'}</span>
        </button>
        <button
          className={`ghost icon-btn desk-only ${tab === 'review' ? 'active' : ''}`}
          onClick={() => go({ tab: 'review' })}
          aria-label="주간 리뷰"
          title="주간 리뷰"
        >
          📋<span className="side-label">주간 리뷰</span>
        </button>
        <button
          className={`ghost icon-btn ${tab === 'search' ? 'active' : ''}`}
          onClick={() => go({ tab: 'search' })}
          aria-label="검색"
          title={['검색', keyHint('F')].filter(Boolean).join(' · ')}
        >
          🔍<span className="side-label">검색</span>
        </button>
        <button
          className={`ghost icon-btn ${tab === 'settings' ? 'active' : ''}`}
          onClick={() => go({ tab: 'settings' })}
          aria-label="설정"
          title="설정"
        >
          ⚙<span className="side-label">설정</span>
        </button>
      </header>

      <main className="app-main">

      {error && <p className="error">{error}</p>}

      {tab === 'today' && <TodayView key={viewKey} run={run} go={go} />}
      {tab === 'review' && <ReviewView key={viewKey} run={run} go={go} />}
      {tab === 'todo' && <TodoView key={viewKey} run={run} focusId={nav.id} initialTag={nav.tag} />}
      {tab === 'assignment' && <AssignmentView key={viewKey} run={run} go={go} focusId={nav.id} initialTag={nav.tag} />}
      {tab === 'schedule' && <ScheduleView key={viewKey} run={run} go={go} initialDate={nav.date} focusId={nav.id} />}
      {tab === 'note' && <NotesView key={viewKey} run={run} go={go} focusId={nav.id} newNote={nav.newNote} />}
      {tab === 'search' && <SearchView go={go} query={searchQuery} onQuery={setSearchQuery} />}
      {tab === 'settings' && <SettingsView run={run} go={go} />}
      {tab === 'trash' && <TrashView key={viewKey} run={run} go={go} />}

      </main>

      <UndoToast run={run} />
    </div>
  )
}
