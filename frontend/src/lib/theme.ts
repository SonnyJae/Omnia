/**
 * 화면 테마: 시스템 설정 따름 / 라이트 / 다크 (기기별, localStorage).
 * <html data-theme="light|dark"> 로 적용하고, 'system' 이면 속성을 지워 OS 설정(prefers-color-scheme)을 따른다.
 * index.html 의 인라인 스크립트가 첫 화면 전에 같은 값을 적용해 깜빡임을 막는다.
 */
export type ThemePref = 'system' | 'light' | 'dark'

const KEY = 'omnia.theme'
const THEME_COLOR = { light: '#3b6e5a', dark: '#1a1a1a' } as const

const media = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null

function load(): ThemePref {
  try {
    const v = localStorage.getItem(KEY)
    if (v === 'light' || v === 'dark') return v
  } catch {
    // 저장소 접근 불가 → 시스템 설정
  }
  return 'system'
}

let pref: ThemePref = load()
const listeners = new Set<() => void>()

/** 지금 실제로 다크로 보이는지 */
export function isDark(p: ThemePref = pref): boolean {
  return p === 'dark' || (p === 'system' && !!media?.matches)
}

function apply() {
  const root = document.documentElement
  if (pref === 'system') delete root.dataset.theme
  else root.dataset.theme = pref
  // 모바일 주소창·상단 바 색
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
    m.content = THEME_COLOR[isDark() ? 'dark' : 'light']
  })
}

function emit() {
  listeners.forEach((fn) => fn())
}

export function setTheme(next: ThemePref) {
  pref = next
  try {
    if (next === 'system') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, next)
  } catch {
    // 무시
  }
  apply()
  emit()
}

/** 헤더 버튼: 지금 보이는 것의 반대로 */
export function toggleTheme() {
  setTheme(isDark() ? 'light' : 'dark')
}

/** 앱 시작 시 한 번: 적용 + OS 설정 변경 감지 */
export function initTheme() {
  apply()
  media?.addEventListener('change', () => {
    if (pref === 'system') apply()
    emit()
  })
}

/** useSyncExternalStore 용 (pref 와 OS 다크 여부가 바뀌면 다시 그림) */
export const themeStore = {
  subscribe: (fn: () => void) => {
    listeners.add(fn)
    return () => { listeners.delete(fn) }
  },
  get: () => `${pref}:${isDark() ? 'dark' : 'light'}`,
}
