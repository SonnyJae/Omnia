import type { CSSProperties, HTMLAttributes, Ref } from 'react'
import { TODO_STATUS_LABEL, type Todo } from '../api/todo'
import { countTasks } from '../lib/markdownTasks'
import { describeRule, normalizeRule } from '../lib/recurrence'
import ItemActions from './ItemActions'
import { TagList } from './TagInput'

interface Props {
  todo: Todo
  onToggle: () => void
  /** 제목을 눌렀을 때: 상세 보기 */
  onOpen: () => void
  /** ⋯ → 수정: 바로 수정 */
  onEdit: () => void
  onDelete: () => void
  /** 태그를 눌렀을 때 (그 태그로 걸러 보기) */
  onTag?: (tag: string) => void
  /** 드래그 정렬용 (SortableTodoItem 이 넘김) */
  drag?: {
    ref: Ref<HTMLLIElement>
    style: CSSProperties
    handle: HTMLAttributes<HTMLButtonElement>
    dragging: boolean
  }
}

const priorityLabel = { HIGH: '높음', MEDIUM: '보통', LOW: '낮음' } as const

function dueLabel(dueDate: string | null, done: boolean, dueTime?: string | null) {
  if (!dueDate) return null
  const now = new Date()
  const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
  const overdue = !done && dueDate < today
  return <span className={`badge ${overdue ? 'overdue' : ''}`}>{dueDate === today ? '오늘' : dueDate}{dueTime ? ` ${dueTime.slice(0, 5)}` : ''}</span>
}

/** 할 일 목록 한 줄 — 제목을 누르면 상세 창 */
export default function TodoItem({ todo, onToggle, onOpen, onEdit, onDelete, onTag, drag }: Props) {
  const tasks = countTasks(todo.memo)
  const list = todo.checklist ?? []
  const listDone = list.filter((c) => c.done).length
  return (
    <li
      className={`todo-item ${todo.done ? 'done' : ''} ${drag?.dragging ? 'dragging' : ''}`}
      data-item-id={todo.id}
      ref={drag?.ref}
      style={drag?.style}
    >
      <div className="todo-main">
        {drag && (
          <button type="button" className="drag-handle" aria-label="끌어서 순서 바꾸기" title="끌어서 순서 바꾸기" {...drag.handle}>⠿</button>
        )}
        <input type="checkbox" checked={todo.done} onChange={onToggle} aria-label="완료" />
        <span className={`priority p-${todo.priority.toLowerCase()}`} title={`우선순위 ${priorityLabel[todo.priority]}`} />
        <button type="button" className="todo-title title-button" onClick={onOpen} title="눌러서 자세히 보기">
          {todo.title}
          {todo.memo && <span className="memo-mark" title="메모 있음">📝</span>}
        </button>
        {todo.recurrence && todo.dueDate && (
          <span className="repeat-mark" title={describeRule(normalizeRule(todo.recurrence)!, todo.dueDate)}>🔁</span>
        )}
        {!todo.done && todo.status && todo.status !== 'TODO' && (
          <span className={`badge status-badge st-${todo.status.toLowerCase()}`}>{TODO_STATUS_LABEL[todo.status]}</span>
        )}
        {list.length > 0 && <span className="badge progress" title="체크리스트">☑ {listDone}/{list.length}</span>}
        {tasks.total > 0 && <span className="badge progress" title="메모 체크">☑ {tasks.done}/{tasks.total}</span>}
        <TagList tags={todo.tags} onTag={onTag} />
        {dueLabel(todo.dueDate, todo.done, todo.dueTime)}
        <ItemActions onEdit={onEdit} onDelete={onDelete} />
      </div>
    </li>
  )
}
