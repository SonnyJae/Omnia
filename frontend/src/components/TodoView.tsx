import { useCallback, useEffect, useState } from 'react'
import { todoApi, type Todo } from '../api/todo'
import TodoForm from './TodoForm'
import TodoItem from './TodoItem'

interface Props {
  run: (fn: () => Promise<void>) => Promise<void>
}

export default function TodoView({ run }: Props) {
  const [todos, setTodos] = useState<Todo[]>([])
  const [loading, setLoading] = useState(true)

  const reload = useCallback(() => run(async () => setTodos(await todoApi.list())), [run])

  useEffect(() => {
    reload().finally(() => setLoading(false))
  }, [reload])

  const remaining = todos.filter((t) => !t.done).length

  return (
    <>
      <p className="muted section-meta">남은 할 일 {remaining}개</p>

      <TodoForm onSubmit={(input) => run(async () => { await todoApi.create(input); await reload() })} />

      {loading ? (
        <p className="muted">불러오는 중…</p>
      ) : todos.length === 0 ? (
        <p className="muted empty">할 일이 없어요. 위에서 추가해보세요.</p>
      ) : (
        <ul className="todo-list">
          {todos.map((todo) => (
            <TodoItem
              key={todo.id}
              todo={todo}
              onToggle={() => run(async () => { await todoApi.toggle(todo.id); await reload() })}
              onSave={(input) => run(async () => { await todoApi.update(todo.id, input); await reload() })}
              onDelete={() => run(async () => { await todoApi.remove(todo.id); await reload() })}
            />
          ))}
        </ul>
      )}
    </>
  )
}
