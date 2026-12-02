import { useEffect, useRef, type ReactNode } from 'react'

interface Props {
  /** 화면 읽기 프로그램용 제목 */
  label: string
  onClose: () => void
  children: ReactNode
}

/**
 * 가운데 창 (휴대폰은 전체 화면). 바깥을 누르거나 Esc 로 닫힌다.
 * 열리면 창 안으로 포커스를 옮기고, 닫히면 원래 있던 곳으로 돌려준다.
 */
export default function Modal({ label, onClose, children }: Props) {
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    box.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    // 뒤 화면이 같이 스크롤되지 않게
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      before?.focus?.()
    }
  }, [onClose])

  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={box} className="modal" role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}>
        {children}
      </div>
    </div>
  )
}
