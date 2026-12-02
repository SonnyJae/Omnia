// 할 일 · 업무 상세 창 (보기 ↔ 수정). 메모 상세와 같은 방식: 목록에서 누르면 보기, [수정] 으로 수정.
import type { ReactNode } from 'react'
import { STATUS_LABEL, type Assignment } from '../api/assignment'
import type { Todo } from '../api/todo'
import type { Note } from '../api/note'
import {
  deleteAssignment, deleteTodo, setAssignmentStatus, toggleChecklistItem, toggleMemoTask, toggleTodo,
  updateAssignment, updateTodo,
} from '../db/store'
import { dueLabel, isOverdue } from '../lib/due'
import type { Go } from '../lib/nav'
import { describeRule, normalizeRule } from '../lib/recurrence'
import AssignmentForm from './AssignmentForm'
import Markdown from './Markdown'
import Modal from './Modal'
import { LinkedNotes } from './NoteLinks'
import StatusSelect from './StatusSelect'
import TodoForm from './TodoForm'

type Run = (fn: () => Promise<void>) => Promise<void>
export type DetailMode = 'view' | 'edit'

const PRIORITY = { HIGH: '높음', MEDIUM: '보통', LOW: '낮음' } as const

function when(iso: string | null | undefined) {
  if (!iso) return null
  return new Date(iso).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

/** 보기/수정 공통 틀 */
function Shell({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="note-detail">
      <div className="note-detail-head">
        <h2 className="note-detail-title">{title}</h2>
        <button className="ghost small" onClick={onClose} aria-label="닫기">✕</button>
      </div>
      {children}
    </div>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="detail-row">
      <span className="detail-label">{label}</span>
      <span className="detail-value">{children}</span>
    </div>
  )
}

// ─── 할 일 ─────────────────────────────────────────────────

export function TodoDetail({ todo, mode, setMode, onClose, run, allTags, onTag }: {
  todo: Todo
  mode: DetailMode
  setMode: (m: DetailMode) => void
  onClose: () => void
  run: Run
  allTags: string[]
  onTag: (tag: string) => void
}) {
  const rule = normalizeRule(todo.recurrence)
  return (
    <Modal label={todo.title} onClose={mode === 'edit' ? () => setMode('view') : onClose}>
      {mode === 'edit' ? (
        <Shell title="할 일 수정" onClose={() => setMode('view')}>
          <TodoForm
            initial={{
              title: todo.title, dueDate: todo.dueDate, priority: todo.priority, memo: todo.memo,
              recurrence: rule, tags: todo.tags ?? [],
            }}
            allTags={allTags}
            submitLabel="저장"
            onSubmit={async (input) => {
              await run(() => updateTodo(todo.id, input))
              setMode('view')
            }}
            onCancel={() => setMode('view')}
          />
        </Shell>
      ) : (
        <Shell title={todo.title} onClose={onClose}>
          <label className="detail-done">
            <input type="checkbox" checked={todo.done} onChange={() => run(() => toggleTodo(todo.id))} />
            {todo.done ? `완료${todo.completedAt ? ` · ${when(todo.completedAt)}` : ''}` : '완료로 표시'}
          </label>
          <div className="detail-rows">
            <Row label="마감일">
              {todo.dueDate
                ? <span className={isOverdue(todo.dueDate, todo.done) ? 'overdue-text' : ''}>{todo.dueDate} ({dueLabel(todo.dueDate)})</span>
                : '없음'}
            </Row>
            <Row label="우선순위"><span className={`priority p-${todo.priority.toLowerCase()}`} /> {PRIORITY[todo.priority]}</Row>
            {rule && todo.dueDate && <Row label="반복">🔁 {describeRule(rule, todo.dueDate)}</Row>}
            {(todo.tags?.length ?? 0) > 0 && (
              <Row label="태그">
                <span className="item-tags">
                  {todo.tags!.map((t) => <button key={t} type="button" className="tag" onClick={() => { onTag(t); onClose() }}>#{t}</button>)}
                </span>
              </Row>
            )}
          </div>
          {todo.memo
            ? <Markdown text={todo.memo} className="note-detail-body detail-memo" onToggleTask={(i) => void toggleMemoTask('todos', todo.id, 'memo', i)} />
            : <p className="muted small-text">메모 없음</p>}
          <div className="muted small-text">만든 날 {when(todo.createdAt)} · 수정 {when(todo.editedAt)}</div>
          <div className="form-row note-detail-foot">
            <button className="ghost small danger" onClick={() => { onClose(); void run(() => deleteTodo(todo.id)) }}>삭제</button>
            <span className="spacer" />
            <button className="ghost" onClick={onClose}>닫기</button>
            <button className="primary" onClick={() => setMode('edit')}>수정</button>
          </div>
        </Shell>
      )}
    </Modal>
  )
}

// ─── 업무 ──────────────────────────────────────────────────

export function AssignmentDetail({ assignment: a, mode, setMode, onClose, run, go, notes, requesters, allTags, onTag }: {
  assignment: Assignment
  mode: DetailMode
  setMode: (m: DetailMode) => void
  onClose: () => void
  run: Run
  go: Go
  notes: Note[]
  requesters: string[]
  allTags: string[]
  onTag: (tag: string) => void
}) {
  const done = a.status === 'DONE'
  const checkDone = a.checklist.filter((c) => c.done).length
  return (
    <Modal label={a.title} onClose={mode === 'edit' ? () => setMode('view') : onClose}>
      {mode === 'edit' ? (
        <Shell title="업무 수정" onClose={() => setMode('view')}>
          <AssignmentForm
            initial={a}
            requesters={requesters}
            allTags={allTags}
            submitLabel="저장"
            onSubmit={async (input) => {
              await run(() => updateAssignment(a.id, input))
              setMode('view')
            }}
            onCancel={() => setMode('view')}
          />
        </Shell>
      ) : (
        <Shell title={a.title} onClose={onClose}>
          <div className="detail-rows">
            <Row label="상태">
              <StatusSelect status={a.status} onChange={(s) => run(() => setAssignmentStatus(a.id, s))} />
              {done && a.completedAt && <span className="muted small-text"> {STATUS_LABEL.DONE} · {when(a.completedAt)}</span>}
            </Row>
            <Row label="지시자">👤 {a.requester} · 지시 {a.assignedDate}</Row>
            <Row label="기한">
              {a.dueDate
                ? <span className={isOverdue(a.dueDate, done) ? 'overdue-text' : ''}>{a.dueDate}{a.dueTime ? ` ${a.dueTime.slice(0, 5)}` : ''} ({dueLabel(a.dueDate, a.dueTime)})</span>
                : '없음'}
            </Row>
            <Row label="우선순위"><span className={`priority p-${a.priority.toLowerCase()}`} /> {PRIORITY[a.priority]}</Row>
            {(a.tags?.length ?? 0) > 0 && (
              <Row label="태그">
                <span className="item-tags">
                  {a.tags!.map((t) => <button key={t} type="button" className="tag" onClick={() => { onTag(t); onClose() }}>#{t}</button>)}
                </span>
              </Row>
            )}
          </div>

          <div className="memo-heading">지시 내용</div>
          {a.instructions
            ? <Markdown text={a.instructions} className="note-detail-body" onToggleTask={(i) => void toggleMemoTask('assignments', a.id, 'instructions', i)} />
            : <p className="muted small-text">없음</p>}

          {a.checklist.length > 0 && (
            <>
              <div className="memo-heading">체크리스트 ({checkDone}/{a.checklist.length})</div>
              <ul className="checklist detail-checklist">
                {a.checklist.map((c, i) => (
                  <li key={i} className={c.done ? 'done' : ''}>
                    <label>
                      <input type="checkbox" checked={c.done} onChange={() => run(() => toggleChecklistItem(a.id, i))} />
                      {c.text}
                    </label>
                  </li>
                ))}
              </ul>
            </>
          )}

          <div className="memo-heading">처리 결과</div>
          {a.result
            ? <Markdown text={a.result} className="note-detail-body" onToggleTask={(i) => void toggleMemoTask('assignments', a.id, 'result', i)} />
            : <p className="muted small-text">{done ? '없음' : '완료하면 [수정]에서 처리 결과를 적어 두세요.'}</p>}

          <LinkedNotes kind="assignments" id={a.id} title={a.title} notes={notes} go={go} run={run} />

          <div className="form-row note-detail-foot">
            <button className="ghost small danger" onClick={() => { onClose(); void run(() => deleteAssignment(a.id)) }}>삭제</button>
            <span className="spacer" />
            <button className="ghost" onClick={onClose}>닫기</button>
            <button className="primary" onClick={() => setMode('edit')}>수정</button>
          </div>
        </Shell>
      )}
    </Modal>
  )
}
