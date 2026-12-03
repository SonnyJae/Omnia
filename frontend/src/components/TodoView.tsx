import {
  DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useState, useSyncExternalStore, type ComponentProps } from 'react'
import { useLiveQuery } from '../db/hooks'
import { PRIORITY_RANK, createTodo, deleteTodo, listTodos, reorderTodos, toggleTodo } from '../db/store'
import TodoForm from './TodoForm'
import TodoItem from './TodoItem'
import { TodoDetail, type DetailMode } from './ItemDetail'
import { countTags } from '../lib/tags'
import { getArchiveDays, isArchived, subscribeArchive } from '../lib/archive'
import { TagFilter } from './TagInput'

interface Props {
  run: (fn: () => Promise<void>) => Promise<void>
  /** 오늘·검색 등에서 이동해 온 할 일: 상세 창을 바로 연다 */
  focusId?: string
  /** 다른 화면에서 태그를 눌러 왔을 때 */
  initialTag?: string
}

type Sort = 'manual' | 'priority'
const SORTS: { key: Sort; label: string }[] = [
  { key: 'manual', label: '내 순서' },
  { key: 'priority', label: '우선순위' },
]
const SORT_KEY = 'omnia.todoSort'
const readSort = (): Sort => {
  try { return localStorage.getItem(SORT_KEY) === 'priority' ? 'priority' : 'manual' } catch { return 'manual' }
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

export default function TodoView({ run, focusId, initialTag }: Props) {
  const [viewer, setViewer] = useState<{ id: string; mode: DetailMode } | null>(focusId ? { id: focusId, mode: 'view' } : null)
  const todos = useLiveQuery(listTodos)
  // 끌어 놓은 직후 저장이 반영될 때까지 화면 순서를 먼저 바꿔 둔다 (튀는 것 방지)
  const [pending, setPending] = useState<{ ids: string[]; base: typeof todos } | null>(null)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const [tag, setTag] = useState<string | null>(initialTag ?? null)
  const [sort, setSortState] = useState(readSort)
  const setSort = (s: Sort) => {
    setSortState(s)
    try { localStorage.setItem(SORT_KEY, s) } catch { /* 무시 */ }
  }
  const tagCounts = countTags(todos ?? [])
  const allTags = tagCounts.map(([t]) => t)
  const archiveDays = useSyncExternalStore(subscribeArchive, getArchiveDays)
  const [showArchive, setShowArchive] = useState(false)
  const archivedCount = (todos ?? []).filter((t) => isArchived(t, t.done)).length
  // 보관함을 보는 중이면 보관된 것만, 아니면 보관된 것(완료 후 N일 지남)은 숨김
  const visible = (todos ?? [])
    .filter((t) => !tag || t.tags?.includes(tag))
    .filter((t) => (showArchive ? isArchived(t, t.done) : !isArchived(t, t.done)))

  const remaining = todos?.filter((t) => !t.done).length ?? 0
  const openTodos = visible.filter((t) => !t.done)
  // 우선순위가 같으면 마감일 빠른 순 → 내 순서
  if (sort === 'priority') {
    openTodos.sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]
      || (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'))
  }
  const doneTodos = visible.filter((t) => t.done)
  // 태그로 걸러 보는 중에는 일부만 보여서 순서를 매기면 전체 순서가 꼬인다 → 끌기 끔
  const sortable = sort === 'manual' && !tag && !showArchive
  const order = sortable && pending && pending.base === todos ? pending.ids : openTodos.map((t) => t.id)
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
    onOpen: () => setViewer({ id, mode: 'view' }),
    onEdit: () => setViewer({ id, mode: 'edit' }),
    onDelete: () => run(() => deleteTodo(id)),
    onTag: setTag,
  })
  const viewing = viewer ? todos?.find((t) => t.id === viewer.id) : undefined

  return (
    <>
      <div className="section-head section-meta">
        <span className="muted">남은 할 일 {remaining}개{remaining > 1 && sortable ? ' · ⠿ 를 끌어 순서를 바꿀 수 있어요' : ''}</span>
        {remaining > 1 && (
          <div className="segmented small" role="radiogroup" aria-label="정렬">
            {SORTS.map((s) => (
              <button key={s.key} role="radio" aria-checked={sort === s.key} className={sort === s.key ? 'active' : ''} onClick={() => setSort(s.key)}>
                {s.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <TodoForm key={tag ?? ''} allTags={allTags} defaultTags={tag ? [tag] : []} onSubmit={(input) => run(() => createTodo(input))} />
      <TagFilter counts={tagCounts} value={tag} onChange={setTag} />
      {(archivedCount > 0 || showArchive) && (
        <div className="chips archive-toggle">
          <button className={`chip ${showArchive ? 'active' : ''}`} onClick={() => setShowArchive((v) => !v)}>
            🗄 보관함 {archivedCount}
          </button>
          {showArchive && <span className="muted small-text">완료한 지 {archiveDays}일이 지난 할 일이에요.</span>}
        </div>
      )}

      {todos === undefined ? (
        <p className="muted">불러오는 중…</p>
      ) : visible.length === 0 ? (
        <p className="muted empty">{todos.length === 0 ? '할 일이 없어요. 위에서 추가해보세요.' : showArchive ? '보관된 할 일이 없어요.' : `#${tag} 할 일이 없어요.`}</p>
      ) : (
        <ul className="todo-list">
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={order} strategy={verticalListSortingStrategy}>
              {ordered.map((todo) => (sortable
                ? <SortableTodoItem key={todo.id} todo={todo} {...itemProps(todo.id)} />
                : <TodoItem key={todo.id} todo={todo} {...itemProps(todo.id)} />))}
            </SortableContext>
          </DndContext>
          {doneTodos.map((todo) => <TodoItem key={todo.id} todo={todo} {...itemProps(todo.id)} />)}
        </ul>
      )}

      {viewer && viewing && (
        <TodoDetail
          todo={viewing}
          mode={viewer.mode}
          setMode={(mode) => setViewer({ id: viewing.id, mode })}
          onClose={() => setViewer(null)}
          run={run}
          allTags={allTags}
          onTag={setTag}
        />
      )}
    </>
  )
}
