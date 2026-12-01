import { useEffect, useState } from 'react'
import { todoApi, type Todo } from './api/todo'
import TodoForm from './components/TodoForm'
import TodoItem from './components/TodoItem'

export default function App() {
  const [todos, setTodos] = useState<Todo[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const run = async (fn: () => Promise<void>) => {
    try {
      setError(null)
      await fn()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const reload = () => run(async () => setTodos(await todoApi.list()))

  useEffect(() => {
    reload().finally(() => setLoading(false))
  }, [])

  const remaining = todos.filter((t) => !t.done).length

  return (
    <div className="app">
      <header className="app-header">
        <h1>Omnia</h1>
        <span className="muted">남은 할 일 {remaining}개</span>
      </header>

      <TodoForm onSubmit={(input) => run(async () => { await todoApi.create(input); await reload() })} />

      {error && <p className="error">{error}</p>}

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
    </div>
  )
}
