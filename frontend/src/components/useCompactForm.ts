import { useState, type FocusEvent } from 'react'
import { afterPointer } from '../lib/pointer'

/**
 * 입력칸 접기: 평소엔 제목 칸만 보이고(form.compact), 입력칸 안을 누르면 나머지가 펼쳐진다.
 * 비어 있는 채로 입력칸 밖으로 나가면 다시 접힌다. 수정 중(enabled=false)에는 항상 펼침.
 */
export function useCompactForm(enabled: boolean, isEmpty: () => boolean) {
  const [expanded, setExpanded] = useState(() => !isEmpty()) // 쓰다 만 내용이 있으면 펼친 채로
  const formProps = enabled
    ? {
        onFocus: () => setExpanded(true),
        onBlur: (e: FocusEvent<HTMLFormElement>) => {
          const form = e.currentTarget
          if (form.contains(e.relatedTarget as Node | null) || !isEmpty()) return
          // 바로 접으면 아래 목록이 밀려 올라와 누르던 항목이 안 눌린다
          afterPointer(() => { if (!form.contains(document.activeElement)) setExpanded(false) })
        },
      }
    : {}
  return { compact: enabled && !expanded, formProps }
}
