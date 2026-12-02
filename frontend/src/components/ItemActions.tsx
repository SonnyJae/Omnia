import { useState } from 'react'

/**
 * 항목의 [수정] [삭제].
 * - 마우스가 있는 화면: 그대로 보임
 * - 터치 화면(휴대폰): '⋯' 하나만 보이고 누르면 펼쳐짐 → 버튼 줄이 항목 높이를 두 배로 만들지 않게
 */
export default function ItemActions({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <div className={`actions item-actions ${open ? 'open' : ''}`}>
      <button className="ghost small act" onClick={() => { setOpen(false); onEdit() }}>수정</button>
      <button className="ghost small danger act" onClick={() => { setOpen(false); onDelete() }}>삭제</button>
      <button className="ghost small more" onClick={() => setOpen((v) => !v)} aria-label={open ? '메뉴 닫기' : '수정·삭제 메뉴'} aria-expanded={open}>
        {open ? '✕' : '⋯'}
      </button>
    </div>
  )
}
