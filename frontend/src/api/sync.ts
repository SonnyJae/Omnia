import type { Assignment } from './assignment'
import { request } from './client'
import type { Note } from './note'
import type { Schedule } from './schedule'
import type { Todo } from './todo'

/** 동기화 대상 항목 종류 (IndexedDB 저장소 이름 = 동기화 API 필드 이름) */
export interface SyncItems {
  todos: Todo[]
  schedules: Schedule[]
  assignments: Assignment[]
  notes: Note[]
}

export type Kind = keyof SyncItems

export const KINDS: Kind[] = ['todos', 'schedules', 'assignments', 'notes']

export interface SyncRequest extends SyncItems {
  /** 지난 동기화 응답의 serverTime (처음이면 null → 전체) */
  since: string | null
}

export interface SyncResponse extends SyncItems {
  serverTime: string
  /** 서버 검증 실패로 반영되지 않은 항목 id */
  rejected: string[]
}

export const syncApi = {
  /** @param base 서버 주소 ('' 이면 같은 주소) */
  sync: (body: SyncRequest, base = '') =>
    request<SyncResponse>('/sync', { method: 'POST', body: JSON.stringify(body) }, base),
}
