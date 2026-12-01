import { isStandalone } from './platform'

/**
 * 동기화 서버 설정 (기기별, localStorage).
 * - 웹: 기본 켬, 서버 = 지금 연 주소(serverUrl '')
 * - 데스크톱 앱 · 모바일 앱 · 정적 호스팅 웹(isStandalone): 기본 끔(로컬 전용). 켜려면 서버 주소 필요
 */
export interface SyncConfig {
  enabled: boolean
  /** 'https://...' (끝 / 없음). 웹에서 '' 이면 같은 주소 */
  serverUrl: string
}

const KEY = 'omnia.sync'

const defaults = (): SyncConfig => ({ enabled: !isStandalone, serverUrl: '' })

export function loadSyncConfig(): SyncConfig {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const c = JSON.parse(raw) as Partial<SyncConfig>
      return { enabled: c.enabled === true, serverUrl: typeof c.serverUrl === 'string' ? c.serverUrl : '' }
    }
  } catch {
    // 저장소 접근 불가 → 기본값
  }
  return defaults()
}

export function saveSyncConfig(c: SyncConfig) {
  try {
    localStorage.setItem(KEY, JSON.stringify(c))
  } catch {
    // 무시 (사파리 사생활 보호 모드 등)
  }
}

/** 'example.com/' → 'https://example.com' (http 는 그대로 허용: 로컬 테스트용) */
export function normalizeServerUrl(input: string): string {
  const s = input.trim().replace(/\/+$/, '')
  if (!s) return ''
  return /^https?:\/\//i.test(s) ? s : `https://${s}`
}

/** 실제로 동기화를 시도할 수 있는 설정인지 (isStandalone 이면 주소가 있어야 함) */
export function canSync(c: SyncConfig): boolean {
  return c.enabled && (!isStandalone || c.serverUrl !== '')
}
