import { useState } from 'react'
import type { Todo, TodoInput } from '../api/todo'
import Markdown from './Markdown'
import TodoForm from './TodoForm'

interface Props {
  todo: Todo
  onToggle: () => void
  onSave: (input: TodoInput) => Promise<void>
  onDelete: () => void
}

const priorityLabel = { HIGH: '높음', MEDIUM: '보통', LOW: '낮음' } as const

function dueLabel(dueDate: string | null, done: boolean) {
  if (!dueDate) return null
  const now = new Date()
  const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
  const overdue = !done && dueDate < today
  return <span className={`badge ${overdue ? 'overdue' : ''}`}>{dueDate === today ? '오늘' : dueDate}</span>
}

export default function TodoItem({ todo, onToggle, onSave, onDelete }: Props) {
  const [editing, setEditing] = useState(false)
  const [memoOpen, setMemoOpen] = useState(false)

  if (editing) {
    return (
      <li className="todo-item editing" data-item-id={todo.id}>
        <TodoForm
          initial={{ title: todo.title, dueDate: todo.dueDate, priority: todo.priority, memo: todo.memo }}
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
    <li className={`todo-item ${todo.done ? 'done' : ''}`} data-item-id={todo.id}>
      <div className="todo-main">
        <input type="checkbox" checked={todo.done} onChange={onToggle} aria-label="완료" />
        <span className={`priority p-${todo.priority.toLowerCase()}`} title={`우선순위 ${priorityLabel[todo.priority]}`} />
        <span className="todo-title" onClick={() => todo.memo && setMemoOpen((v) => !v)}>
          {todo.title}
          {todo.memo && <span className="memo-mark" title="메모 있음">📝</span>}
        </span>
        {dueLabel(todo.dueDate, todo.done)}
        <div className="actions">
          <button className="ghost small" onClick={() => setEditing(true)}>수정</button>
          <button className="ghost small danger" onClick={onDelete}>삭제</button>
        </div>
      </div>
      {memoOpen && todo.memo && <div className="memo"><Markdown text={todo.memo} /></div>}
    </li>
  )
}
