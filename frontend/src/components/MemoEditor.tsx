import { useRef } from 'react'
import { toggleTask } from '../lib/markdownTasks'
import Markdown from './Markdown'

interface Props {
  value: string
  onChange: (value: string) => void
  placeholder: string
  rows?: number
  autoFocus?: boolean
}

/** 서식 기호가 들어 있는지 (있을 때만 미리보기를 보여 준다) */
const FORMATTED = /\*\*|~~|`|^\s*[-*+] |^\s*\d+\. |^#{1,6} |\[[ xX]\]|\]\(|https?:\/\//m

/**
 * 메모 입력: 기호를 외우지 않아도 되게 서식 버튼 + 실제 보이는 모양 미리보기.
 * 저장 형식은 그대로 마크다운 (다른 기기·내보내기와 호환).
 */
export default function MemoEditor({ value, onChange, placeholder, rows = 4, autoFocus }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null)

  /** 바꾼 뒤 커서·선택 위치를 되돌려 놓는다 */
  const apply = (next: string, selStart: number, selEnd: number) => {
    onChange(next)
    requestAnimationFrame(() => {
      const el = ref.current
      if (!el) return
      el.focus()
      el.setSelectionRange(selStart, selEnd)
    })
  }

  /** 선택한 글자를 앞뒤 기호로 감싸기 (선택이 없으면 예시 글자를 넣고 선택) */
  const wrap = (before: string, after: string, sample: string) => {
    const el = ref.current
    if (!el) return
    const { selectionStart: s, selectionEnd: e } = el
    const picked = value.slice(s, e) || sample
    const next = value.slice(0, s) + before + picked + after + value.slice(e)
    apply(next, s + before.length, s + before.length + picked.length)
  }

  /** 선택한 줄들(없으면 지금 줄) 앞에 기호 붙이기 — 이미 붙어 있으면 떼기 */
  const prefixLines = (prefix: string) => {
    const el = ref.current
    if (!el) return
    const { selectionStart: s, selectionEnd: e } = el
    const lineStart = value.lastIndexOf('\n', s - 1) + 1
    const lineEndIdx = value.indexOf('\n', e)
    const lineEnd = lineEndIdx === -1 ? value.length : lineEndIdx
    const lines = value.slice(lineStart, lineEnd).split('\n')
    const allHave = lines.every((l) => l.startsWith(prefix))
    const changed = lines.map((l) => (allHave ? l.slice(prefix.length) : prefix + l)).join('\n')
    const next = value.slice(0, lineStart) + changed + value.slice(lineEnd)
    apply(next, lineStart, lineStart + changed.length)
  }

  const showPreview = value.trim() !== '' && FORMATTED.test(value)

  return (
    <div className="memo-editor">
      <div className="memo-toolbar" role="toolbar" aria-label="서식">
        <button type="button" onClick={() => wrap('**', '**', '굵은 글씨')} title="굵게"><b>B</b> 굵게</button>
        <button type="button" onClick={() => prefixLines('- ')} title="목록">• 목록</button>
        <button type="button" onClick={() => prefixLines('- [ ] ')} title="체크 목록">☐ 체크</button>
        <button type="button" onClick={() => wrap('[', '](https://)', '링크 이름')} title="링크 (괄호 안에 주소를 넣으세요)">🔗 링크</button>
      </div>
      <textarea
        ref={ref}
        placeholder={placeholder}
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoFocus={autoFocus}
      />
      {showPreview && (
        <div className="memo-preview">
          <span className="memo-preview-label">미리보기</span>
          {/* 미리보기의 체크박스를 눌러도 체크됨 (입력 중인 글에 바로 반영) */}
          <Markdown text={value} onToggleTask={(i) => onChange(toggleTask(value, i))} />
        </div>
      )}
    </div>
  )
}
