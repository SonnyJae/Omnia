import { useState, useSyncExternalStore } from 'react'
import { useLiveQuery } from '../db/hooks'
import {
  createAssignment, deleteAssignment, listAssignments, listNotes, listRequesters, moveAssignmentStatus, setAssignmentStatus,
} from '../db/store'
import { getArchiveDays, isArchived, subscribeArchive } from '../lib/archive'
import { isOverdue } from '../lib/due'
import type { Go } from '../lib/nav'
import { countTags } from '../lib/tags'
import AssignmentBoard from './AssignmentBoard'
import AssignmentForm from './AssignmentForm'
import AssignmentItem from './AssignmentItem'
import { AssignmentDetail, type DetailMode } from './ItemDetail'
import { TagFilter } from './TagInput'

interface Props {
  run: (fn: () => Promise<void>) => Promise<void>
  go: Go
  /** 검색 등에서 특정 업무로 이동해 왔을 때: 목록 보기 + 완료 업무도 보이도록 '전체'로 시작 */
  focusId?: string
  /** 다른 화면에서 태그를 눌러 왔을 때 */
  initialTag?: string
}

type Filter = 'active' | 'done' | 'all'
type View = 'list' | 'board'

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'active', label: '진행 중' },
  { key: 'done', label: '완료' },
  { key: 'all', label: '전체' },
]

const VIEW_KEY = 'omnia.assignmentView'
const readView = (): View => {
  try { return localStorage.getItem(VIEW_KEY) === 'board' ? 'board' : 'list' } catch { return 'list' }
}

export default function AssignmentView({ run, go, focusId, initialTag }: Props) {
  const assignments = useLiveQuery(listAssignments)
  const requesters = useLiveQuery(listRequesters) ?? []
  const notes = useLiveQuery(listNotes) ?? []
  const archiveDays = useSyncExternalStore(subscribeArchive, getArchiveDays)
  const [view, setViewState] = useState<View>(() => (focusId ? 'list' : readView()))
  const [filter, setFilter] = useState<Filter>(focusId ? 'all' : 'active')
  const [requester, setRequester] = useState('')
  const [tag, setTag] = useState<string | null>(initialTag ?? null)
  const [showArchive, setShowArchive] = useState(false)
  /** 상세 창 (이동해 온 업무는 바로 연다) */
  const [viewer, setViewer] = useState<{ id: string; mode: DetailMode } | null>(focusId ? { id: focusId, mode: 'view' } : null)

  const setView = (v: View) => {
    setViewState(v)
    try { localStorage.setItem(VIEW_KEY, v) } catch { /* 무시 */ }
  }

  const all = assignments ?? []
  const active = all.filter((a) => a.status !== 'DONE')
  const overdue = active.filter((a) => isOverdue(a.dueDate, false)).length
  const tagCounts = countTags(all)
  const allTags = tagCounts.map(([t]) => t)
  const archived = (a: (typeof all)[number]) => isArchived(a, a.status === 'DONE')
  const archivedCount = all.filter(archived).length

  // 지시자·태그 조건 + 보관함 (보관함을 보는 중이면 보관된 것만, 아니면 보관된 것 숨김)
  const scoped = all
    .filter((a) => !requester || a.requester === requester)
    .filter((a) => !tag || a.tags?.includes(tag))
    .filter((a) => (showArchive ? archived(a) : !archived(a)))

  const shown = scoped
    .filter((a) => showArchive || view === 'board' || filter === 'all' || (filter === 'done') === (a.status === 'DONE'))
    // 완료 목록은 최근 완료 순이 보기 편하다
    .sort((a, b) => (filter === 'done' || showArchive
      ? (b.completedAt ?? b.editedAt).localeCompare(a.completedAt ?? a.editedAt)
      : 0))

  return (
    <>
      <p className="muted section-meta">
        진행 중 {active.length}건{overdue > 0 && <span className="overdue-text"> · 기한 지남 {overdue}건</span>}
      </p>

      <AssignmentForm
        key={tag ?? ''}
        requesters={requesters}
        allTags={allTags}
        defaultTags={tag ? [tag] : []}
        onSubmit={(input) => run(() => createAssignment(input))}
      />

      <div className="filter-bar">
        <div className="segmented small" role="radiogroup" aria-label="보기 방식">
          <button role="radio" aria-checked={view === 'list'} className={view === 'list' ? 'active' : ''} onClick={() => setView('list')}>☰ 목록</button>
          <button role="radio" aria-checked={view === 'board'} className={view === 'board' ? 'active' : ''} onClick={() => setView('board')}>▦ 칸반</button>
        </div>
        {view === 'list' && !showArchive && (
          <div className="chips">
            {FILTERS.map((f) => (
              <button key={f.key} className={`chip ${filter === f.key ? 'active' : ''}`} onClick={() => setFilter(f.key)}>
                {f.label}
              </button>
            ))}
          </div>
        )}
        {requesters.length > 0 && (
          <select value={requester} onChange={(e) => setRequester(e.target.value)} aria-label="지시자별 보기">
            <option value="">지시자 전체</option>
            {requesters.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        )}
        {(archivedCount > 0 || showArchive) && (
          <button className={`chip ${showArchive ? 'active' : ''}`} onClick={() => setShowArchive((v) => !v)} title={`완료 후 ${archiveDays}일 지난 업무`}>
            🗄 보관함 {archivedCount}
          </button>
        )}
      </div>
      <TagFilter counts={tagCounts} value={tag} onChange={setTag} />
      {showArchive && <p className="muted small-text">완료한 지 {archiveDays}일이 지난 업무예요. (설정에서 기간을 바꿀 수 있어요)</p>}

      {assignments === undefined ? (
        <p className="muted">불러오는 중…</p>
      ) : view === 'board' ? (
        <AssignmentBoard
          assignments={shown}
          onMove={(id, status) => void run(() => moveAssignmentStatus(id, status))}
          onOpen={(id) => setViewer({ id, mode: 'view' })}
          onTag={setTag}
        />
      ) : shown.length === 0 ? (
        <p className="muted empty">
          {all.length === 0 ? '지시받은 업무가 없어요. 위에서 추가해보세요.' : '조건에 맞는 업무가 없어요.'}
        </p>
      ) : (
        <ul className="todo-list">
          {shown.map((a) => {
            const linkCount = notes.filter((n) => n.links?.includes(`assignments:${a.id}`)).length
            return (
              <AssignmentItem
                key={a.id}
                assignment={a}
                onStatus={(status) => run(() => setAssignmentStatus(a.id, status))}
                onOpen={() => setViewer({ id: a.id, mode: 'view' })}
                onEdit={() => setViewer({ id: a.id, mode: 'edit' })}
                onDelete={() => run(() => deleteAssignment(a.id))}
                onTag={setTag}
                linkCount={linkCount}
              />
            )
          })}
        </ul>
      )}

      {viewer && all.find((a) => a.id === viewer.id) && (
        <AssignmentDetail
          assignment={all.find((a) => a.id === viewer.id)!}
          mode={viewer.mode}
          setMode={(mode) => setViewer({ id: viewer.id, mode })}
          onClose={() => setViewer(null)}
          run={run}
          go={go}
          notes={notes}
          requesters={requesters}
          allTags={allTags}
          onTag={setTag}
        />
      )}
    </>
  )
}
