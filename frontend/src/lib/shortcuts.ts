// 데스크톱 앱 키보드 단축키: Ctrl+1~5 화면 이동, Ctrl+F 검색, Ctrl+N 새 항목.
// 브라우저에서는 같은 키를 브라우저가 쓰므로(탭 이동·새 창) 앱에서만 켠다.
import type { Go, Tab } from './nav'
import { isDesktop } from './platform'

/** Ctrl+1~5 순서 (메뉴 순서와 같다) */
export const TAB_KEYS: Tab[] = ['today', 'todo', 'assignment', 'schedule', 'note']

/** 버튼에 올려 두면 보이는 단축키 안내 (데스크톱 앱에서만) */
export const keyHint = (key: string) => (isDesktop ? `Ctrl+${key}` : undefined)

/** 새 항목 칸이 있는 폼·입력칸에 붙이는 표시 */
const NEW_ITEM = '[data-new-item]'
const FIND_RETRY_FRAMES = 30

/** 바로 포커스. 화면을 옮긴 직후라 아직 안 그려졌으면 몇 프레임 기다린다 */
function focusSoon(find: () => HTMLInputElement | HTMLTextAreaElement | null | undefined, select = false) {
  let frame = 0
  const attempt = () => {
    const el = find()
    if (el) {
      el.focus()
      if (select) el.select()
    } else if (frame++ < FIND_RETRY_FRAMES) {
      requestAnimationFrame(attempt)
    }
  }
  attempt()
}

const findNewItem = () => {
  const box = document.querySelector<HTMLElement>(NEW_ITEM)
  return box instanceof HTMLInputElement ? box : box?.querySelector<HTMLInputElement | HTMLTextAreaElement>('.title-input, textarea')
}

/** @returns 해제 함수 */
export function startShortcuts(go: Go): () => void {
  if (!isDesktop) return () => {}
  const onKey = (e: KeyboardEvent) => {
    if (!e.ctrlKey || e.shiftKey || e.altKey || e.metaKey || e.repeat) return
    // 상세·수정 창이 열려 있으면 쓰던 내용이 사라지지 않게 그대로 둔다
    if (document.querySelector('.modal')) return
    // 한글 자판에서도 되도록 글자가 아니라 키 위치로 판단
    const tab = TAB_KEYS[Number(/^(?:Digit|Numpad)([1-5])$/.exec(e.code)?.[1]) - 1]
    if (tab) {
      go({ tab })
    } else if (e.code === 'KeyF') {
      if (!document.querySelector('.search-input')) go({ tab: 'search' })
      focusSoon(() => document.querySelector<HTMLInputElement>('.search-input'), true)
    } else if (e.code === 'KeyN') {
      // 새 항목 칸이 없는 화면(검색·설정 등)에서는 할 일로
      if (!document.querySelector(NEW_ITEM)) go({ tab: 'todo' })
      focusSoon(findNewItem)
    } else {
      return
    }
    e.preventDefault()
  }
  document.addEventListener('keydown', onKey)
  return () => document.removeEventListener('keydown', onKey)
}
