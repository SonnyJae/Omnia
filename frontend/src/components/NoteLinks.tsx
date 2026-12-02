import type { Note } from '../api/note'
import { createLinkedNote, linkKey, type LinkKind, type LinkTarget } from '../db/store'
import type { Go } from '../lib/nav'

const noteLabel = (n: Note) => n.title || (n.content ?? '').split('\n')[0].slice(0, 60) || '(빈 메모)'

/** 업무·일정 상세 안: 연결된 메모 목록 + 새 메모 쓰기 */
export function LinkedNotes({ kind, id, title, notes, go, run }: {
  kind: LinkKind
  id: string
  /** 새 메모 제목에 쓸 항목 이름 */
  title: string
  notes: Note[]
  go: Go
  run: (fn: () => Promise<void>) => Promise<void>
}) {
  const key = linkKey(kind, id)
  const linked = notes.filter((n) => n.links?.includes(key))
  return (
    <div className="linked-notes">
      {linked.length > 0 && <div className="memo-heading">📝 연결된 메모 ({linked.length})</div>}
      {linked.map((n) => (
        <button key={n.id} type="button" className="link-chip" onClick={() => go({ tab: 'note', id: n.id })}>
          {noteLabel(n)}
        </button>
      ))}
      <button
        type="button"
        className="ghost small"
        onClick={() => run(async () => {
          const noteId = await createLinkedNote(kind, id, `${title} 메모`)
          go({ tab: 'note', id: noteId, edit: true })
        })}
      >
        {linked.length ? '+ 메모 추가' : '📝 + 메모 쓰기'}
      </button>
    </div>
  )
}

const KIND_ICON: Record<LinkKind, string> = { assignments: '⏰', schedules: '📅' }

/** 메모 카드 안: 연결된 업무·일정 (누르면 이동) */
export function NoteLinkChips({ links, targets, go }: { links: string[] | undefined; targets: Map<string, LinkTarget>; go: Go }) {
  if (!links?.length) return null
  return (
    <div className="note-links">
      {links.map((key) => {
        const t = targets.get(key)
        if (!t) return <span key={key} className="link-chip missing" title="삭제됐거나 아직 동기화되지 않은 항목">연결된 항목 없음</span>
        return (
          <button
            key={key}
            type="button"
            className="link-chip"
            onClick={() => go(t.kind === 'assignments' ? { tab: 'assignment', id: t.id } : { tab: 'schedule', id: t.id, date: t.date })}
          >
            {KIND_ICON[t.kind]} {t.title} <span className="muted">{t.sub}</span>
          </button>
        )
      })}
    </div>
  )
}

/** 메모 입력 안: 업무·일정 연결 고르기 */
export function NoteLinkPicker({ links, targets, onChange }: {
  links: string[]
  targets: LinkTarget[]
  onChange: (links: string[]) => void
}) {
  const byKey = new Map(targets.map((t) => [t.key, t]))
  const available = targets.filter((t) => !links.includes(t.key))
  const assignments = available.filter((t) => t.kind === 'assignments').slice(0, 100)
  const schedules = available.filter((t) => t.kind === 'schedules').slice(0, 100)
  return (
    <div className="form-row link-picker">
      <span className="field-label wide">연결</span>
      {links.map((key) => (
        <span key={key} className="tag">
          {byKey.get(key) ? `${KIND_ICON[byKey.get(key)!.kind]} ${byKey.get(key)!.title}` : '(없는 항목)'}
          <button type="button" onClick={() => onChange(links.filter((k) => k !== key))} aria-label="연결 빼기">×</button>
        </span>
      ))}
      {(assignments.length > 0 || schedules.length > 0) && (
        <select value="" onChange={(e) => e.target.value && onChange([...links, e.target.value])} aria-label="업무·일정 연결">
          <option value="">+ 업무·일정 연결</option>
          {assignments.length > 0 && (
            <optgroup label="업무">
              {assignments.map((t) => <option key={t.key} value={t.key}>{t.title} · {t.sub}</option>)}
            </optgroup>
          )}
          {schedules.length > 0 && (
            <optgroup label="일정">
              {schedules.map((t) => <option key={t.key} value={t.key}>{t.title} · {t.sub}</option>)}
            </optgroup>
          )}
        </select>
      )}
    </div>
  )
}
