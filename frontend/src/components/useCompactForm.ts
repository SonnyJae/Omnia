import { useState, type FocusEvent } from 'react'

/**
 * 입력칸 접기: 평소엔 제목 칸만 보이고(form.compact), 입력칸 안을 누르면 나머지가 펼쳐진다.
 * 비어 있는 채로 입력칸 밖으로 나가면 다시 접힌다. 수정 중(enabled=false)에는 항상 펼침.
 */
export function useCompactForm(enabled: boolean, isEmpty: () => boolean) {
  const [expanded, setExpanded] = useState(false)
  const formProps = enabled
    ? {
        onFocus: () => setExpanded(true),
        onBlur: (e: FocusEvent<HTMLFormElement>) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null) && isEmpty()) setExpanded(false)
        },
      }
    : {}
  return { compact: enabled && !expanded, formProps }
}
