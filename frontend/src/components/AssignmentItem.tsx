import { useState, type ReactNode } from 'react'
import type { Assignment, AssignmentInput, AssignmentStatus } from '../api/assignment'
import { dueLabel, isOverdue } from '../lib/due'
import AssignmentForm from './AssignmentForm'
import ItemActions from './ItemActions'
import Markdown from './Markdown'
import { toggleMemoTask } from '../db/store'
import StatusSelect from './StatusSelect'
import { TagList } from './TagInput'

interface Props {
  assignment: Assignment
  requesters: string[]
  onStatus: (status: AssignmentStatus) => void
  onToggleCheck: (index: number) => void
  onSave: (input: AssignmentInput) => Promise<void>
  onDelete: () => void
  /** 태그를 눌렀을 때 (그 태그로 걸러 보기) */
  onTag?: (tag: string) => void
  allTags?: string[]
  /** 상세 맨 아래: 연결된 메모 (LinkedNotes) */
  links?: ReactNode
  /** 연결된 메모 수 (제목 옆 표시) */
  linkCount?: number
}

const priorityLabel = { HIGH: '높음', MEDIUM: '보통', LOW: '낮음' } as const

export default function AssignmentItem({ assignment: a, requesters, onStatus, onToggleCheck, onSave, onDelete, onTag, allTags, links, linkCount = 0 }: Props) {
  const [editing, setEditing] = useState(false)
  const [open, setOpen] = useState(false)
  const done = a.status === 'DONE'
  const checkDone = a.checklist.filter((c) => c.done).length
  const hasDetail = Boolean(a.instructions || a.result || a.checklist.length || links)

  if (editing) {
    return (
      <li className="todo-item editing" data-item-id={a.id}>
        <AssignmentForm
          initial={a}
          allTags={allTags}
          requesters={requesters}
          submitLabel="저장"
          onSubmit={async (input) => {
            await onSave(input)
            setEditing(false)
          }}
          onCancel={() => setEditing(false)}
        />
      </li>
    )
  }

  return (
    <li className={`todo-item assignment ${done ? 'done' : ''}`} data-item-id={a.id}>
      <div className="todo-main">
        <StatusSelect status={a.status} onChange={onStatus} />
        <span className={`priority p-${a.priority.toLowerCase()}`} title={`우선순위 ${priorityLabel[a.priority]}`} />
        <span className="todo-title" onClick={() => hasDetail && setOpen((v) => !v)}>
          {a.title}
          {(a.instructions || a.result || linkCount > 0) && (
            <span className="memo-mark" title={linkCount ? `연결된 메모 ${linkCount}개` : '지시 내용·결과 있음'}>📝{linkCount > 0 ? linkCount : ''}</span>
          )}
        </span>
        {a.checklist.length > 0 && (
          <span
            className={`badge progress ${checkDone === a.checklist.length ? 'complete' : ''}`}
            onClick={() => setOpen((v) => !v)}
            title="체크리스트 진행률"
          >
            ☑ {checkDone}/{a.checklist.length}
          </span>
        )}
        {a.dueDate && (
          <span className={`badge ${isOverdue(a.dueDate, done) ? 'overdue' : ''}`} title={`기한 ${a.dueDate} ${a.dueTime?.slice(0, 5) ?? ''}`}>
            ⏰ {dueLabel(a.dueDate, a.dueTime)}
          </span>
        )}
        <ItemActions onEdit={() => setEditing(true)} onDelete={onDelete} />
      </div>
      <div className="assignment-meta">
        <span>👤 {a.requester}</span>
        <span>지시 {a.assignedDate.slice(5).replace('-', '/')}</span>
        <TagList tags={a.tags} onTag={onTag} />
      </div>
      {open && hasDetail && (
        <div className="memo">
          {a.instructions && (
            <>
              <div className="memo-heading">지시 내용</div>
              <Markdown text={a.instructions} onToggleTask={(i) => void toggleMemoTask('assignments', a.id, 'instructions', i)} />
            </>
          )}
          {a.checklist.length > 0 && (
            <>
              <div className="memo-heading">체크리스트 ({checkDone}/{a.checklist.length})</div>
              <ul className="checklist">
                {a.checklist.map((c, i) => (
                  <li key={i} className={c.done ? 'done' : ''}>
                    <label>
                      <input type="checkbox" checked={c.done} onChange={() => onToggleCheck(i)} />
                      {c.text}
                    </label>
                  </li>
                ))}
              </ul>
            </>
          )}
          {a.result && (
            <>
              <div className="memo-heading">처리 결과</div>
              <Markdown text={a.result} onToggleTask={(i) => void toggleMemoTask('assignments', a.id, 'result', i)} />
            </>
          )}
          {links}
        </div>
      )}
    </li>
  )
}
