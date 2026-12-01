// 로컬 저장소: 화면은 항상 여기(IndexedDB)에서 읽고 쓴다. 서버 반영은 sync 모듈이 담당.
import type { Assignment, AssignmentInput, AssignmentStatus } from '../api/assignment'
import type { Note, NoteInput } from '../api/note'
import { KINDS, type Kind, type SyncItems, type SyncResponse } from '../api/sync'
import type { Schedule, ScheduleInput } from '../api/schedule'
import type { Todo, TodoInput } from '../api/todo'
import { datePart } from '../lib/date'
import { uuid } from '../lib/uuid'
import { getAll, getOne, promisify, transaction } from './idb'

type ItemOf<K extends Kind> = SyncItems[K][number]
type Meta = 'id' | 'deleted' | 'createdAt' | 'editedAt' | 'updatedAt'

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

// ─── 공통 CRUD ─────────────────────────────────────────────

const now = () => new Date().toISOString()
const time = (iso: string) => Date.parse(iso)

function strip<T>({ dirty: _dirty, ...rest }: Local<T>): T {
  return rest as T
}

async function alive<K extends Kind>(kind: K): Promise<ItemOf<K>[]> {
  const all = await getAll<Local<ItemOf<K>>>(kind)
  return all.filter((x) => !x.deleted).map((x) => strip<ItemOf<K>>(x))
}

async function put<K extends Kind>(kind: K, item: ItemOf<K>) {
  await transaction([kind], 'readwrite', (tx) => promisify(tx.objectStore(kind).put({ ...item, dirty: 1 })))
  notify(true)
}

async function create<K extends Kind>(kind: K, fields: Omit<ItemOf<K>, Meta>) {
  const t = now()
  await put(kind, { ...fields, id: uuid(), deleted: false, createdAt: t, editedAt: t, updatedAt: null } as ItemOf<K>)
}

async function patch<K extends Kind>(kind: K, id: string, changes: Partial<ItemOf<K>>) {
  const cur = await getOne<Local<ItemOf<K>>>(kind, id)
  if (!cur) throw new Error('항목을 찾을 수 없습니다.')
  await put(kind, { ...strip<ItemOf<K>>(cur), ...changes, editedAt: now() })
}

const remove = (kind: Kind, id: string) => patch(kind, id, { deleted: true })

// ─── 할 일 ─────────────────────────────────────────────────

/** 미완료 → 마감일(없으면 뒤로) → 최근 생성 순 */
export async function listTodos(): Promise<Todo[]> {
  return (await alive('todos')).sort((a, b) =>
    Number(a.done) - Number(b.done)
    || (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')
    || b.createdAt.localeCompare(a.createdAt))
}

export const createTodo = (input: TodoInput) => create('todos', { ...input, done: false })
export const updateTodo = (id: string, input: TodoInput) => patch('todos', id, input)
export async function toggleTodo(id: string) {
  const cur = await getOne<Todo>('todos', id)
  await patch('todos', id, { done: !cur?.done })
}
export const deleteTodo = (id: string) => remove('todos', id)

// ─── 일정 ──────────────────────────────────────────────────

export const createSchedule = (input: ScheduleInput) => create('schedules', input)
export const updateSchedule = (id: string, input: ScheduleInput) => patch('schedules', id, input)
export const deleteSchedule = (id: string) => remove('schedules', id)

// ─── 업무 지시 ──────────────────────────────────────────────

const STATUS_RANK: Record<AssignmentStatus, number> = { IN_PROGRESS: 0, RECEIVED: 1, ON_HOLD: 2, DONE: 3 }
const PRIORITY_RANK = { HIGH: 0, MEDIUM: 1, LOW: 2 } as const

/** 기한 가까운 순(없으면 뒤로) → 진행중 우선 → 우선순위 → 최근 지시 */
export async function listAssignments(): Promise<Assignment[]> {
  return (await alive('assignments')).sort((a, b) =>
    (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')
    || (a.dueTime ?? '99').localeCompare(b.dueTime ?? '99')
    || STATUS_RANK[a.status] - STATUS_RANK[b.status]
    || PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]
    || b.assignedDate.localeCompare(a.assignedDate))
}

export const createAssignment = (input: AssignmentInput) => create('assignments', input)
export const updateAssignment = (id: string, input: AssignmentInput) => patch('assignments', id, input)
export const setAssignmentStatus = (id: string, status: AssignmentStatus) => patch('assignments', id, { status })
export const deleteAssignment = (id: string) => remove('assignments', id)

/** 자동완성용 지시자 목록 (자주 쓴 순) */
export async function listRequesters(): Promise<string[]> {
  const count = new Map<string, number>()
  for (const a of await alive('assignments')) count.set(a.requester, (count.get(a.requester) ?? 0) + 1)
  return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name)
}

// ─── 메모 ──────────────────────────────────────────────────

/** 고정 → 최근 수정 순 */
export async function listNotes(): Promise<Note[]> {
  return (await alive('notes')).sort((a, b) =>
    Number(b.pinned) - Number(a.pinned) || b.editedAt.localeCompare(a.editedAt))
}

export const createNote = (input: NoteInput) => create('notes', input)
export const updateNote = (id: string, input: NoteInput) => patch('notes', id, input)
export const toggleNotePin = async (id: string) => {
  const cur = await getOne<Note>('notes', id)
  await patch('notes', id, { pinned: !cur?.pinned })
}
export const deleteNote = (id: string) => remove('notes', id)

// ─── 캘린더 ─────────────────────────────────────────────────

export interface CalendarData {
  schedules: Schedule[]
  /** 기한이 기간 안에 있는 업무 */
  assignments: Assignment[]
  /** 마감일이 기간 안에 있는 할 일 */
  todos: Todo[]
}

/** from ~ to 날짜(양 끝 포함)에 걸친 일정 + 기한/마감이 그 안에 있는 업무·할 일 */
export async function listCalendar(from: string, to: string): Promise<CalendarData> {
  const [schedules, assignments, todos] = await Promise.all([alive('schedules'), listAssignments(), listTodos()])
  const inRange = (d: string | null) => !!d && from <= d && d <= to
  return {
    schedules: schedules
      .filter((s) => datePart(s.startAt) <= to && datePart(s.endAt) >= from)
      .sort((a, b) =>
        a.startAt.localeCompare(b.startAt)
        || Number(b.allDay) - Number(a.allDay)
        || a.createdAt.localeCompare(b.createdAt)),
    assignments: assignments.filter((a) => inRange(a.dueDate)),
    todos: todos.filter((t) => inRange(t.dueDate)),
  }
}

// ─── 동기화용 ───────────────────────────────────────────────

const emptyItems = (): SyncItems => ({ todos: [], schedules: [], assignments: [], notes: [] })

export async function getPending(): Promise<SyncItems> {
  const out = emptyItems()
  await Promise.all(KINDS.map(async (kind) => {
    const all = await getAll<Local<ItemOf<typeof kind>>>(kind)
    ;(out[kind] as ItemOf<typeof kind>[]) = all.filter((x) => x.dirty).map((x) => strip<ItemOf<typeof kind>>(x))
  }))
  return out
}

export async function countPending(): Promise<number> {
  const p = await getPending()
  return KINDS.reduce((n, k) => n + p[k].length, 0)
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
export async function applySyncResult(sent: SyncItems, res: SyncResponse) {
  await transaction([...KINDS, 'meta'], 'readwrite', async (tx) => {
    for (const kind of KINDS) {
      const store = tx.objectStore(kind)
      for (const s of sent[kind]) {
        const cur = await promisify(store.get(s.id) as IDBRequest<Local<typeof s> | undefined>)
        if (cur && cur.dirty && cur.editedAt === s.editedAt) {
          await promisify(store.put({ ...cur, dirty: 0 }))
        }
      }
      for (const item of res[kind] ?? []) {
        const cur = await promisify(store.get(item.id) as IDBRequest<Local<typeof item> | undefined>)
        if (cur?.dirty) continue
        await promisify(store.put({ ...item, dirty: 0 }))
      }
    }
    const meta = tx.objectStore('meta')
    await promisify(meta.put({ key: 'since', value: res.serverTime }))
    await promisify(meta.put({ key: 'lastSyncedAt', value: now() }))
  })
  notify(false)
}

// ─── JSON 내보내기 / 불러오기 ─────────────────────────────────

export interface Backup extends SyncItems {
  app: 'omnia'
  /** v1: 할 일·일정, v2: + 업무 지시·메모 */
  version: 2
  exportedAt: string
}

/** 삭제된 항목도 포함 (불러올 때 삭제 사실도 합쳐지도록) */
export async function exportAll(): Promise<Backup> {
  const items = emptyItems()
  await Promise.all(KINDS.map(async (kind) => {
    const all = await getAll<Local<ItemOf<typeof kind>>>(kind)
    ;(items[kind] as ItemOf<typeof kind>[]) = all.map((x) => strip<ItemOf<typeof kind>>(x))
  }))
  return { app: 'omnia', version: 2, exportedAt: now(), ...items }
}

export interface ImportResult {
  added: number
  updated: number
  skipped: number
}

const isStr = (v: unknown): v is string => typeof v === 'string'
type Rec = Record<string, unknown>
const hasMeta = (x: Rec) => isStr(x.id) && isStr(x.editedAt) && isStr(x.createdAt)

/** 종류별 최소 검증 + 정규화 (잘못된 항목은 null → 건너뜀) */
const NORMALIZE: Record<Kind, (x: Rec) => Rec | null> = {
  todos: (x) => (hasMeta(x) && isStr(x.title) ? x : null),
  schedules: (x) => (hasMeta(x) && isStr(x.title) && isStr(x.startAt) && isStr(x.endAt) ? x : null),
  assignments: (x) => (hasMeta(x) && isStr(x.title) && isStr(x.requester) && isStr(x.assignedDate) ? x : null),
  notes: (x) => (hasMeta(x) ? { ...x, tags: Array.isArray(x.tags) ? x.tags.filter(isStr) : [] } : null),
}

/** 같은 항목은 더 나중에 수정된 쪽을 남긴다. 반영된 항목은 다음 동기화 때 서버로 올라간다. */
export async function importAll(data: unknown): Promise<ImportResult> {
  const b = (data ?? {}) as { app?: unknown; version?: unknown } & Partial<Record<Kind, unknown>>
  if (!b || b.app !== 'omnia' || (b.version !== 1 && b.version !== 2) || !Array.isArray(b.todos) || !Array.isArray(b.schedules)) {
    throw new Error('Omnia 백업 파일이 아닙니다.')
  }
  const result: ImportResult = { added: 0, updated: 0, skipped: 0 }

  await transaction(KINDS, 'readwrite', async (tx) => {
    for (const kind of KINDS) {
      const items: unknown[] = Array.isArray(b[kind]) ? b[kind] : [] // v1 백업에는 업무·메모가 없음
      const store = tx.objectStore(kind)
      for (const raw of items) {
        const item = raw && typeof raw === 'object' ? NORMALIZE[kind](raw as Rec) : null
        if (!item) {
          result.skipped++
          continue
        }
        const cur = await promisify(store.get(item.id as string) as IDBRequest<Local<Rec> | undefined>)
        if (cur && time(cur.editedAt as string) >= time(item.editedAt as string)) {
          result.skipped++
          continue
        }
        await promisify(store.put({ ...item, updatedAt: cur?.updatedAt ?? null, dirty: 1 }))
        if (cur) result.updated++
        else result.added++
      }
    }
  })
  if (result.added + result.updated > 0) notify(true)
  return result
}
