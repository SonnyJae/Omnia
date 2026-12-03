import { isNative } from './platform'

/** 안드로이드 뒤로가기: 나중에 열린 것부터 처리하고, 처리했으면 true */
type BackHandler = () => boolean
const handlers: BackHandler[] = []

export function onBack(fn: BackHandler) {
  handlers.push(fn)
  return () => { handlers.splice(handlers.indexOf(fn), 1) }
}

export const handleBack = () => [...handlers].reverse().some((fn) => fn())

/** 열린 창 닫기 → 이전 화면 → 더 돌아갈 곳이 없으면 앱을 끄지 않고 홈으로 (안드로이드 앱만) */
export function startBackButton() {
  if (!isNative) return
  let stop = () => {}
  let stopped = false
  void import('@capacitor/app').then(async ({ App }) => {
    const listener = await App.addListener('backButton', () => { if (!handleBack()) void App.minimizeApp() })
    stop = () => void listener.remove()
    if (stopped) stop()
  })
  return () => {
    stopped = true
    stop()
  }
}
