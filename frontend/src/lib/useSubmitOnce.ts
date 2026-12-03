import { useRef } from 'react'

const COOL_MS = 300

/** Enter 나 버튼이 연달아 눌려도 한 번만 저장 */
export function useSubmitOnce() {
  const busy = useRef(false)
  return async (fn: () => Promise<void>) => {
    if (busy.current) return
    busy.current = true
    try {
      await fn()
    } finally {
      setTimeout(() => { busy.current = false }, COOL_MS)
    }
  }
}
