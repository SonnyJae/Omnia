// 로컬 저장소: 화면은 항상 여기(IndexedDB)에서 읽고 쓴다. 서버 반영은 sync 모듈이 담당.
import type { Assignment, AssignmentInput, AssignmentStatus } from '../api/assignment'
import type { Note, NoteInput } from '../api/note'
import { KINDS, type Kind, type SyncItems, type SyncResponse } from '../api/sync'
import type { Schedule, ScheduleInput, ScheduleOccurrence } from '../api/schedule'
import type { Todo, TodoInput, TodoStatus } from '../api/todo'
import { addDays, addMinutes, datePart, localDate, timePart, today as todayStr, weekStart } from '../lib/date'
import { daysBetween, keepPattern, nextDue, normalizeRule, occurrencesBetween, upcomingDay } from '../lib/recurrence'
import { clearTasks, toggleTask } from '../lib/markdownTasks'
import { forgetUndo, recordUndo, showUndo } from '../lib/undo'
import { uuid } from '../lib/uuid'
import { fileRefs, isFileId, plainNote, type FileRef } from '../lib/fileText'
import { getAll, getOne, promisify, transaction } from './idb'
import { deleteFiles, fromBase64, listFiles, saveFiles, toBase64 } from './files'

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

function emit(local: boolean) {
  listeners.forEach((fn) => fn(local))
}

// 다른 창(빠른 메모, 브라우저 탭)에서 바꾼 내용도 바로 보이게
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('omnia')
if (channel) channel.onmessage = (e) => emit(e.data === true)

function notify(local: boolean) {
  emit(local)
  channel?.postMessage(local)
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

/** @returns 새 항목 id */
async function create<K extends Kind>(kind: K, fields: Omit<ItemOf<K>, Meta>): Promise<string> {
  const t = now()
  const id = uuid()
  await put(kind, { ...fields, id, deleted: false, createdAt: t, editedAt: t, updatedAt: null } as ItemOf<K>)
  return id
}

async function patch<K extends Kind>(kind: K, id: string, changes: Partial<ItemOf<K>>) {
  const cur = await getOne<Local<ItemOf<K>>>(kind, id)
  if (!cur) throw new Error('항목을 찾을 수 없습니다.')
  if (isPurged(cur)) return // 완전히 삭제한 항목은 되살아나지 않게
  await put(kind, { ...strip<ItemOf<K>>(cur), ...changes, editedAt: now() })
}

/** 사용자가 새로 추가 (Ctrl+Z 로 취소 가능) */
async function add<K extends Kind>(kind: K, fields: Omit<ItemOf<K>, Meta>) {
  const id = await create(kind, fields)
  recordUndo(`${KIND_LABEL[kind]} 추가했어요`, () => patch(kind, id, { deleted: true } as Partial<ItemOf<K>>), id)
}

const KIND_LABEL: Record<Kind, string> = { todos: '할 일을', schedules: '일정을', assignments: '업무를', notes: '메모를' }

/** 삭제 (휴지통으로) + 되돌리기 */
async function remove(kind: Kind, id: string) {
  await patch(kind, id, { deleted: true })
  showUndo(`${KIND_LABEL[kind]} 휴지통으로 옮겼어요`, () => patch(kind, id, { deleted: false }), id)
}

/** 메모 속 체크 목록의 index 번째 항목 체크·해제 (field = 마크다운이 든 칸) */
export async function toggleMemoTask(
  kind: 'todos' | 'schedules' | 'assignments' | 'notes',
  id: string,
  field: 'memo' | 'instructions' | 'result' | 'content',
  index: number,
) {
  const cur = await getOne<Record<string, unknown>>(kind, id)
  const text = cur?.[field]
  if (typeof text !== 'string') return
  const next = toggleTask(text, index)
  if (next !== text) await undoable(kind, id, '체크를 바꿨어요', { [field]: next } as Partial<ItemOf<typeof kind>>, true)
}

/** 휴지통에서 되살리기 */
export const restore = (kind: Kind, id: string) => undoable(kind, id, `${KIND_LABEL[kind]} 되살렸어요`, { deleted: false }, true)

/** 바꾸고, 바꾸기 전 값으로 되돌리는 실행 취소 등록 (quiet = 안내 없이 Ctrl+Z 로만) */
async function undoable<K extends Kind>(kind: K, id: string, message: string, changes: Partial<ItemOf<K>>, quiet = false) {
  const cur = await getOne<ItemOf<K>>(kind, id)
  if (!cur) return
  const before = Object.fromEntries(Object.keys(changes).map((k) => [k, (cur as unknown as Record<string, unknown>)[k] ?? null])) as Partial<ItemOf<K>>
  await patch(kind, id, changes)
  ;(quiet ? recordUndo : showUndo)(message, () => patch(kind, id, before), id)
}

// ─── 할 일 ─────────────────────────────────────────────────

/**
 * 미완료 → (직접 정렬 전 항목이 위: 마감일 → 최근 생성) → 드래그로 정한 순서.
 * 한 번도 드래그하지 않았으면 예전처럼 마감일·생성순.
 */
export async function listTodos(): Promise<Todo[]> {
  const order = (t: Todo) => t.sortOrder ?? null
  return (await alive('todos')).map((t) => ({ ...t, tags: t.tags ?? [], checklist: t.checklist ?? [], dueTime: t.dueTime ?? null, status: t.status ?? null, result: t.result ?? null })).sort((a, b) =>
    Number(a.done) - Number(b.done)
    || Number(order(a) !== null) - Number(order(b) !== null)
    || (order(a) ?? 0) - (order(b) ?? 0)
    || (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')
    || b.createdAt.localeCompare(a.createdAt))
}

/** 드래그 결과: 보이는 순서대로 0,1,2… 번호를 다시 매긴다 (바뀐 항목만 저장, 알림은 한 번) */
export async function reorderTodos(ids: string[]) {
  const before = await saveOrder(ids.map((id, i) => [id, i]))
  if (before.length) recordUndo('순서를 바꿨어요', async () => { await saveOrder(before) })
}

type Order = [id: string, sortOrder: number | null]

/** @returns 바뀐 항목들의 이전 순서 */
async function saveOrder(order: Order[]): Promise<Order[]> {
  const t = now()
  const before: Order[] = []
  await transaction(['todos'], 'readwrite', async (tx) => {
    const store = tx.objectStore('todos')
    for (const [id, sortOrder] of order) {
      const cur = await promisify(store.get(id) as IDBRequest<Local<Todo> | undefined>)
      if (!cur || (cur.sortOrder ?? null) === sortOrder) continue
      await promisify(store.put({ ...cur, sortOrder, editedAt: t, dirty: 1 }))
      before.push([id, cur.sortOrder ?? null])
    }
  })
  if (before.length) notify(true)
  return before
}

/** 마감일만 옮긴 값 (반복 할 일은 이번 것만 옮기고 반복 요일·날짜는 그대로) */
function dueChange(t: Todo, date: string): Partial<Todo> {
  const rule = normalizeRule(t.recurrence)
  return { dueDate: date, recurrence: rule && t.dueDate ? keepPattern(rule, t.dueDate) : t.recurrence ?? null }
}

/** 할 일 마감일 옮기기 (캘린더에서 끌기, 내일로 미루기) */
export async function moveTodoDue(id: string, date: string) {
  const cur = await getOne<Todo>('todos', id)
  if (cur) await undoable('todos', id, `마감일을 ${date.slice(5).replace('-', '/')}로 옮겼어요`, dueChange(cur, date))
}

/** 기한이 지난 할 일을 모두 오늘로 (한 번에 되돌리기) */
export async function moveOverdueTodosToToday() {
  const today = todayStr()
  const late = (await listTodos()).filter((t) => !t.done && t.dueDate && t.dueDate < today)
  for (const t of late) await patch('todos', t.id, dueChange(t, today))
  if (!late.length) return
  showUndo(`할 일 ${late.length}개를 오늘로 옮겼어요`, async () => {
    for (const t of late) await patch('todos', t.id, { dueDate: t.dueDate, recurrence: t.recurrence ?? null })
  })
}

/** 반복은 마감일이 있어야 의미가 있다 */
const todoFields = (input: TodoInput): TodoInput => ({
  ...input,
  recurrence: input.dueDate ? normalizeRule(input.recurrence) : null,
  // 마감 시각은 마감일이 있을 때만, 상태 '대기'는 null 로
  dueTime: input.dueDate ? input.dueTime?.slice(0, 5) || null : null,
  status: input.status && input.status !== 'TODO' ? input.status : null,
  result: input.result?.trim() || null,
  checklist: (input.checklist ?? []).map((c) => ({ ...c, text: c.text.trim() })).filter((c) => c.text),
})

export const createTodo = (input: TodoInput) => add('todos', { ...todoFields(input), done: false })

export async function updateTodo(id: string, input: TodoInput) {
  const cur = await getOne<Todo>('todos', id)
  const fields = todoFields(input)
  // 마감일을 직접 바꾸면 그 날짜가 새 기준일
  if (fields.recurrence && cur && cur.dueDate !== fields.dueDate) fields.recurrence = { ...fields.recurrence, anchor: null }
  await undoable('todos', id, '할 일을 수정했어요', fields, true)
}

/**
 * 완료 토글. 반복 할 일을 완료하면 다음 회차를 새 할 일로 만들고,
 * 완료한 항목은 반복을 떼어 기록으로 남긴다 (다시 미완료로 돌려도 회차가 두 번 생기지 않게).
 */
export async function toggleTodo(id: string) {
  const cur = await getOne<Todo>('todos', id)
  if (!cur) return
  const rule = normalizeRule(cur.recurrence)
  if (!cur.done && rule && cur.dueDate) {
    const next = nextDue(rule, cur.dueDate, todayStr())
    let spawned: string | null = null
    if (next) {
      spawned = await create('todos', {
        title: cur.title, priority: cur.priority, memo: cur.memo && clearTasks(cur.memo), done: false, sortOrder: cur.sortOrder ?? null, tags: cur.tags ?? [],
        // 다음 회차: 체크리스트는 체크를 풀고, 상태·결과는 새로
        dueTime: cur.dueTime ?? null, status: null, result: null, checklist: (cur.checklist ?? []).map((c) => ({ ...c, done: false })),
        dueDate: next, recurrence: { ...rule, anchor: rule.anchor ?? cur.dueDate },
      })
    }
    await patch('todos', id, { done: true, recurrence: null, completedAt: now() })
    showUndo(next ? `완료! 다음 회차 ${next.slice(5).replace('-', '/')}` : '완료했어요', async () => {
      if (spawned) await patch('todos', spawned, { deleted: true })
      await patch('todos', id, { done: false, recurrence: cur.recurrence ?? null, completedAt: null })
    })
    return
  }
  await undoable('todos', id, cur.done ? '완료를 취소했어요' : '완료했어요', { done: !cur.done, completedAt: cur.done ? null : now() }, cur.done)
}
export const deleteTodo = (id: string) => remove('todos', id)

/** 할 일 진행 상태만 바꾸기 (상세 창) */
export const setTodoStatus = (id: string, status: TodoStatus) =>
  undoable('todos', id, '할 일 상태를 바꿨어요', { status: status === 'TODO' ? null : status }, true)

/** 할 일 체크리스트 한 줄 완료 토글 */
export async function toggleTodoChecklistItem(id: string, index: number) {
  const cur = await getOne<Todo>('todos', id)
  const list = cur?.checklist ?? []
  if (!list[index]) return
  await undoable('todos', id, '체크를 바꿨어요', { checklist: list.map((c, i) => (i === index ? { ...c, done: !c.done } : c)) }, true)
}

// ─── 일정 ──────────────────────────────────────────────────

const scheduleFields = (input: ScheduleInput): ScheduleInput => ({ ...input, recurrence: normalizeRule(input.recurrence) })

export const createSchedule = (input: ScheduleInput) => add('schedules', scheduleFields(input))
export const updateSchedule = (id: string, input: ScheduleInput) =>
  undoable('schedules', id, '일정을 수정했어요', scheduleFields(input), true)
export const deleteSchedule = (id: string) => remove('schedules', id)

/**
 * 상세 창용: 일정 하나 (반복 일정이면 occurrence 날짜의 회차로). 지워졌거나 그 회차가 빠졌으면 null
 */
export async function getScheduleOccurrence(id: string, occurrence?: string): Promise<ScheduleOccurrence | null> {
  const s = await getOne<Schedule>('schedules', id)
  if (!s || s.deleted) return null
  if (!occurrence || !normalizeRule(s.recurrence)) return s
  return expandSchedule(s, occurrence, occurrence).find((o) => o.occurrence === occurrence) ?? null
}

/** 반복 일정에서 한 회차만 삭제 (건너뛸 날짜로 추가) */
export async function deleteScheduleOccurrence(id: string, date: string) {
  const cur = await getOne<Schedule>('schedules', id)
  const rule = normalizeRule(cur?.recurrence)
  if (!rule) return remove('schedules', id)
  await patch('schedules', id, { recurrence: { ...rule, except: [...new Set([...rule.except, date])].sort() } })
  showUndo(`${date.slice(5).replace('-', '/')} 일정만 삭제했어요`, () => patch('schedules', id, { recurrence: rule }))
}

/** 반복 일정의 한 회차만 따로 떼어 내기: 그 날은 반복에서 건너뛰고 일반 일정으로 하나 만든다 */
async function detachOccurrence(series: Schedule, occurrence: string, input: ScheduleInput, message: string) {
  const rule = normalizeRule(series.recurrence)
  if (!rule) return
  const copy = await create('schedules', { ...input, recurrence: null })
  await patch('schedules', series.id, { recurrence: { ...rule, except: [...new Set([...rule.except, occurrence])].sort() } })
  showUndo(message, async () => {
    await patch('schedules', copy, { deleted: true })
    await patch('schedules', series.id, { recurrence: rule })
  })
}

/** 반복 일정에서 이 날만 수정 (나머지 회차는 그대로) */
export async function updateScheduleOccurrence(id: string, occurrence: string, input: ScheduleInput) {
  const cur = await getOne<Schedule>('schedules', id)
  if (cur) await detachOccurrence(cur, occurrence, input, `${occurrence.slice(5).replace('-', '/')} 일정만 수정했어요`)
}

/**
 * 캘린더에서 일정 옮기기: fromDay 칸에서 toDay 칸으로 끌어 놓은 만큼 날짜를 민다 (시각·길이 유지).
 * 주 보기에서는 시각도 shiftMin 분만큼 민다.
 * 반복 일정의 한 회차면 그 회차만 빼고(건너뛸 날짜) 옮긴 날짜에 따로 하나 만든다.
 */
export async function moveSchedule(id: string, fromDay: string, toDay: string, occurrence?: string, shiftMin = 0) {
  const shift = daysBetween(fromDay, toDay)
  if (shift === 0 && shiftMin === 0) return
  const cur = await getOne<Schedule>('schedules', id)
  if (!cur) return
  const move = (dt: string) => addMinutes(addDays(datePart(dt), shift) + dt.slice(10), shiftMin)
  const day = toDay.slice(5).replace('-', '/')
  const message = shiftMin ? `일정을 ${day} ${timePart(move(cur.startAt))}에 옮겨 놓았어요` : `${day}로 옮겼어요`
  if (normalizeRule(cur.recurrence) && occurrence) {
    const span = daysBetween(datePart(cur.startAt), datePart(cur.endAt))
    const startAt = occurrence + cur.startAt.slice(10)
    const endAt = addDays(occurrence, span) + cur.endAt.slice(10)
    await detachOccurrence(cur, occurrence, {
      title: cur.title, allDay: cur.allDay, location: cur.location, memo: cur.memo, recurrence: null,
      startAt: move(startAt), endAt: move(endAt),
    }, `${message} (이 날만)`)
    return
  }
  await undoable('schedules', id, message, { startAt: move(cur.startAt), endAt: move(cur.endAt) })
}

/** 반복 일정을 from~to 에 걸친 회차들로 펼친다 (반복 없는 일정은 그대로, 기간 밖이면 제외) */
function expandSchedule(s: Schedule, from: string, to: string): ScheduleOccurrence[] {
  const rule = normalizeRule(s.recurrence)
  const startDay = datePart(s.startAt)
  if (!rule) return datePart(s.startAt) <= to && datePart(s.endAt) >= from ? [s] : []
  const span = daysBetween(startDay, datePart(s.endAt)) // 여러 날 일정: 회차마다 같은 길이
  return occurrencesBetween(rule, startDay, addDays(from, -span), to).map((day) => ({
    ...s,
    startAt: day + s.startAt.slice(10),
    endAt: addDays(day, span) + s.endAt.slice(10),
    occurrence: day,
    series: s,
  }))
}

// ─── 업무 지시 ──────────────────────────────────────────────

const STATUS_RANK: Record<AssignmentStatus, number> = { IN_PROGRESS: 0, RECEIVED: 1, ON_HOLD: 2, DONE: 3 }
export const PRIORITY_RANK = { HIGH: 0, MEDIUM: 1, LOW: 2 } as const

/** 기한 가까운 순(없으면 뒤로) → 진행중 우선 → 우선순위 → 최근 지시 */
export async function listAssignments(): Promise<Assignment[]> {
  // 체크리스트 도입 전에 저장된 항목은 checklist 가 없다
  return (await alive('assignments')).map((a) => ({ ...a, checklist: a.checklist ?? [], tags: a.tags ?? [] })).sort((a, b) =>
    (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')
    || (a.dueTime ?? '99').localeCompare(b.dueTime ?? '99')
    || STATUS_RANK[a.status] - STATUS_RANK[b.status]
    || PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]
    || b.assignedDate.localeCompare(a.assignedDate))
}

export const createAssignment = (input: AssignmentInput) =>
  add('assignments', { ...input, completedAt: input.status === 'DONE' ? now() : null })

/** 상태가 완료로 바뀌면 완료 시각 기록, 완료에서 벗어나면 지움 */
async function withCompletion(id: string, status: AssignmentStatus): Promise<Partial<Assignment>> {
  const cur = await getOne<Assignment>('assignments', id)
  if (status !== 'DONE') return { completedAt: null }
  return { completedAt: cur?.status === 'DONE' ? cur.completedAt ?? null : now() }
}

export async function updateAssignment(id: string, input: AssignmentInput) {
  await undoable('assignments', id, '업무를 수정했어요', { ...input, ...(await withCompletion(id, input.status)) }, true)
}
/** 캘린더에서 업무 기한 옮기기 */
export const moveAssignmentDue = (id: string, date: string) =>
  undoable('assignments', id, `기한을 ${date.slice(5).replace('-', '/')}로 옮겼어요`, { dueDate: date })

/** 칸반에서 상태 옮기기 (항상 되돌리기 가능) */
export async function moveAssignmentStatus(id: string, status: AssignmentStatus) {
  const label: Record<AssignmentStatus, string> = { RECEIVED: '접수로', IN_PROGRESS: '진행중으로', ON_HOLD: '보류로', DONE: '완료로' }
  await undoable('assignments', id, `${label[status]} 옮겼어요`, { status, ...(await withCompletion(id, status)) })
}

export async function setAssignmentStatus(id: string, status: AssignmentStatus) {
  const done = status === 'DONE'
  await undoable('assignments', id, done ? '업무를 완료했어요' : '업무 상태를 바꿨어요', { status, ...(await withCompletion(id, status)) }, !done)
}
export const deleteAssignment = (id: string) => remove('assignments', id)

/** 체크리스트 한 줄 완료 토글 */
export async function toggleChecklistItem(id: string, index: number) {
  const cur = await getOne<Assignment>('assignments', id)
  const list = cur?.checklist ?? []
  if (!list[index]) return
  await undoable('assignments', id, '체크를 바꿨어요', { checklist: list.map((c, i) => (i === index ? { ...c, done: !c.done } : c)) }, true)
}

/** 자동완성용 지시자 목록 (자주 쓴 순) */
export async function listRequesters(): Promise<string[]> {
  const count = new Map<string, number>()
  for (const a of await alive('assignments')) count.set(a.requester, (count.get(a.requester) ?? 0) + 1)
  return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name)
}

// ─── 메모 ──────────────────────────────────────────────────

/** 고정 → 최근 수정 순 */
export async function listNotes(): Promise<Note[]> {
  return (await alive('notes')).map((n) => ({ ...n, links: n.links ?? [] })).sort((a, b) =>
    Number(b.pinned) - Number(a.pinned) || b.editedAt.localeCompare(a.editedAt))
}

export const createNote = (input: NoteInput) => add('notes', input)

/** 연결 키: 'assignments:<id>' / 'schedules:<id>' */
export type LinkKind = 'assignments' | 'schedules'
export const linkKey = (kind: LinkKind, id: string) => `${kind}:${id}`

/** 일정으로 이동할 때 열 날짜: 반복 일정은 다음 회차 */
export function scheduleDay(s: Schedule): string {
  const rule = normalizeRule(s.recurrence)
  const start = datePart(s.startAt)
  return rule ? upcomingDay(rule, start, todayStr()) : start
}

export interface LinkTarget {
  key: string
  kind: LinkKind
  id: string
  title: string
  /** 보조 정보 (지시자 / 날짜) */
  sub: string
  /** 일정: 이동할 날짜 */
  date?: string
}

/** 메모에 연결할 수 있는 업무·일정 (최근 것부터) */
export async function listLinkTargets(): Promise<LinkTarget[]> {
  const [assignments, schedules] = await Promise.all([listAssignments(), alive('schedules')])
  return [
    ...assignments
      .sort((a, b) => b.editedAt.localeCompare(a.editedAt))
      .map((a) => ({ key: linkKey('assignments', a.id), kind: 'assignments' as const, id: a.id, title: a.title, sub: a.requester })),
    ...schedules
      .sort((a, b) => b.startAt.localeCompare(a.startAt))
      .map((s) => ({
        key: linkKey('schedules', s.id), kind: 'schedules' as const, id: s.id, title: s.title,
        sub: scheduleDay(s).slice(5).replace('-', '/') + (s.recurrence ? ' 🔁' : ''), date: scheduleDay(s),
      })),
  ]
}
export const updateNote = (id: string, input: NoteInput) => undoable('notes', id, '메모를 수정했어요', input, true)
export const toggleNotePin = async (id: string) => {
  const cur = await getOne<Note>('notes', id)
  await undoable('notes', id, cur?.pinned ? '고정을 풀었어요' : '메모를 고정했어요', { pinned: !cur?.pinned }, true)
}
export const deleteNote = (id: string) => remove('notes', id)

/** 메모(휴지통 포함)에 쓰인 첨부 파일 */
export async function listFileRefs(): Promise<FileRef[]> {
  const refs = (await getAll<Note>('notes')).flatMap((n) => fileRefs(n.content))
  return [...new Map(refs.map((f) => [f.id, f])).values()]
}

/** 동기화로 첨부 파일을 받았을 때 화면 갱신 */
export const filesChanged = () => notify(false)

/** 어느 메모에도 없는 첨부 파일 지우기. 쓰는 중인 메모의 것일 수 있어 keepMs 안에 넣은 것은 둔다 */
export async function cleanFiles(keepMs = 86_400_000) {
  const used = new Set((await listFileRefs()).map((f) => f.id))
  const before = Date.now() - keepMs
  await deleteFiles((await listFiles()).filter((p) => !used.has(p.id) && p.savedAt < before).map((p) => p.id))
}

// ─── 캘린더 ─────────────────────────────────────────────────

export interface CalendarData {
  /** 반복 일정은 회차별로 펼쳐져 있다 */
  schedules: ScheduleOccurrence[]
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
      .flatMap((s) => expandSchedule(s, from, to))
      .sort((a, b) =>
        a.startAt.localeCompare(b.startAt)
        || Number(b.allDay) - Number(a.allDay)
        || a.createdAt.localeCompare(b.createdAt)),
    assignments: assignments.filter((a) => inRange(a.dueDate)),
    todos: todos.filter((t) => inRange(t.dueDate)),
  }
}

// ─── 오늘 화면 ──────────────────────────────────────────────

export interface TodayData {
  today: string
  /** 기한이 지났는데 끝나지 않은 업무·할 일 */
  overdueAssignments: Assignment[]
  overdueTodos: Todo[]
  /** 오늘에 걸친 일정 */
  schedules: ScheduleOccurrence[]
  dueAssignments: Assignment[]
  dueTodos: Todo[]
  /** 마감일 없는 미완료 할 일 (오늘 화면 '오늘 할 일'에 함께) */
  undatedTodos: Todo[]
  /** 진행중(기한이 오늘·지남인 것 제외) */
  inProgress: Assignment[]
  /** 내일부터 7일 */
  upcoming: CalendarData
  pinnedNotes: Note[]
  /** 기기에 데이터가 하나도 없음 (첫 실행) */
  empty: boolean
}

export async function loadToday(): Promise<TodayData> {
  const today = todayStr()
  const tomorrow = addDays(today, 1)
  const weekEnd = addDays(today, 7)

  const [assignments, todos, todayCal, upcoming, notes, empty] = await Promise.all([
    listAssignments(), listTodos(), listCalendar(today, today), listCalendar(tomorrow, weekEnd), listNotes(), isLocalEmpty(),
  ])
  const open = assignments.filter((a) => a.status !== 'DONE')
  const openTodos = todos.filter((t) => !t.done)
  return {
    today,
    overdueAssignments: open.filter((a) => a.dueDate && a.dueDate < today),
    overdueTodos: openTodos.filter((t) => t.dueDate && t.dueDate < today),
    schedules: todayCal.schedules,
    dueAssignments: open.filter((a) => a.dueDate === today),
    dueTodos: openTodos.filter((t) => t.dueDate === today),
    undatedTodos: openTodos.filter((t) => !t.dueDate),
    inProgress: open.filter((a) => a.status === 'IN_PROGRESS' && !(a.dueDate && a.dueDate <= today)),
    upcoming: {
      schedules: upcoming.schedules,
      assignments: upcoming.assignments.filter((a) => a.status !== 'DONE'),
      todos: upcoming.todos.filter((t) => !t.done),
    },
    pinnedNotes: notes.filter((n) => n.pinned),
    empty,
  }
}

// ─── 주간 리뷰 ──────────────────────────────────────────────

export interface WeekData {
  /** 월요일 ~ 일요일 */
  start: string
  end: string
  isCurrent: boolean
  /** 이 주에 완료한 할 일·업무 (완료 시각 기준, 기능 이전 항목은 마지막 수정 시각) */
  doneTodos: Todo[]
  doneAssignments: Assignment[]
  /** 이 주에 지시받은 업무 */
  newAssignments: Assignment[]
  schedules: ScheduleOccurrence[]
  /** 이 주에 쓴 메모 */
  notes: Note[]
  /** 지금 기준: 기한이 이 주 안이거나 그 전인데 끝나지 않은 일 (지난 주를 봐도 아직 안 끝난 것만) */
  overdueTodos: Todo[]
  overdueAssignments: Assignment[]
  inProgress: Assignment[]
  onHold: Assignment[]
  /** 다음 주 (일정 + 끝나지 않은 기한) */
  next: CalendarData
}

const completedOn = (x: { completedAt?: string | null; editedAt: string }) => localDate(x.completedAt ?? x.editedAt)

export async function loadWeek(anyDay: string): Promise<WeekData> {
  const start = weekStart(anyDay)
  const end = addDays(start, 6)
  const today = todayStr()
  const inWeek = (d: string | null | undefined) => !!d && start <= d && d <= end
  const [todos, assignments, notes, cal, next] = await Promise.all([
    listTodos(), listAssignments(), listNotes(), listCalendar(start, end), listCalendar(addDays(start, 7), addDays(start, 13)),
  ])
  const open = assignments.filter((a) => a.status !== 'DONE')
  const byCompleted = <T extends { completedAt?: string | null; editedAt: string }>(a: T, b: T) =>
    (a.completedAt ?? a.editedAt).localeCompare(b.completedAt ?? b.editedAt)
  const lateBy = (due: string | null) => !!due && due <= end && due < today
  return {
    start,
    end,
    isCurrent: inWeek(today),
    doneTodos: todos.filter((t) => t.done && inWeek(completedOn(t))).sort(byCompleted),
    doneAssignments: assignments.filter((a) => a.status === 'DONE' && inWeek(completedOn(a))).sort(byCompleted),
    newAssignments: assignments.filter((a) => inWeek(a.assignedDate)),
    schedules: cal.schedules,
    notes: notes.filter((n) => inWeek(localDate(n.createdAt))),
    overdueTodos: todos.filter((t) => !t.done && lateBy(t.dueDate)),
    overdueAssignments: open.filter((a) => lateBy(a.dueDate)),
    inProgress: open.filter((a) => a.status === 'IN_PROGRESS'),
    onHold: open.filter((a) => a.status === 'ON_HOLD'),
    next: {
      schedules: next.schedules,
      assignments: next.assignments.filter((a) => a.status !== 'DONE'),
      todos: next.todos.filter((t) => !t.done),
    },
  }
}

// ─── 휴지통 ─────────────────────────────────────────────────

/** 휴지통에서 보여 주는 기간 (그보다 오래된 삭제 항목은 숨김) */
export const TRASH_DAYS = 30

export interface TrashItem {
  kind: Kind
  id: string
  title: string
  /** 삭제한 시각 (마지막 수정) */
  deletedAt: string
}

const trashTitle = (kind: Kind, x: Record<string, unknown>): string => {
  if (kind === 'notes') {
    const t = (x.title as string | null) || plainNote(x.content as string | null).split('\n')[0]
    return t.slice(0, 80) || '(빈 메모)'
  }
  return String(x.title ?? '')
}

export async function listTrash(): Promise<TrashItem[]> {
  const since = Date.now() - TRASH_DAYS * 86_400_000
  const out: TrashItem[] = []
  for (const kind of KINDS) {
    const all = await getAll<Local<ItemOf<typeof kind>>>(kind)
    for (const x of all) {
      if (!x.deleted || isPurged(x) || time(x.editedAt) < since) continue
      out.push({ kind, id: x.id, title: trashTitle(kind, x as unknown as Record<string, unknown>), deletedAt: x.editedAt })
    }
  }
  return out.sort((a, b) => b.deletedAt.localeCompare(a.deletedAt))
}

/**
 * 완전히 삭제한 항목의 제목. 기록째 지우면 다른 기기나 옛 백업에서 되살아나므로,
 * 내용은 모두 비우고 '지워졌다'는 표시만 남긴다 (서버도 제목은 비울 수 없다).
 */
const PURGED = '(완전히 삭제됨)'
const isPurged = (x: { deleted: boolean; title: string | null }) => x.deleted && x.title === PURGED
const EMPTY_DAY = '2000-01-01'

const BLANK: { [K in Kind]: Omit<ItemOf<K>, Meta> } = {
  todos: { title: PURGED, done: false, dueDate: null, priority: 'MEDIUM', memo: null, recurrence: null, completedAt: null, sortOrder: null, tags: [] },
  schedules: { title: PURGED, allDay: true, startAt: `${EMPTY_DAY}T00:00:00`, endAt: `${EMPTY_DAY}T00:00:00`, location: null, memo: null, recurrence: null },
  assignments: {
    title: PURGED, requester: PURGED, assignedDate: EMPTY_DAY, dueDate: null, dueTime: null, status: 'RECEIVED', priority: 'MEDIUM',
    instructions: null, result: null, checklist: [], completedAt: null, tags: [],
  },
  notes: { title: PURGED, content: null, pinned: false, tags: [], links: [] },
}

/** 휴지통에서 완전히 삭제 (되돌릴 수 없음) */
export async function purge(items: Pick<TrashItem, 'kind' | 'id'>[]) {
  const t = now()
  const files = new Set<string>()
  await transaction(KINDS, 'readwrite', async (tx) => {
    for (const { kind, id } of items) {
      const store = tx.objectStore(kind)
      const cur = await promisify(store.get(id) as IDBRequest<Local<ItemOf<typeof kind>> | undefined>)
      if (cur?.deleted && 'content' in cur) fileRefs(cur.content).forEach((f) => files.add(f.id))
      if (cur?.deleted) await promisify(store.put({ ...cur, ...BLANK[kind], editedAt: t, dirty: 1 }))
    }
  })
  for (const f of await listFileRefs()) files.delete(f.id) // 다른 메모에도 있는 파일은 남긴다
  await deleteFiles([...files])
  forgetUndo(items.map((x) => x.id))
  notify(true)
}

// ─── 통합 검색 ──────────────────────────────────────────────

export interface SearchResult {
  todos: Todo[]
  assignments: Assignment[]
  schedules: Schedule[]
  notes: Note[]
}

const SEARCH_LIMIT = 30

/** 공백으로 나눈 모든 단어가 들어 있는 항목 (대소문자 무시) */
export async function searchAll(query: string): Promise<SearchResult> {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return { todos: [], assignments: [], schedules: [], notes: [] }
  const hit = (...fields: (string | null | undefined)[]) => {
    const text = fields.filter(Boolean).join('\n').toLowerCase()
    return words.every((w) => text.includes(w))
  }
  const [todos, assignments, schedules, notes] = await Promise.all([
    listTodos(), listAssignments(), alive('schedules'), listNotes(),
  ])
  return {
    todos: todos.filter((t) => hit(t.title, t.memo, t.result, ...(t.checklist ?? []).map((c) => c.text), ...(t.tags ?? []))).slice(0, SEARCH_LIMIT),
    assignments: assignments
      .filter((a) => hit(a.title, a.requester, a.instructions, a.result, ...a.checklist.map((c) => c.text), ...(a.tags ?? [])))
      .slice(0, SEARCH_LIMIT),
    schedules: schedules
      .filter((s) => hit(s.title, s.location, s.memo))
      .sort((a, b) => b.startAt.localeCompare(a.startAt))
      .slice(0, SEARCH_LIMIT),
    notes: notes.filter((n) => hit(n.title, plainNote(n.content), ...n.tags, ...fileRefs(n.content).map((f) => f.name))).slice(0, SEARCH_LIMIT),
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

/** 기기에 저장된 항목이 하나도 없는지 (삭제된 항목 포함) — 첫 실행 안내용 */
export async function isLocalEmpty(): Promise<boolean> {
  const counts = await Promise.all(KINDS.map((k) => getAll(k).then((xs) => xs.length)))
  return counts.every((n) => n === 0)
}

/**
 * 다른 서버로 바꿀 때: 받은 위치(since)를 지우고 모든 항목을 '보낼 것'으로 표시
 * → 다음 동기화 때 새 서버로 전부 올리고 새 서버 데이터를 전부 받아 합친다.
 */
export async function resetForNewServer() {
  await transaction([...KINDS, 'meta'], 'readwrite', async (tx) => {
    for (const kind of KINDS) {
      const store = tx.objectStore(kind)
      const all = await promisify(store.getAll() as IDBRequest<Local<{ id: string }>[]>)
      for (const item of all) await promisify(store.put({ ...item, dirty: 1 }))
    }
    const meta = tx.objectStore('meta')
    await promisify(meta.delete('since'))
    await promisify(meta.delete('lastSyncedAt'))
  })
  notify(false)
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
  /** 메모 첨부 파일의 원본 (base64). 자동 백업은 파일을 폴더에 따로 둔다 */
  photos?: { id: string; data: string }[]
}

/** 백업 파일 하나에 담을 첨부 파일 전체 크기 (더 크면 파일을 만들거나 다시 읽다가 메모리가 모자랄 수 있음) */
const EMBED_MAX = 100 * 1024 * 1024

/**
 * 삭제된 항목도 포함 (불러올 때 삭제 사실도 합쳐지도록).
 * embedFiles: 첨부 파일까지 담기. 너무 크면 글만 담고 photos 가 없다
 */
export async function exportAll(embedFiles = true): Promise<Backup> {
  const items = emptyItems()
  await Promise.all(KINDS.map(async (kind) => {
    const all = await getAll<Local<ItemOf<typeof kind>>>(kind)
    ;(items[kind] as ItemOf<typeof kind>[]) = all.map((x) => strip<ItemOf<typeof kind>>(x))
  }))
  const backup: Backup = { app: 'omnia', version: 2, exportedAt: now(), ...items }
  if (!embedFiles) return backup
  const used = new Set((await listFileRefs()).map((f) => f.id))
  const files = (await listFiles()).filter((f) => used.has(f.id))
  if (files.reduce((sum, f) => sum + f.blob.size, 0) > EMBED_MAX) return backup
  backup.photos = []
  for (const f of files) backup.photos.push({ id: f.id, data: await toBase64(f.blob) })
  return backup
}

export interface ImportResult {
  added: number
  updated: number
  skipped: number
  /** 백업에 없어 되살리지 못한 첨부 파일 수 */
  missingFiles?: number
}

const isStr = (v: unknown): v is string => typeof v === 'string'
type Rec = Record<string, unknown>
const hasMeta = (x: Rec) => isStr(x.id) && isStr(x.editedAt) && isStr(x.createdAt)

/** 종류별 최소 검증 + 정규화 (잘못된 항목은 null → 건너뜀) */
const NORMALIZE: Record<Kind, (x: Rec) => Rec | null> = {
  todos: (x) => (hasMeta(x) && isStr(x.title) ? { ...x, tags: Array.isArray(x.tags) ? x.tags.filter(isStr) : [] } : null),
  schedules: (x) => (hasMeta(x) && isStr(x.title) && isStr(x.startAt) && isStr(x.endAt) ? x : null),
  assignments: (x) => (hasMeta(x) && isStr(x.title) && isStr(x.requester) && isStr(x.assignedDate)
    ? {
        ...x,
        checklist: Array.isArray(x.checklist)
          ? x.checklist.filter((c: Rec) => c && isStr(c.text)).map((c: Rec) => ({ text: c.text, done: c.done === true }))
          : [],
        tags: Array.isArray(x.tags) ? x.tags.filter(isStr) : [],
      }
    : null),
  notes: (x) => (hasMeta(x)
    ? { ...x, tags: Array.isArray(x.tags) ? x.tags.filter(isStr) : [], links: Array.isArray(x.links) ? x.links.filter(isStr) : [] }
    : null),
}

/** 같은 항목은 더 나중에 수정된 쪽을 남긴다. 반영된 항목은 다음 동기화 때 서버로 올라간다. */
export async function importAll(data: unknown): Promise<ImportResult> {
  const b = (data ?? {}) as { app?: unknown; version?: unknown } & Partial<Record<Kind, unknown>>
  if (!b || b.app !== 'omnia' || (b.version !== 1 && b.version !== 2) || !Array.isArray(b.todos) || !Array.isArray(b.schedules)) {
    throw new Error('Omnia 백업 파일이 아닙니다.')
  }
  const result: ImportResult = { added: 0, updated: 0, skipped: 0 }
  const photos = (data as { photos?: unknown }).photos
  if (Array.isArray(photos)) {
    await saveFiles(photos.filter((p) => p && isFileId(p.id) && isStr(p.data)).map((p) => ({ id: p.id, blob: fromBase64(p.data) })))
  }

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
  forgetUndo() // 불러온 내용 위에 예전 값을 덮어쓰지 않게
  if (result.added + result.updated > 0) notify(true)
  return result
}
