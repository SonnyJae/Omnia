import { useState, type FormEvent } from 'react'
import type { NoteInput } from '../api/note'
import type { LinkTarget } from '../db/store'
import MemoEditor from './MemoEditor'
import { NoteLinkPicker } from './NoteLinks'
import TagInput from './TagInput'

interface Props {
  initial?: NoteInput
  /** 자동완성용 기존 태그 */
  allTags: string[]
  /** 새 메모의 기본 태그 (태그로 걸러 보는 중이면 그 태그) */
  defaultTags?: string[]
  submitLabel?: string
  onSubmit: (input: NoteInput) => Promise<void> | void
  onCancel?: () => void
  /** 연결할 수 있는 업무·일정 */
  targets?: LinkTarget[]
}

/**
 * 메모 입력: 기본은 내용 칸만. 제목·태그·연결·고정은 버튼을 눌렀을 때만 펼친다
 * (이미 값이 있으면 처음부터 펼쳐 둠).
 */
export default function NoteForm({ initial, allTags, defaultTags = [], submitLabel = '저장', onSubmit, onCancel, targets = [] }: Props) {
  const fresh = (): NoteInput => ({ title: '', content: '', pinned: false, tags: defaultTags, links: [] })
  const [form, setForm] = useState<NoteInput>(() => (initial ? { ...initial, links: initial.links ?? [] } : fresh()))
  const [showTitle, setShowTitle] = useState(Boolean(initial?.title))
  const [showTags, setShowTags] = useState(Boolean(initial?.tags?.length || defaultTags.length))
  const [showLinks, setShowLinks] = useState(Boolean(initial?.links?.length))

  const set = (patch: Partial<NoteInput>) => setForm((f) => ({ ...f, ...patch }))

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const title = form.title?.trim() || null
    const content = form.content?.trim() || null
    if (!title && !content) return
    await onSubmit({ ...form, title, content })
    if (!onCancel) {
      setForm(fresh())
      setShowTitle(false)
      setShowTags(defaultTags.length > 0)
      setShowLinks(false)
    }
  }

  const linkCount = form.links?.length ?? 0

  return (
    <form className="todo-form note-form" onSubmit={handleSubmit}>
      {showTitle && (
        <input
          className="title-input"
          placeholder="제목 (없으면 첫 줄이 제목처럼 보여요)"
          value={form.title ?? ''}
          onChange={(e) => set({ title: e.target.value })}
        />
      )}
      <MemoEditor
        value={form.content ?? ''}
        onChange={(content) => set({ content })}
        placeholder="메모를 적어 보세요"
        rows={onCancel ? 8 : 3}
        autoFocus={Boolean(onCancel)}
      />
      {showTags && <TagInput tags={form.tags} allTags={allTags} onChange={(tags) => set({ tags })} placeholder="태그 (Enter 또는 쉼표로 추가)" />}
      {showLinks && targets.length > 0 && (
        <NoteLinkPicker links={form.links ?? []} targets={targets} onChange={(links) => set({ links })} />
      )}
      <div className="form-row">
        <button type="button" className={`ghost small ${form.title ? 'on' : ''}`} onClick={() => setShowTitle((v) => !v)}>제목</button>
        <button type="button" className={`ghost small ${form.tags.length ? 'on' : ''}`} onClick={() => setShowTags((v) => !v)}>
          #태그{form.tags.length ? ` ${form.tags.length}` : ''}
        </button>
        {targets.length > 0 && (
          <button
            type="button"
            className={`ghost small ${linkCount ? 'on' : ''}`}
            onClick={() => setShowLinks((v) => !v)}
            title="이 메모를 업무·일정에 연결"
          >
            🔗 연결{linkCount ? ` ${linkCount}` : ''}
          </button>
        )}
        <button
          type="button"
          className={`ghost small ${form.pinned ? 'on' : ''}`}
          onClick={() => set({ pinned: !form.pinned })}
          aria-pressed={form.pinned}
          title="메모 목록 맨 위에 고정"
        >
          📌 {form.pinned ? '고정됨' : '고정'}
        </button>
        <span className="spacer" />
        {onCancel && <button type="button" className="ghost" onClick={onCancel}>취소</button>}
        <button type="submit" className="primary">{submitLabel}</button>
      </div>
    </form>
  )
}
