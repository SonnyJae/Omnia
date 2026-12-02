// 캘린더 드래그: 칸의 칩(데스크톱) 또는 날짜 목록의 ⠿ 손잡이(모바일 포함)를 다른 날짜 칸에 놓아 옮긴다.
import { useDraggable, useDroppable } from '@dnd-kit/core'
import type { ReactNode } from 'react'

export interface DragItem {
  kind: 'schedule' | 'assignment' | 'todo'
  id: string
  /** 반복 일정 회차 시작일 */
  occurrence?: string
  /** 끌기 시작한 칸의 날짜 (일정은 이만큼 차이 나게 민다) */
  fromDay: string
  label: string
}

const dragId = (where: string, item: DragItem) => `${where}:${item.kind}:${item.id}:${item.occurrence ?? ''}:${item.fromDay}`

/** 날짜 칸 (놓는 곳) */
export function DroppableDay({ day, className, onClick, children }: {
  day: string
  className: string
  onClick: () => void
  children: ReactNode
}) {
  const { setNodeRef, isOver } = useDroppable({ id: day })
  return (
    <button ref={setNodeRef} className={`${className} ${isOver ? 'drop-over' : ''}`} onClick={onClick}>
      {children}
    </button>
  )
}

/** 칸 안의 칩 (끄는 것) — 칸 버튼 안이라 포커스 속성은 붙이지 않는다 */
export function DraggableChip({ item, className }: { item: DragItem; className: string }) {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: dragId('chip', item), data: item })
  return (
    <span ref={setNodeRef} {...listeners} className={`${className} ${isDragging ? 'dragging' : ''}`}>
      {item.label}
    </span>
  )
}

/** 날짜 목록 항목의 손잡이 */
export function DragHandle({ item }: { item: DragItem }) {
  const { setNodeRef, listeners, attributes } = useDraggable({ id: dragId('handle', item), data: item })
  return (
    <button
      type="button"
      ref={setNodeRef}
      className="drag-handle"
      aria-label="끌어서 다른 날짜로 옮기기"
      title="끌어서 다른 날짜로 옮기기"
      {...attributes}
      {...listeners}
    >
      ⠿
    </button>
  )
}
