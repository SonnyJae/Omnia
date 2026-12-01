export type Priority = 'LOW' | 'MEDIUM' | 'HIGH'

/** 기기(IndexedDB)와 서버가 같은 모양으로 주고받는 할 일 */
export interface Todo {
  id: string
  title: string
  done: boolean
  dueDate: string | null
  priority: Priority
  memo: string | null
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
}
