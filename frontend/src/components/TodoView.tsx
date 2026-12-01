import { useCallback } from 'react'
import { useLiveQuery } from '../db/hooks'
import { createTodo, deleteTodo, listTodos, toggleTodo, updateTodo } from '../db/store'
import TodoForm from './TodoForm'
import TodoItem from './TodoItem'

interface Props {
  run: (fn: () => Promise<void>) => Promise<void>
}

export default function TodoView({ run }: Props) {
  const todos = useLiveQuery(useCallback(() => listTodos(), []))
  const remaining = todos?.filter((t) => !t.done).length ?? 0

  return (
    <>
      <p className="muted section-meta">남은 할 일 {remaining}개</p>

      <TodoForm onSubmit={(input) => run(() => createTodo(input))} />

      {todos === undefined ? (
        <p className="muted">불러오는 중…</p>
      ) : todos.length === 0 ? (
        <p className="muted empty">할 일이 없어요. 위에서 추가해보세요.</p>
      ) : (
        <ul className="todo-list">
          {todos.map((todo) => (
            <TodoItem
              key={todo.id}
              todo={todo}
              onToggle={() => run(() => toggleTodo(todo.id))}
              onSave={(input) => run(() => updateTodo(todo.id, input))}
              onDelete={() => run(() => deleteTodo(todo.id))}
            />
          ))}
        </ul>
      )}
    </>
  )
}
