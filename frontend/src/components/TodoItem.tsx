import { useState, type CSSProperties, type HTMLAttributes, type Ref } from 'react'
import type { Todo, TodoInput } from '../api/todo'
import { describeRule, normalizeRule } from '../lib/recurrence'
import ItemActions from './ItemActions'
import Markdown from './Markdown'
import { toggleMemoTask } from '../db/store'
import { TagList } from './TagInput'
import TodoForm from './TodoForm'

interface Props {
  todo: Todo
  onToggle: () => void
  onSave: (input: TodoInput) => Promise<void>
  onDelete: () => void
  /** 태그를 눌렀을 때 (그 태그로 걸러 보기) */
  onTag?: (tag: string) => void
  allTags?: string[]
  /** 드래그 정렬용 (SortableTodoItem 이 넘김) */
  drag?: {
    ref: Ref<HTMLLIElement>
    style: CSSProperties
    handle: HTMLAttributes<HTMLButtonElement>
    dragging: boolean
  }
}

const priorityLabel = { HIGH: '높음', MEDIUM: '보통', LOW: '낮음' } as const

function dueLabel(dueDate: string | null, done: boolean) {
  if (!dueDate) return null
  const now = new Date()
  const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
  const overdue = !done && dueDate < today
  return <span className={`badge ${overdue ? 'overdue' : ''}`}>{dueDate === today ? '오늘' : dueDate}</span>
}

export default function TodoItem({ todo, onToggle, onSave, onDelete, onTag, allTags, drag }: Props) {
  const [editing, setEditing] = useState(false)
  const [memoOpen, setMemoOpen] = useState(false)

  if (editing) {
    return (
      <li className="todo-item editing" data-item-id={todo.id} ref={drag?.ref} style={drag?.style}>
        <TodoForm
          initial={{
            title: todo.title, dueDate: todo.dueDate, priority: todo.priority, memo: todo.memo,
            recurrence: normalizeRule(todo.recurrence), tags: todo.tags ?? [],
          }}
          allTags={allTags}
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
        <span className="todo-title" onClick={() => todo.memo && setMemoOpen((v) => !v)}>
          {todo.title}
          {todo.memo && <span className="memo-mark" title="메모 있음">📝</span>}
        </span>
        {todo.recurrence && todo.dueDate && (
          <span className="repeat-mark" title={describeRule(normalizeRule(todo.recurrence)!, todo.dueDate)}>🔁</span>
        )}
        <TagList tags={todo.tags} onTag={onTag} />
        {dueLabel(todo.dueDate, todo.done)}
        <ItemActions onEdit={() => setEditing(true)} onDelete={onDelete} />
      </div>
      {memoOpen && todo.memo && (
        <div className="memo">
          <Markdown text={todo.memo} onToggleTask={(i) => void toggleMemoTask('todos', todo.id, 'memo', i)} />
        </div>
      )}
    </li>
  )
}
