import DOMPurify from 'dompurify'
import { marked } from 'marked'
import { useMemo, type MouseEvent } from 'react'

marked.setOptions({ gfm: true, breaks: true })

// 링크는 새 탭으로, 원래 페이지에 접근하지 못하게
DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A') {
    node.setAttribute('target', '_blank')
    node.setAttribute('rel', 'noopener noreferrer')
  }
})

interface Props {
  text: string | null | undefined
  className?: string
  /**
   * 주면 체크 목록('- [ ] …')의 체크박스를 눌러 체크할 수 있다 (index = 몇 번째 체크박스).
   * 없으면 체크박스는 보기만.
   */
  onToggleTask?: (index: number) => void
}

/** 마크다운 → 안전한 HTML (DOMPurify 로 스크립트 등 제거) */
export default function Markdown({ text, className = '', onToggleTask }: Props) {
  const interactive = Boolean(onToggleTask)
  const html = useMemo(() => {
    if (!text) return ''
    const clean = DOMPurify.sanitize(marked.parse(text, { async: false }))
    // 누를 수 있게: marked 가 붙이는 disabled 를 뗀다
    return interactive ? clean.replace(/<input([^>]*?)\sdisabled(="")?/g, '<input$1') : clean
  }, [text, interactive])

  if (!html) return null

  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement
    if (!onToggleTask || target.closest('a')) return // 링크는 그대로 열기
    // 체크박스 자체 또는 체크 항목 줄(li) 안의 글자를 눌렀을 때
    const li = target.closest('li')
    const box = target instanceof HTMLInputElement && target.type === 'checkbox'
      ? target
      : li && e.currentTarget.contains(li) ? li.querySelector<HTMLInputElement>(':scope > input[type="checkbox"]') : null
    if (!box) return
    // 목록 펼치기·수정 열기 같은 바깥 동작은 막고, 원문을 고쳐 저장 → 다시 그려짐
    e.stopPropagation()
    e.preventDefault()
    const boxes = [...e.currentTarget.querySelectorAll('input[type="checkbox"]')]
    const index = boxes.indexOf(box)
    if (index >= 0) onToggleTask(index)
  }

  return (
    <div
      className={`md ${interactive ? 'md-interactive' : ''} ${className}`}
      onClick={interactive ? onClick : undefined}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}
