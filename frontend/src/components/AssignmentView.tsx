import { useState } from 'react'
import { useLiveQuery } from '../db/hooks'
import {
  createAssignment, deleteAssignment, listAssignments, listRequesters, setAssignmentStatus, toggleChecklistItem,
  updateAssignment,
} from '../db/store'
import { isOverdue } from '../lib/due'
import AssignmentForm from './AssignmentForm'
import AssignmentItem from './AssignmentItem'
import { countTags } from '../lib/tags'
import { TagFilter } from './TagInput'

interface Props {
  run: (fn: () => Promise<void>) => Promise<void>
  /** 검색 등에서 특정 업무로 이동해 왔을 때: 완료 업무도 보이도록 '전체'로 시작 */
  focusId?: string
}

type Filter = 'active' | 'done' | 'all'

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'active', label: '진행 중' },
  { key: 'done', label: '완료' },
  { key: 'all', label: '전체' },
]

export default function AssignmentView({ run, focusId }: Props) {
  const assignments = useLiveQuery(listAssignments)
  const requesters = useLiveQuery(listRequesters) ?? []
  const [filter, setFilter] = useState<Filter>(focusId ? 'all' : 'active')
  const [requester, setRequester] = useState('')
  const [tag, setTag] = useState<string | null>(null)

  const all = assignments ?? []
  const active = all.filter((a) => a.status !== 'DONE')
  const overdue = active.filter((a) => isOverdue(a.dueDate, false)).length
  const tagCounts = countTags(all)
  const allTags = tagCounts.map(([t]) => t)

  const shown = all
    .filter((a) => filter === 'all' || (filter === 'done') === (a.status === 'DONE'))
    .filter((a) => !requester || a.requester === requester)
    .filter((a) => !tag || a.tags?.includes(tag))
    // 완료 목록은 최근 수정 순이 보기 편하다
    .sort((a, b) => (filter === 'done' ? b.editedAt.localeCompare(a.editedAt) : 0))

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
        <div className="chips">
          {FILTERS.map((f) => (
            <button key={f.key} className={`chip ${filter === f.key ? 'active' : ''}`} onClick={() => setFilter(f.key)}>
              {f.label}
            </button>
          ))}
        </div>
        {requesters.length > 0 && (
          <select value={requester} onChange={(e) => setRequester(e.target.value)} aria-label="지시자별 보기">
            <option value="">지시자 전체</option>
            {requesters.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        )}
      </div>
      <TagFilter counts={tagCounts} value={tag} onChange={setTag} />

      {assignments === undefined ? (
        <p className="muted">불러오는 중…</p>
      ) : shown.length === 0 ? (
        <p className="muted empty">
          {all.length === 0 ? '지시받은 업무가 없어요. 위에서 추가해보세요.' : '조건에 맞는 업무가 없어요.'}
        </p>
      ) : (
        <ul className="todo-list">
          {shown.map((a) => (
            <AssignmentItem
              key={a.id}
              assignment={a}
              requesters={requesters}
              onStatus={(status) => run(() => setAssignmentStatus(a.id, status))}
              onToggleCheck={(index) => run(() => toggleChecklistItem(a.id, index))}
              onSave={(input) => run(() => updateAssignment(a.id, input))}
              onDelete={() => run(() => deleteAssignment(a.id))}
              onTag={setTag}
              allTags={allTags}
            />
          ))}
        </ul>
      )}
    </>
  )
}
