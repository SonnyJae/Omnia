import { useEffect, useState, type ReactNode } from 'react'
import { STATUS_LABEL } from '../api/assignment'
import { scheduleDay, searchAll, type SearchResult } from '../db/store'
import { formatDayTitle, timePart } from '../lib/date'
import type { Go } from '../lib/nav'
import { plainNote } from '../lib/photoText'

interface Props {
  go: Go
  /** 검색 결과로 이동했다가 돌아와도 유지되도록 상위(App)에서 보관 */
  query: string
  onQuery: (q: string) => void
}

const DEBOUNCE_MS = 150

const words = (q: string) => q.toLowerCase().split(/\s+/).filter(Boolean)

/** 검색어를 <mark> 로 강조 */
function highlight(text: string, q: string): ReactNode {
  const ws = words(q).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  if (!ws.length || !text) return text
  const parts = text.split(new RegExp(`(${ws.join('|')})`, 'gi'))
  return parts.map((p, i) => (i % 2 === 1 ? <mark key={i}>{p}</mark> : p))
}

/** 긴 본문에서 검색어 주변만 잘라 보여주기 */
function snippet(text: string | null | undefined, q: string, radius = 40): string | null {
  if (!text) return null
  const flat = text.replace(/\s+/g, ' ')
  const lower = flat.toLowerCase()
  const idx = Math.min(...words(q).map((w) => lower.indexOf(w)).filter((i) => i >= 0))
  if (!Number.isFinite(idx)) return null
  const start = Math.max(0, idx - radius)
  const end = Math.min(flat.length, idx + radius * 2)
  return `${start > 0 ? '…' : ''}${flat.slice(start, end)}${end < flat.length ? '…' : ''}`
}

function Group({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  if (!count) return null
  return (
    <section>
      <h3 className="panel-sub">{title} <span className="chip-count">{count}</span></h3>
      <ul className="todo-list compact search-results">{children}</ul>
    </section>
  )
}

const RECENT_KEY = 'omnia.recentSearches'
const RECENT_MAX = 8

function readRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, RECENT_MAX) : []
  } catch {
    return []
  }
}

function saveRecent(list: string[]) {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(list)) } catch { /* 무시 */ }
}

export default function SearchView({ go, query, onQuery: setQuery }: Props) {
  const [found, setFound] = useState<SearchResult | null>(null)
  const [recent, setRecent] = useState(readRecent)
  // 검색어를 지우면 이전 결과는 보여주지 않는다 (상태를 비우는 대신 렌더링에서 판단)
  const result = query.trim() ? found : null

  useEffect(() => {
    const q = query.trim()
    if (!q) return
    let alive = true
    const timer = setTimeout(() => {
      searchAll(q).then((r) => {
        if (!alive) return
        setFound(r)
        // 결과가 있는 검색어만 최근 검색어로 (두 글자 이상)
        const hits = r.todos.length + r.assignments.length + r.schedules.length + r.notes.length
        if (q.length >= 2 && hits > 0) {
          setRecent((cur) => {
            const next = [q, ...cur.filter((x) => x !== q)].slice(0, RECENT_MAX)
            saveRecent(next)
            return next
          })
        }
      }).catch((e) => console.error('검색 실패', e))
    }, DEBOUNCE_MS)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [query])

  const total = result ? result.todos.length + result.assignments.length + result.schedules.length + result.notes.length : 0

  const row = (key: string, onClick: () => void, title: ReactNode, meta: ReactNode, body?: string | null) => (
    <li key={key} className="todo-item search-row" onClick={onClick}>
      <div className="search-title">{title}</div>
      <div className="search-meta">{meta}</div>
      {body && <div className="search-body">{highlight(body, query)}</div>}
    </li>
  )

  return (
    <div className="search">
      <input
        className="title-input search-input"
        type="search"
        placeholder="할 일·업무·일정·메모 전체 검색"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        autoFocus
      />
      {!query.trim() ? (
        <>
          {recent.length > 0 && (
            <div className="recent-searches">
              <h3 className="panel-sub">최근 검색어</h3>
              <div className="chips">
                {recent.map((r) => <button key={r} className="chip" onClick={() => setQuery(r)}>{r}</button>)}
                <button className="ghost small" onClick={() => { setRecent([]); saveRecent([]) }}>지우기</button>
              </div>
            </div>
          )}
          <p className="muted empty">할 일·업무·일정·메모의 제목, 내용, 지시자, 장소, 태그, 체크리스트까지 함께 찾아요. 띄어쓰기로 여러 단어를 넣으면 모두 들어 있는 항목만 나와요.</p>
        </>
      ) : result && total === 0 ? (
        <p className="muted empty">‘{query.trim()}’에 대한 결과가 없어요.</p>
      ) : result && (
        <>
          <p className="muted section-meta">검색 결과 {total}건</p>

          <Group title="업무" count={result.assignments.length}>
            {result.assignments.map((a) => row(
              a.id,
              () => go({ tab: 'assignment', id: a.id }),
              highlight(a.title, query),
              <>
                <span className={`status-tag st-${a.status.toLowerCase()}`}>{STATUS_LABEL[a.status]}</span>
                {' '}👤 {highlight(a.requester, query)}{a.dueDate && ` · 기한 ${a.dueDate.slice(5).replace('-', '/')}`}
              </>,
              snippet([a.instructions, a.result, ...a.checklist.map((c) => c.text)].filter(Boolean).join(' / '), query),
            ))}
          </Group>

          <Group title="할 일" count={result.todos.length}>
            {result.todos.map((t) => row(
              t.id,
              () => go({ tab: 'todo', id: t.id }),
              <>{t.done && '☑ '}{highlight(t.title, query)}</>,
              <>{t.done ? '완료' : '미완료'}{t.dueDate && ` · 마감 ${t.dueDate.slice(5).replace('-', '/')}`}</>,
              snippet(t.memo, query),
            ))}
          </Group>

          <Group title="일정" count={result.schedules.length}>
            {result.schedules.map((s) => row(
              s.id,
              () => go({ tab: 'schedule', id: s.id, date: scheduleDay(s) }),
              highlight(s.title, query),
              <>
                {s.recurrence && '🔁 '}{formatDayTitle(scheduleDay(s))}{!s.allDay && ` ${timePart(s.startAt)}`}
                {s.location && <> · 📍 {highlight(s.location, query)}</>}
              </>,
              snippet(s.memo, query),
            ))}
          </Group>

          <Group title="메모" count={result.notes.length}>
            {result.notes.map((n) => row(
              n.id,
              () => go({ tab: 'note', id: n.id }),
              <>{n.pinned && '📌 '}{highlight(n.title || '(제목 없음)', query)}</>,
              n.tags.length ? n.tags.map((t) => `#${t}`).join(' ') : '태그 없음',
              snippet(plainNote(n.content), query),
            ))}
          </Group>
        </>
      )}
    </div>
  )
}
