import DOMPurify from 'dompurify'
import { marked } from 'marked'
import { useMemo } from 'react'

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
}

/** 마크다운 → 안전한 HTML (DOMPurify 로 스크립트 등 제거) */
export default function Markdown({ text, className = '' }: Props) {
  const html = useMemo(
    () => (text ? DOMPurify.sanitize(marked.parse(text, { async: false })) : ''),
    [text],
  )
  if (!html) return null
  return <div className={`md ${className}`} dangerouslySetInnerHTML={{ __html: html }} />
}
