import { useState } from 'react'
import type { Assignment, AssignmentInput, AssignmentStatus } from '../api/assignment'
import { dueLabel, isOverdue } from '../lib/due'
import AssignmentForm from './AssignmentForm'
import Markdown from './Markdown'
import StatusSelect from './StatusSelect'

interface Props {
  assignment: Assignment
  requesters: string[]
  onStatus: (status: AssignmentStatus) => void
  onSave: (input: AssignmentInput) => Promise<void>
  onDelete: () => void
}

const priorityLabel = { HIGH: '높음', MEDIUM: '보통', LOW: '낮음' } as const

export default function AssignmentItem({ assignment: a, requesters, onStatus, onSave, onDelete }: Props) {
  const [editing, setEditing] = useState(false)
  const [open, setOpen] = useState(false)
  const done = a.status === 'DONE'
  const hasDetail = Boolean(a.instructions || a.result)

  if (editing) {
    return (
      <li className="todo-item editing">
        <AssignmentForm
          initial={a}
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
    <li className={`todo-item assignment ${done ? 'done' : ''}`}>
      <div className="todo-main">
        <StatusSelect status={a.status} onChange={onStatus} />
        <span className={`priority p-${a.priority.toLowerCase()}`} title={`우선순위 ${priorityLabel[a.priority]}`} />
        <span className="todo-title" onClick={() => hasDetail && setOpen((v) => !v)}>
          {a.title}
          {hasDetail && <span className="memo-mark" title="지시 내용·결과 있음">📝</span>}
        </span>
        {a.dueDate && (
          <span className={`badge ${isOverdue(a.dueDate, done) ? 'overdue' : ''}`} title={`기한 ${a.dueDate} ${a.dueTime?.slice(0, 5) ?? ''}`}>
            ⏰ {dueLabel(a.dueDate, a.dueTime)}
          </span>
        )}
        <div className="actions">
          <button className="ghost small" onClick={() => setEditing(true)}>수정</button>
          <button className="ghost small danger" onClick={onDelete}>삭제</button>
        </div>
      </div>
      <div className="assignment-meta">
        <span>👤 {a.requester}</span>
        <span>지시 {a.assignedDate.slice(5).replace('-', '/')}</span>
      </div>
      {open && hasDetail && (
        <div className="memo">
          {a.instructions && (
            <>
              <div className="memo-heading">지시 내용</div>
              <Markdown text={a.instructions} />
            </>
          )}
          {a.result && (
            <>
              <div className="memo-heading">처리 결과</div>
              <Markdown text={a.result} />
            </>
          )}
        </div>
      )}
    </li>
  )
}
