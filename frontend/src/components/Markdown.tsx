import DOMPurify from 'dompurify'
import { marked } from 'marked'
import { useEffect, useMemo, useRef, type MouseEvent } from 'react'
import { previewUrl } from '../db/files'
import { subscribe } from '../db/store'
import { fileRefs } from '../lib/fileText'
import { saveAttachment } from '../lib/saveFile'

marked.setOptions({ gfm: true, breaks: true })

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)

/** 첨부 파일: 저장 버튼 + 사진이면 그림 (그림은 아래 useEffect 가 채운다). 첨부가 아니면 false → 보통 링크·그림 */
function attachment({ raw }: { raw: string }): string | false {
  const [f] = fileRefs(raw)
  if (!f) return false
  const name = escapeHtml(f.name)
  const img = f.image ? `<img data-file="${f.id}" alt="${name}">` : ''
  return `${img}<button type="button" class="file-save" data-save="${f.id}" data-name="${name}" title="원본 파일 저장">${f.image ? '' : '📎 '}<span>${name}</span> ⬇</button>`
}
marked.use({ renderer: { image: attachment, link: attachment } })

// 링크는 새 탭으로, 원래 페이지에 접근하지 못하게
DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A') {
    node.setAttribute('target', '_blank')
    node.setAttribute('rel', 'noopener noreferrer')
  }
})

async function saveFile(button: HTMLElement) {
  const label = button.innerHTML
  const say = (text: string) => {
    button.textContent = text
    setTimeout(() => { button.innerHTML = label }, 3000)
  }
  try {
    if (!await saveAttachment(button.dataset.save!, button.dataset.name!)) say('아직 이 기기에 없는 파일이에요')
  } catch (e) {
    console.warn('파일 저장 실패', e)
    say('저장하지 못했어요')
  }
}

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

  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const imgs = [...(box.current?.querySelectorAll<HTMLImageElement>('img[data-file]') ?? [])]
    if (!imgs.length) return
    const load = () => imgs.filter((img) => !img.src).forEach(async (img) => {
      const url = await previewUrl(img.dataset.file!)
      if (url) img.src = url
      else img.alt = '📷 아직 받지 못한 사진'
    })
    load()
    return subscribe(load) // 동기화로 나중에 도착하면 채운다
  }, [html])

  if (!html) return null

  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement
    const save = target.closest<HTMLElement>('[data-save]')
    if (save) {
      e.stopPropagation()
      void saveFile(save)
      return
    }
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
      ref={box}
      className={`md ${interactive ? 'md-interactive' : ''} ${className}`}
      onClick={onClick}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}
