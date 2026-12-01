// 로컬 저장소: 화면은 항상 여기(IndexedDB)에서 읽고 쓴다. 서버 반영은 sync 모듈이 담당.
import type { SyncResponse } from '../api/sync'
import type { Schedule, ScheduleInput } from '../api/schedule'
import type { Todo, TodoInput } from '../api/todo'
import { datePart } from '../lib/date'
import { uuid } from '../lib/uuid'
import { getAll, getOne, promisify, transaction } from './idb'

/** dirty=1: 서버에 아직 반영되지 않은 변경 (IndexedDB 는 boolean 인덱스가 안 돼서 0/1 사용) */
type Local<T> = T & { dirty: 0 | 1 }

// ─── 변경 알림 ───────────────────────────────────────────────

/** local=true: 사용자가 기기에서 바꿈(→ 동기화 필요), false: 동기화로 서버 데이터가 들어옴 */
type Listener = (local: boolean) => void
const listeners = new Set<Listener>()

export function subscribe(fn: Listener): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

function notify(local: boolean) {
  listeners.forEach((fn) => fn(local))
}

const now = () => new Date().toISOString()
const time = (iso: string) => Date.parse(iso)

async function putLocal<T extends { id: string }>(store: 'todos' | 'schedules', item: T) {
  await transaction([store], 'readwrite', (tx) => promisify(tx.objectStore(store).put({ ...item, dirty: 1 })))
  notify(true)
}

async function mustGet<T>(store: 'todos' | 'schedules', id: string): Promise<Local<T>> {
  const found = await getOne<Local<T>>(store, id)
  if (!found) throw new Error('항목을 찾을 수 없습니다.')
  return found
}

function strip<T>({ dirty: _dirty, ...rest }: Local<T>): T {
  return rest as T
}

// ─── 할 일 ─────────────────────────────────────────────────

/** 미완료 → 마감일(없으면 뒤로) → 최근 생성 순 (서버 목록과 같은 기준) */
export async function listTodos(): Promise<Todo[]> {
  const all = await getAll<Local<Todo>>('todos')
  return all
    .filter((t) => !t.deleted)
    .sort((a, b) =>
      Number(a.done) - Number(b.done)
      || (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')
      || b.createdAt.localeCompare(a.createdAt))
    .map(strip)
}

export async function createTodo(input: TodoInput) {
  const t = now()
  await putLocal<Todo>('todos', {
    id: uuid(), ...input, done: false, deleted: false, createdAt: t, editedAt: t, updatedAt: null,
  })
}

export async function updateTodo(id: string, input: TodoInput) {
  const cur = await mustGet<Todo>('todos', id)
  await putLocal('todos', { ...cur, ...input, editedAt: now() })
}

export async function toggleTodo(id: string) {
  const cur = await mustGet<Todo>('todos', id)
  await putLocal('todos', { ...cur, done: !cur.done, editedAt: now() })
}

export async function deleteTodo(id: string) {
  const cur = await mustGet<Todo>('todos', id)
  await putLocal('todos', { ...cur, deleted: true, editedAt: now() })
}

// ─── 일정 ──────────────────────────────────────────────────

/** from ~ to 날짜(양 끝 포함)에 걸친 일정, 시작 순 */
export async function listSchedules(from: string, to: string): Promise<Schedule[]> {
  const all = await getAll<Local<Schedule>>('schedules')
  return all
    .filter((s) => !s.deleted && datePart(s.startAt) <= to && datePart(s.endAt) >= from)
    .sort((a, b) =>
      a.startAt.localeCompare(b.startAt)
      || Number(b.allDay) - Number(a.allDay)
      || a.createdAt.localeCompare(b.createdAt))
    .map(strip)
}

export async function createSchedule(input: ScheduleInput) {
  const t = now()
  await putLocal<Schedule>('schedules', {
    id: uuid(), ...input, deleted: false, createdAt: t, editedAt: t, updatedAt: null,
  })
}

export async function updateSchedule(id: string, input: ScheduleInput) {
  const cur = await mustGet<Schedule>('schedules', id)
  await putLocal('schedules', { ...cur, ...input, editedAt: now() })
}

export async function deleteSchedule(id: string) {
  const cur = await mustGet<Schedule>('schedules', id)
  await putLocal('schedules', { ...cur, deleted: true, editedAt: now() })
}

// ─── 동기화용 ───────────────────────────────────────────────

export interface Pending {
  todos: Todo[]
  schedules: Schedule[]
}

export async function getPending(): Promise<Pending> {
  const [todos, schedules] = await Promise.all([getAll<Local<Todo>>('todos'), getAll<Local<Schedule>>('schedules')])
  return {
    todos: todos.filter((t) => t.dirty).map(strip),
    schedules: schedules.filter((s) => s.dirty).map(strip),
  }
}

export async function countPending(): Promise<number> {
  const p = await getPending()
  return p.todos.length + p.schedules.length
}

export async function getMeta<T>(key: string): Promise<T | null> {
  const row = await getOne<{ key: string; value: T }>('meta', key)
  return row?.value ?? null
}

/**
 * 동기화 응답 반영 (하나의 트랜잭션).
 * 1) 보낸 항목: 그 사이 다시 수정되지 않았으면(editedAt 동일) dirty 해제
 * 2) 서버 항목: 기기에 아직 안 보낸 수정이 있으면 건너뜀(다음 동기화 때 보냄), 아니면 덮어씀
 */
export async function applySyncResult(sent: Pending, res: SyncResponse) {
  await transaction(['todos', 'schedules', 'meta'], 'readwrite', async (tx) => {
    const merge = async <T extends { id: string; editedAt: string }>(
      storeName: 'todos' | 'schedules', sentItems: T[], serverItems: T[],
    ) => {
      const store = tx.objectStore(storeName)
      for (const s of sentItems) {
        const cur = await promisify(store.get(s.id) as IDBRequest<Local<T> | undefined>)
        if (cur && cur.dirty && cur.editedAt === s.editedAt) {
          await promisify(store.put({ ...cur, dirty: 0 }))
        }
      }
      for (const item of serverItems) {
        const cur = await promisify(store.get(item.id) as IDBRequest<Local<T> | undefined>)
        if (cur?.dirty) continue
        await promisify(store.put({ ...item, dirty: 0 }))
      }
    }
    await merge('todos', sent.todos, res.todos)
    await merge('schedules', sent.schedules, res.schedules)

    const meta = tx.objectStore('meta')
    await promisify(meta.put({ key: 'since', value: res.serverTime }))
    await promisify(meta.put({ key: 'lastSyncedAt', value: now() }))
  })
  notify(false)
}

// ─── JSON 내보내기 / 불러오기 ─────────────────────────────────

export interface Backup {
  app: 'omnia'
  version: 1
  exportedAt: string
  todos: Todo[]
  schedules: Schedule[]
}

/** 삭제된 항목도 포함 (불러올 때 삭제 사실도 합쳐지도록) */
export async function exportAll(): Promise<Backup> {
  const [todos, schedules] = await Promise.all([getAll<Local<Todo>>('todos'), getAll<Local<Schedule>>('schedules')])
  return { app: 'omnia', version: 1, exportedAt: now(), todos: todos.map(strip), schedules: schedules.map(strip) }
}

export interface ImportResult {
  added: number
  updated: number
  skipped: number
}

const isStr = (v: unknown): v is string => typeof v === 'string'

function validTodo(v: unknown): v is Todo {
  const t = v as Todo
  return !!t && isStr(t.id) && isStr(t.title) && isStr(t.editedAt) && isStr(t.createdAt)
}

function validSchedule(v: unknown): v is Schedule {
  const s = v as Schedule
  return !!s && isStr(s.id) && isStr(s.title) && isStr(s.startAt) && isStr(s.endAt) && isStr(s.editedAt) && isStr(s.createdAt)
}

/** 같은 항목은 더 나중에 수정된 쪽을 남긴다. 반영된 항목은 다음 동기화 때 서버로 올라간다. */
export async function importAll(data: unknown): Promise<ImportResult> {
  const b = data as Backup
  if (!b || b.app !== 'omnia' || b.version !== 1 || !Array.isArray(b.todos) || !Array.isArray(b.schedules)) {
    throw new Error('Omnia 백업 파일이 아닙니다.')
  }
  const result: ImportResult = { added: 0, updated: 0, skipped: 0 }

  await transaction(['todos', 'schedules'], 'readwrite', async (tx) => {
    const merge = async <T extends { id: string; editedAt: string; updatedAt: string | null }>(
      storeName: 'todos' | 'schedules', items: unknown[], valid: (v: unknown) => v is T,
    ) => {
      const store = tx.objectStore(storeName)
      for (const item of items) {
        if (!valid(item)) {
          result.skipped++
          continue
        }
        const cur = await promisify(store.get(item.id) as IDBRequest<Local<T> | undefined>)
        if (cur && time(cur.editedAt) >= time(item.editedAt)) {
          result.skipped++
          continue
        }
        await promisify(store.put({ ...item, updatedAt: cur?.updatedAt ?? null, dirty: 1 }))
        if (cur) result.updated++
        else result.added++
      }
    }
    await merge<Todo>('todos', b.todos, validTodo)
    await merge<Schedule>('schedules', b.schedules, validSchedule)
  })
  if (result.added + result.updated > 0) notify(true)
  return result
}
