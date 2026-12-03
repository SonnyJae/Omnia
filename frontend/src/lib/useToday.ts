import { useSyncExternalStore } from 'react'
import { today } from './date'

/** 오늘 날짜. 앱을 켜 둔 채 자정이 지나면(트레이·절전 포함) 화면을 다시 그린다 */
let current = today()
const listeners = new Set<() => void>()
const CHECK_MS = 30_000
let timer: ReturnType<typeof setInterval> | undefined

function check() {
  const d = today()
  if (d === current) return
  current = d
  listeners.forEach((fn) => fn())
}

function subscribe(fn: () => void) {
  if (listeners.size === 0) {
    timer = setInterval(check, CHECK_MS)
    window.addEventListener('focus', check)
    document.addEventListener('visibilitychange', check)
  }
  listeners.add(fn)
  check()
  return () => {
    listeners.delete(fn)
    if (listeners.size > 0) return
    clearInterval(timer)
    window.removeEventListener('focus', check)
    document.removeEventListener('visibilitychange', check)
  }
}

export const useToday = () => useSyncExternalStore(subscribe, () => current)
