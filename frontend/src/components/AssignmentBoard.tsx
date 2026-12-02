// 업무 칸반: 상태별 칸(접수·진행중·보류·완료)에 카드로 보여 주고, 카드를 끌어 다른 칸에 놓으면 상태가 바뀐다.
import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useSensor, useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { useState } from 'react'
import { STATUS_LABEL, STATUS_ORDER, type Assignment, type AssignmentStatus } from '../api/assignment'
import { dueLabel, isOverdue } from '../lib/due'

interface Props {
  assignments: Assignment[]
  onMove: (id: string, status: AssignmentStatus) => void
  /** 카드를 눌렀을 때 (목록에서 자세히 보기) */
  onOpen: (id: string) => void
  onTag?: (tag: string) => void
}

/** 카드 내용 (끌기 없음 — 끄는 중 따라다니는 미리보기에도 사용) */
function CardBody({ a, onOpen, onTag }: { a: Assignment; onOpen?: () => void; onTag?: (t: string) => void }) {
  const checkDone = a.checklist.filter((c) => c.done).length
  const done = a.status === 'DONE'
  return (
    <>
      <div className="board-card-title">
        <span className={`priority p-${a.priority.toLowerCase()}`} />
        <button type="button" className="link-button" onClick={onOpen} onPointerDown={(e) => e.stopPropagation()}>{a.title}</button>
      </div>
      <div className="board-card-meta">
        <span>👤 {a.requester}</span>
        {a.dueDate && (
          <span className={`badge ${isOverdue(a.dueDate, done) ? 'overdue' : ''}`}>⏰ {dueLabel(a.dueDate, a.dueTime)}</span>
        )}
        {a.checklist.length > 0 && (
          <span className={`badge progress ${checkDone === a.checklist.length ? 'complete' : ''}`}>☑ {checkDone}/{a.checklist.length}</span>
        )}
      </div>
      {a.tags && a.tags.length > 0 && (
        <div className="item-tags">
          {a.tags.map((t) => (
            <button key={t} type="button" className="tag" onClick={() => onTag?.(t)} onPointerDown={(e) => e.stopPropagation()}>#{t}</button>
          ))}
        </div>
      )}
    </>
  )
}

function Card({ a, onOpen, onTag }: { a: Assignment; onOpen: () => void; onTag?: (t: string) => void }) {
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({ id: a.id, data: a })
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      className={`board-card ${isDragging ? 'dragging' : ''} ${a.status === 'DONE' ? 'done' : ''}`}
      data-item-id={a.id}
    >
      <CardBody a={a} onOpen={onOpen} onTag={onTag} />
    </div>
  )
}

function Column({ status, items, onOpen, onTag }: { status: AssignmentStatus; items: Assignment[]; onOpen: (id: string) => void; onTag?: (t: string) => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: status })
  return (
    <section ref={setNodeRef} className={`board-col st-${status.toLowerCase()} ${isOver ? 'drop-over' : ''}`} aria-label={STATUS_LABEL[status]}>
      <h3 className="board-col-title">
        {STATUS_LABEL[status]} <span className="chip-count">{items.length}</span>
      </h3>
      <div className="board-col-body">
        {items.map((a) => <Card key={a.id} a={a} onOpen={() => onOpen(a.id)} onTag={onTag} />)}
        {items.length === 0 && <p className="muted small-text board-empty">여기로 끌어 놓기</p>}
      </div>
    </section>
  )
}

export default function AssignmentBoard({ assignments, onMove, onOpen, onTag }: Props) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor),
  )
  const [dragging, setDragging] = useState<Assignment | null>(null)

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDragging(null)
    const a = active.data.current as Assignment | undefined
    const to = over?.id as AssignmentStatus | undefined
    if (a && to && to !== a.status) onMove(a.id, to)
  }

  return (
    <DndContext
      sensors={sensors}
      onDragStart={({ active }) => setDragging((active.data.current as Assignment | undefined) ?? null)}
      onDragEnd={onDragEnd}
      onDragCancel={() => setDragging(null)}
    >
      <div className="board">
        {STATUS_ORDER.map((s) => (
          <Column key={s} status={s} items={assignments.filter((a) => a.status === s)} onOpen={onOpen} onTag={onTag} />
        ))}
      </div>
      <DragOverlay dropAnimation={null}>
        {dragging && <div className="board-card overlay"><CardBody a={dragging} /></div>}
      </DragOverlay>
    </DndContext>
  )
}
