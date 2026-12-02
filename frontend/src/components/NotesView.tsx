import { useMemo, useState } from 'react'
import type { Note } from '../api/note'
import { useLiveQuery } from '../db/hooks'
import { createNote, deleteNote, listLinkTargets, listNotes, toggleMemoTask, toggleNotePin, updateNote } from '../db/store'
import { countTasks } from '../lib/markdownTasks'
import type { Go } from '../lib/nav'
import { NoteLinkChips } from './NoteLinks'
import Markdown from './Markdown'
import NoteForm from './NoteForm'

interface Props {
  run: (fn: () => Promise<void>) => Promise<void>
  go: Go
  /** 이동해 온 메모 */
  focusId?: string
  /** 이동해 온 메모를 바로 수정 상태로 (업무·일정에서 '메모 쓰기') */
  edit?: boolean
}

function formatEdited(iso: string) {
  return new Date(iso).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function matches(n: Note, q: string) {
  const s = q.toLowerCase()
  return (n.title ?? '').toLowerCase().includes(s)
    || (n.content ?? '').toLowerCase().includes(s)
    || n.tags.some((t) => t.toLowerCase().includes(s))
}

export default function NotesView({ run, go, focusId, edit }: Props) {
  const notes = useLiveQuery(listNotes)
  const targetList = useLiveQuery(listLinkTargets)
  const targets = useMemo(() => targetList ?? [], [targetList])
  const targetMap = useMemo(() => new Map(targets.map((t) => [t.key, t])), [targets])
  const [query, setQuery] = useState('')
  const [tag, setTag] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(edit && focusId ? focusId : null)

  const all = useMemo(() => notes ?? [], [notes])

  /** 태그별 개수 (많은 순) */
  const tagCounts = useMemo(() => {
    const m = new Map<string, number>()
    all.forEach((n) => n.tags.forEach((t) => m.set(t, (m.get(t) ?? 0) + 1)))
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  }, [all])
  const allTags = tagCounts.map(([t]) => t)

  const shown = all.filter((n) => (!tag || n.tags.includes(tag)) && (!query.trim() || matches(n, query.trim())))
  const pinned = shown.filter((n) => n.pinned)
  const others = shown.filter((n) => !n.pinned)

  const renderCard = (n: Note) =>
    editingId === n.id ? (
      <div key={n.id} className="note-card editing" data-item-id={n.id}>
        <NoteForm
          initial={n}
          allTags={allTags}
          targets={targets}
          onSubmit={async (input) => {
            await run(() => updateNote(n.id, input))
            setEditingId(null)
          }}
          onCancel={() => setEditingId(null)}
        />
      </div>
    ) : (
      <article key={n.id} className={`note-card ${n.pinned ? 'pinned' : ''}`} data-item-id={n.id}>
        <div className="note-body" onClick={() => setEditingId(n.id)} title="눌러서 수정">
          {n.title && <h3 className="note-title">{n.title}</h3>}
          <Markdown text={n.content} className="note-preview" onToggleTask={(i) => void toggleMemoTask('notes', n.id, 'content', i)} />
        </div>
        {n.tags.length > 0 && (
          <div className="note-tags">
            {n.tags.map((t) => (
              <button key={t} className="tag" onClick={() => setTag(t)}>#{t}</button>
            ))}
          </div>
        )}
        <NoteLinkChips links={n.links} targets={targetMap} go={go} />
        <div className="note-foot">
          <span className="muted small-text">{formatEdited(n.editedAt)}</span>
          {countTasks(n.content).total > 0 && (
            <span className="badge progress">☑ {countTasks(n.content).done}/{countTasks(n.content).total}</span>
          )}
          <span className="spacer" />
          <button className="ghost small" onClick={() => run(() => toggleNotePin(n.id))} title={n.pinned ? '고정 해제' : '고정'}>
            {n.pinned ? '📌 해제' : '📌'}
          </button>
          <button className="ghost small" onClick={() => setEditingId(n.id)}>수정</button>
          <button className="ghost small danger" onClick={() => run(() => deleteNote(n.id))}>삭제</button>
        </div>
      </article>
    )

  return (
    <>
      <p className="muted section-meta">메모 {all.length}개</p>

      <NoteForm
        key={tag ?? ''}
        allTags={allTags}
        defaultTags={tag ? [tag] : []}
        submitLabel="추가"
        targets={targets}
        onSubmit={(input) => run(() => createNote(input))}
      />

      <div className="filter-bar">
        <input
          className="search"
          type="search"
          placeholder="메모 검색 (제목·내용·태그)"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {tagCounts.length > 0 && (
        <div className="chips tag-filter">
          <button className={`chip ${tag === null ? 'active' : ''}`} onClick={() => setTag(null)}>전체</button>
          {tagCounts.map(([t, count]) => (
            <button key={t} className={`chip ${tag === t ? 'active' : ''}`} onClick={() => setTag(tag === t ? null : t)}>
              #{t} <span className="chip-count">{count}</span>
            </button>
          ))}
        </div>
      )}

      {notes === undefined ? (
        <p className="muted">불러오는 중…</p>
      ) : shown.length === 0 ? (
        <p className="muted empty">{all.length === 0 ? '메모가 없어요. 위에서 추가해보세요.' : '조건에 맞는 메모가 없어요.'}</p>
      ) : (
        <>
          {pinned.length > 0 && (
            <>
              <h3 className="panel-sub">📌 고정</h3>
              <div className="note-grid">{pinned.map(renderCard)}</div>
            </>
          )}
          {others.length > 0 && (
            <>
              {pinned.length > 0 && <h3 className="panel-sub">메모</h3>}
              <div className="note-grid">{others.map(renderCard)}</div>
            </>
          )}
        </>
      )}
    </>
  )
}
