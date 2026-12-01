import { useId, useState, type FormEvent, type KeyboardEvent } from 'react'
import type { NoteInput } from '../api/note'

interface Props {
  initial?: NoteInput
  /** 자동완성용 기존 태그 */
  allTags: string[]
  /** 새 메모의 기본 태그 (태그로 걸러 보는 중이면 그 태그) */
  defaultTags?: string[]
  submitLabel?: string
  onSubmit: (input: NoteInput) => Promise<void> | void
  onCancel?: () => void
}

const cleanTag = (s: string) => s.replace(/^#+/, '').trim()

export default function NoteForm({ initial, allTags, defaultTags = [], submitLabel = '저장', onSubmit, onCancel }: Props) {
  const fresh = (): NoteInput => ({ title: '', content: '', pinned: false, tags: defaultTags })
  const [form, setForm] = useState<NoteInput>(() => initial ?? fresh())
  const [tagDraft, setTagDraft] = useState('')
  const listId = useId()

  const set = (patch: Partial<NoteInput>) => setForm((f) => ({ ...f, ...patch }))

  const addTags = (raw: string) => {
    const next = raw.split(',').map(cleanTag).filter(Boolean)
    if (next.length) set({ tags: [...new Set([...form.tags, ...next])] })
    setTagDraft('')
  }

  const onTagKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      addTags(tagDraft)
    } else if (e.key === 'Backspace' && !tagDraft && form.tags.length) {
      set({ tags: form.tags.slice(0, -1) })
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const tags = [...new Set([...form.tags, ...tagDraft.split(',').map(cleanTag).filter(Boolean)])]
    const title = form.title?.trim() || null
    const content = form.content?.trim() || null
    if (!title && !content) return
    await onSubmit({ ...form, title, content, tags })
    if (!onCancel) {
      setForm(fresh())
      setTagDraft('')
    }
  }

  return (
    <form className="todo-form note-form" onSubmit={handleSubmit}>
      <input
        className="title-input"
        placeholder="제목 (선택)"
        value={form.title ?? ''}
        onChange={(e) => set({ title: e.target.value })}
        autoFocus={Boolean(onCancel)}
      />
      <textarea
        placeholder="메모 내용 — 마크다운 가능 (# 제목, - 목록, - [ ] 체크리스트, **굵게**)"
        rows={onCancel ? 8 : 4}
        value={form.content ?? ''}
        onChange={(e) => set({ content: e.target.value })}
      />
      <div className="tag-input">
        {form.tags.map((t) => (
          <span key={t} className="tag">
            #{t}
            <button type="button" onClick={() => set({ tags: form.tags.filter((x) => x !== t) })} aria-label={`${t} 태그 빼기`}>×</button>
          </span>
        ))}
        <input
          placeholder={form.tags.length ? '' : '태그 (Enter 또는 쉼표로 추가)'}
          list={listId}
          value={tagDraft}
          onChange={(e) => setTagDraft(e.target.value)}
          onKeyDown={onTagKey}
          onBlur={() => tagDraft && addTags(tagDraft)}
        />
        <datalist id={listId}>
          {allTags.filter((t) => !form.tags.includes(t)).map((t) => <option key={t} value={t} />)}
        </datalist>
      </div>
      <div className="form-row">
        <label className="check">
          <input type="checkbox" checked={form.pinned} onChange={(e) => set({ pinned: e.target.checked })} />
          📌 고정
        </label>
        <span className="spacer" />
        {onCancel && <button type="button" className="ghost" onClick={onCancel}>취소</button>}
        <button type="submit" className="primary">{submitLabel}</button>
      </div>
    </form>
  )
}
