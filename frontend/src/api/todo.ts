import type { Recurrence } from '../lib/recurrence'

export type Priority = 'LOW' | 'MEDIUM' | 'HIGH'

/** 기기(IndexedDB)와 서버가 같은 모양으로 주고받는 할 일 */
export interface Todo {
  id: string
  title: string
  done: boolean
  dueDate: string | null
  priority: Priority
  memo: string | null
  /** 반복 규칙 (마감일 기준, 없으면 null. 반복 기능 이전 항목은 undefined) */
  recurrence?: Recurrence | null
  /** 완료한 시각 (ISO, 완료가 아니면 null. 기능 이전 항목은 undefined) */
  completedAt?: string | null
  /** 드래그로 정한 순서 (작을수록 위). null/undefined = 직접 정렬 전 */
  sortOrder?: number | null
  /** 태그·프로젝트 (기능 이전 항목은 undefined) */
  tags?: string[]
  deleted: boolean
  createdAt: string
  /** 사용자가 실제로 수정한 시각 → 충돌 시 마지막 수정 우선 */
  editedAt: string
  /** 서버에 저장된 시각 (아직 동기화 전이면 null) */
  updatedAt: string | null
}

export interface TodoInput {
  title: string
  dueDate: string | null
  priority: Priority
  memo: string | null
  recurrence: Recurrence | null
  tags?: string[]
}
