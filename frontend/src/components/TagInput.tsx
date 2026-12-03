import { useId, useState, type KeyboardEvent } from 'react'

const cleanTag = (s: string) => s.replace(/^#+/, '').trim()

interface Props {
  tags: string[]
  onChange: (tags: string[]) => void
  /** 자동완성용 기존 태그 */
  allTags: string[]
  placeholder?: string
}

/** 태그 입력 (Enter·쉼표로 추가, 빈 칸에서 Backspace 로 마지막 태그 빼기, 칸을 벗어나면 입력 중인 것도 추가) */
export default function TagInput({ tags, onChange, allTags, placeholder = '태그·프로젝트 (Enter 또는 쉼표로 추가)' }: Props) {
  const [draft, setDraft] = useState('')
  const listId = useId()

  const add = (raw: string) => {
    const next = raw.split(',').map(cleanTag).filter(Boolean)
    if (next.length) onChange([...new Set([...tags, ...next])])
    setDraft('')
  }

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return // 한글 조합 중
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      add(draft)
    } else if (e.key === 'Backspace' && !draft && tags.length) {
      onChange(tags.slice(0, -1))
    }
  }

  return (
    <div className="tag-input">
      {tags.map((t) => (
        <span key={t} className="tag">
          #{t}
          <button type="button" onClick={() => onChange(tags.filter((x) => x !== t))} aria-label={`${t} 태그 빼기`}>×</button>
        </span>
      ))}
      <input
        placeholder={tags.length ? '' : placeholder}
        list={listId}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={onKey}
        onBlur={() => draft && add(draft)}
        aria-label="태그"
      />
      <datalist id={listId}>
        {allTags.filter((t) => !tags.includes(t)).map((t) => <option key={t} value={t} />)}
      </datalist>
    </div>
  )
}

/** 목록 위 태그별 보기 칩 */
export function TagFilter({ counts, value, onChange }: {
  counts: [string, number][]
  value: string | null
  onChange: (tag: string | null) => void
}) {
  if (!counts.length) return null
  return (
    <div className="chips tag-filter">
      <button className={`chip ${value === null ? 'active' : ''}`} onClick={() => onChange(null)}>모든 태그</button>
      {counts.map(([t, n]) => (
        <button key={t} className={`chip ${value === t ? 'active' : ''}`} onClick={() => onChange(value === t ? null : t)}>
          #{t}<span className="chip-count">{n}</span>
        </button>
      ))}
    </div>
  )
}

/** 항목 안의 태그 표시 (누르면 그 태그로 걸러 보기) */
export function TagList({ tags, onTag }: { tags: string[] | undefined; onTag?: (tag: string) => void }) {
  if (!tags?.length) return null
  return (
    <span className="item-tags">
      {tags.map((t) => (
        <button key={t} type="button" className="tag" onClick={() => onTag?.(t)} title={`#${t} 만 보기`}>#{t}</button>
      ))}
    </span>
  )
}
