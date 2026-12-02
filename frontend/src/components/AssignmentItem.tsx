import type { Assignment, AssignmentStatus } from '../api/assignment'
import { dueLabel, isOverdue } from '../lib/due'
import ItemActions from './ItemActions'
import StatusSelect from './StatusSelect'
import { TagList } from './TagInput'

interface Props {
  assignment: Assignment
  onStatus: (status: AssignmentStatus) => void
  /** 제목·진행률을 눌렀을 때: 상세 보기 */
  onOpen: () => void
  /** ⋯ → 수정: 바로 수정 */
  onEdit: () => void
  onDelete: () => void
  /** 태그를 눌렀을 때 (그 태그로 걸러 보기) */
  onTag?: (tag: string) => void
  /** 연결된 메모 수 (제목 옆 표시) */
  linkCount?: number
}

const priorityLabel = { HIGH: '높음', MEDIUM: '보통', LOW: '낮음' } as const

/** 업무 목록 한 줄 — 제목을 누르면 상세 창 */
export default function AssignmentItem({ assignment: a, onStatus, onOpen, onEdit, onDelete, onTag, linkCount = 0 }: Props) {
  const done = a.status === 'DONE'
  const checkDone = a.checklist.filter((c) => c.done).length

  return (
    <li className={`todo-item assignment ${done ? 'done' : ''}`} data-item-id={a.id}>
      <div className="todo-main">
        <StatusSelect status={a.status} onChange={onStatus} />
        <span className={`priority p-${a.priority.toLowerCase()}`} title={`우선순위 ${priorityLabel[a.priority]}`} />
        <button type="button" className="todo-title title-button" onClick={onOpen} title="눌러서 자세히 보기">
          {a.title}
          {(a.instructions || a.result || linkCount > 0) && (
            <span className="memo-mark" title={linkCount ? `연결된 메모 ${linkCount}개` : '지시 내용·결과 있음'}>📝{linkCount > 0 ? linkCount : ''}</span>
          )}
        </button>
        {a.checklist.length > 0 && (
          <button
            type="button"
            className={`badge progress ${checkDone === a.checklist.length ? 'complete' : ''}`}
            onClick={onOpen}
            title="체크리스트 보기"
          >
            ☑ {checkDone}/{a.checklist.length}
          </button>
        )}
        {a.dueDate && (
          <span className={`badge ${isOverdue(a.dueDate, done) ? 'overdue' : ''}`} title={`기한 ${a.dueDate} ${a.dueTime?.slice(0, 5) ?? ''}`}>
            ⏰ {dueLabel(a.dueDate, a.dueTime)}
          </span>
        )}
        <ItemActions onEdit={onEdit} onDelete={onDelete} />
      </div>
      <div className="assignment-meta">
        <span>👤 {a.requester}</span>
        <span>지시 {a.assignedDate.slice(5).replace('-', '/')}</span>
        <TagList tags={a.tags} onTag={onTag} />
      </div>
    </li>
  )
}
