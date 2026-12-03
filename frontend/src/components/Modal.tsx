import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { onBack } from '../lib/backButton'
import { ModalContext, useModalClose } from '../lib/modalGuard'

interface Props {
  /** 화면 읽기 프로그램용 제목 */
  label: string
  onClose: () => void
  children: ReactNode
}

/** 창 오른쪽 위 ✕ (저장 안 된 내용이 있으면 먼저 묻는다) */
export function ModalCloseButton({ label = '닫기' }: { label?: string }) {
  const close = useModalClose()
  return <button type="button" className="ghost small" onClick={close} aria-label={label}>✕</button>
}

/**
 * 가운데 창 (휴대폰은 전체 화면). 바깥을 누르거나 Esc 로 닫힌다.
 * 고치던 내용이 있으면 바로 닫지 않고 버릴지 묻는다 (useUnsaved).
 * 열리면 창 안으로 포커스를 옮기고, 닫히면 원래 있던 곳으로 돌려준다.
 */
export default function Modal({ label, onClose, children }: Props) {
  const box = useRef<HTMLDivElement>(null)
  // 닫기 함수는 렌더마다 새로 만들어질 수 있으니 최신 것만 기억 (설정은 열릴 때 한 번)
  const close = useRef(onClose)
  useEffect(() => { close.current = onClose })

  const dirty = useRef(false)
  const [asking, setAsking] = useState(false)
  const guard = useMemo(() => ({
    setDirty: (v: boolean) => {
      dirty.current = v
      if (!v) setAsking(false)
    },
    requestClose: () => {
      if (dirty.current) setAsking(true)
      else close.current()
    },
  }), [])

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    box.current?.focus()
    // 뒤 화면이 같이 스크롤되지 않게
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = overflow
      before?.focus?.()
    }
  }, [])

  useEffect(() => {
    const back = () => {
      if (asking) setAsking(false)
      else guard.requestClose()
      return true
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.isComposing) back() // 한글 조합 취소는 창 닫기가 아님
    }
    document.addEventListener('keydown', onKey)
    const offBack = onBack(back) // 안드로이드 뒤로가기
    return () => {
      document.removeEventListener('keydown', onKey)
      offBack()
    }
  }, [asking, guard])

  const discard = () => {
    dirty.current = false
    setAsking(false)
    close.current()
  }

  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) guard.requestClose() }}>
      <div ref={box} className="modal" role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}>
        <ModalContext value={guard}>{children}</ModalContext>
        {asking && (
          <div className="modal-ask" role="alert">
            <span>저장하지 않은 내용이 있어요.</span>
            <span className="spacer" />
            <button type="button" className="ghost danger" onClick={discard}>저장 안 하고 닫기</button>
            <button type="button" className="primary" onClick={() => setAsking(false)} autoFocus>계속 쓰기</button>
          </div>
        )}
      </div>
    </div>
  )
}
