import {
  DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useState, type ComponentProps } from 'react'
import { useLiveQuery } from '../db/hooks'
import { createTodo, deleteTodo, listTodos, reorderTodos, toggleTodo, updateTodo } from '../db/store'
import TodoForm from './TodoForm'
import TodoItem from './TodoItem'

interface Props {
  run: (fn: () => Promise<void>) => Promise<void>
}

/** 미완료 할 일: ⠿ 손잡이로 끌어 순서 변경 */
function SortableTodoItem(props: Omit<ComponentProps<typeof TodoItem>, 'drag'>) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: props.todo.id })
  return (
    <TodoItem
      {...props}
      drag={{
        ref: setNodeRef,
        style: { transform: CSS.Transform.toString(transform), transition },
        handle: { ...attributes, ...listeners },
        dragging: isDragging,
      }}
    />
  )
}

export default function TodoView({ run }: Props) {
  const todos = useLiveQuery(listTodos)
  // 끌어 놓은 직후 저장이 반영될 때까지 화면 순서를 먼저 바꿔 둔다 (튀는 것 방지)
  const [pending, setPending] = useState<{ ids: string[]; base: typeof todos } | null>(null)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const remaining = todos?.filter((t) => !t.done).length ?? 0
  const openTodos = todos?.filter((t) => !t.done) ?? []
  const doneTodos = todos?.filter((t) => t.done) ?? []
  const order = pending && pending.base === todos ? pending.ids : openTodos.map((t) => t.id)
  const byId = new Map(openTodos.map((t) => [t.id, t]))
  const ordered = order.map((id) => byId.get(id)).filter((t) => t !== undefined)

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const ids = arrayMove(order, order.indexOf(String(active.id)), order.indexOf(String(over.id)))
    setPending({ ids, base: todos })
    void run(() => reorderTodos(ids))
  }

  const itemProps = (id: string) => ({
    onToggle: () => run(() => toggleTodo(id)),
    onSave: (input: Parameters<typeof updateTodo>[1]) => run(() => updateTodo(id, input)),
    onDelete: () => run(() => deleteTodo(id)),
  })

  return (
    <>
      <p className="muted section-meta">남은 할 일 {remaining}개{remaining > 1 ? ' · ⠿ 를 끌어 순서를 바꿀 수 있어요' : ''}</p>

      <TodoForm onSubmit={(input) => run(() => createTodo(input))} />

      {todos === undefined ? (
        <p className="muted">불러오는 중…</p>
      ) : todos.length === 0 ? (
        <p className="muted empty">할 일이 없어요. 위에서 추가해보세요.</p>
      ) : (
        <ul className="todo-list">
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={order} strategy={verticalListSortingStrategy}>
              {ordered.map((todo) => <SortableTodoItem key={todo.id} todo={todo} {...itemProps(todo.id)} />)}
            </SortableContext>
          </DndContext>
          {doneTodos.map((todo) => <TodoItem key={todo.id} todo={todo} {...itemProps(todo.id)} />)}
        </ul>
      )}
    </>
  )
}
