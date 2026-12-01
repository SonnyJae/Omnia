/** 설치형 데스크톱 앱(Electron)의 preload 가 넣어 주는 기능 */
interface OmniaDesktop {
  isDesktop: true
  /** 저장 대화상자를 띄워 텍스트 파일 저장. 취소하면 null, 저장하면 경로 */
  saveFile(defaultName: string, content: string): Promise<string | null>
}

declare global {
  interface Window {
    omniaDesktop?: OmniaDesktop
  }
}

export const desktop: OmniaDesktop | undefined = typeof window !== 'undefined' ? window.omniaDesktop : undefined

/** 설치형 데스크톱 앱에서 실행 중인지 */
export const isDesktop = Boolean(desktop?.isDesktop)

/** 설치형 모바일 앱(Capacitor, 안드로이드)으로 빌드됐는지 (npm run build:mobile) */
export const isNative = import.meta.env.VITE_NATIVE === 'true'

/**
 * 같은 주소에 동기화 서버가 없는 실행 형태인지.
 * 데스크톱 앱 · 모바일 앱 · 정적 호스팅 웹(GitHub Pages, npm run build:static)이 해당.
 * → 기본은 로컬 전용, 동기화하려면 설정에서 서버 주소를 직접 입력
 */
export const isStandalone = isDesktop || isNative || import.meta.env.VITE_STANDALONE === 'true'
