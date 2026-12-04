/**
 * 화면 테마: 시스템 설정 따름 / 라이트 / 다크 (기기별, localStorage).
 * <html data-theme="light|dark"> 로 적용하고, 'system' 이면 속성을 지워 OS 설정(prefers-color-scheme)을 따른다.
 * 강조색은 <html data-accent="…"> 로 적용하고 실제 색은 index.css 에 있다 (기본 초록은 속성 없음).
 * index.html 의 인라인 스크립트가 첫 화면 전에 같은 값을 적용해 깜빡임을 막는다.
 */
export type ThemePref = 'system' | 'light' | 'dark'

/** 강조색. 색 값은 index.css 의 [data-accent] */
export const ACCENTS = [
  { value: 'green', label: '초록' },
  { value: 'teal', label: '청록' },
  { value: 'blue', label: '파랑' },
  { value: 'purple', label: '보라' },
  { value: 'pink', label: '분홍' },
  { value: 'brown', label: '갈색' },
  { value: 'gray', label: '회색' },
] as const
export type Accent = (typeof ACCENTS)[number]['value']

const KEY = 'omnia.theme'
const ACCENT_KEY = 'omnia.accent'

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

function loadAccent(): Accent {
  try {
    const v = localStorage.getItem(ACCENT_KEY)
    return ACCENTS.find((a) => a.value === v)?.value ?? 'green'
  } catch {
    return 'green'
  }
}

let pref: ThemePref = load()
let accent: Accent = loadAccent()
const listeners = new Set<() => void>()

/** 지금 실제로 다크로 보이는지 */
export function isDark(p: ThemePref = pref): boolean {
  return p === 'dark' || (p === 'system' && !!media?.matches)
}

function apply() {
  const root = document.documentElement
  if (pref === 'system') delete root.dataset.theme
  else root.dataset.theme = pref
  if (accent === 'green') delete root.dataset.accent
  else root.dataset.accent = accent
  // 모바일 주소창·상단 바 색 (라이트: 강조색, 다크: 배경색)
  const barColor = getComputedStyle(root).getPropertyValue(isDark() ? '--bg' : '--accent-light').trim()
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
    if (barColor) m.content = barColor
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

export function setAccent(next: Accent) {
  accent = next
  try {
    if (next === 'green') localStorage.removeItem(ACCENT_KEY)
    else localStorage.setItem(ACCENT_KEY, next)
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

/** useSyncExternalStore 용 (pref·OS 다크 여부·강조색이 바뀌면 다시 그림) */
export const themeStore = {
  subscribe: (fn: () => void) => {
    listeners.add(fn)
    return () => { listeners.delete(fn) }
  },
  get: () => `${pref}:${isDark() ? 'dark' : 'light'}:${accent}`,
}
