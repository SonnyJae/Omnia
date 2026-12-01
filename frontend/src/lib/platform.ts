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
