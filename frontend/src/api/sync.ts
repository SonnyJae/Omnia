import { request } from './client'
import type { Schedule } from './schedule'
import type { Todo } from './todo'

export interface SyncRequest {
  /** 지난 동기화 응답의 serverTime (처음이면 null → 전체) */
  since: string | null
  todos: Todo[]
  schedules: Schedule[]
}

export interface SyncResponse {
  serverTime: string
  todos: Todo[]
  schedules: Schedule[]
  /** 서버 검증 실패로 반영되지 않은 항목 id */
  rejected: string[]
}

export const syncApi = {
  sync: (body: SyncRequest) =>
    request<SyncResponse>('/sync', { method: 'POST', body: JSON.stringify(body) }),
}
