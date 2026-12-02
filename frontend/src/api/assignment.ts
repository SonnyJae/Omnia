import type { Priority } from './todo'

/** 업무 지시 진행 상태: 접수 → 진행중 → 완료 (+ 보류) */
export type AssignmentStatus = 'RECEIVED' | 'IN_PROGRESS' | 'ON_HOLD' | 'DONE'

export const STATUS_LABEL: Record<AssignmentStatus, string> = {
  RECEIVED: '접수',
  IN_PROGRESS: '진행중',
  ON_HOLD: '보류',
  DONE: '완료',
}

export const STATUS_ORDER: AssignmentStatus[] = ['RECEIVED', 'IN_PROGRESS', 'ON_HOLD', 'DONE']

/** 하위 체크리스트 한 줄 */
export interface ChecklistItem {
  text: string
  done: boolean
}

/** 업무 지시: 누가(requester) 무엇을(title) 어떻게(instructions) 언제까지(dueDate/dueTime) */
export interface Assignment {
  id: string
  title: string
  requester: string
  /** 지시받은 날 'YYYY-MM-DD' */
  assignedDate: string
  dueDate: string | null
  /** 'HH:mm' 또는 'HH:mm:ss' (서버가 초까지 붙여 돌려줌) */
  dueTime: string | null
  status: AssignmentStatus
  priority: Priority
  instructions: string | null
  result: string | null
  checklist: ChecklistItem[]
  /** 완료(DONE)한 시각 (ISO, 완료가 아니면 null. 기능 이전 항목은 undefined) */
  completedAt?: string | null
  /** 태그·프로젝트 (기능 이전 항목은 undefined) */
  tags?: string[]
  deleted: boolean
  createdAt: string
  editedAt: string
  updatedAt: string | null
}

export type AssignmentInput = Pick<Assignment,
  'title' | 'requester' | 'assignedDate' | 'dueDate' | 'dueTime' | 'status' | 'priority' | 'instructions' | 'result' | 'checklist' | 'tags'>
