/** 빠른 메모 단축키 ('' = 사용 안 함). ok=false: 다른 프로그램이 이미 쓰는 키 */
export interface QuickShortcut {
  shortcut: string
  ok: boolean
  options: string[]
}

/** 설치형 데스크톱 앱(Electron)의 preload 가 넣어 주는 기능 */
interface OmniaDesktop {
  isDesktop: true
  /** 저장 대화상자를 띄워 텍스트 파일 저장. 취소하면 null, 저장하면 경로 */
  saveFile(defaultName: string, content: string): Promise<string | null>
  /** Windows 토스트 알림 (누르면 창을 띄우고 target 화면으로) */
  notify?(payload: { title: string; body: string; target: unknown; snooze?: unknown }): void
  /** 토스트의 '다시 알림' 버튼을 눌렀을 때 (몇 번째 버튼인지) → 해제 함수 */
  onSnooze?(fn: (snooze: unknown, index: number) => void): () => void
  /** 토스트를 눌렀을 때 이동 요청 받기 → 해제 함수 */
  onNavigate?(fn: (target: unknown) => void): () => void
  /** 로그인할 때 자동 실행 (트레이로 숨긴 채 시작) */
  getAutoLaunch?(): Promise<boolean>
  setAutoLaunch?(on: boolean): Promise<boolean>
  /** 빠른 메모 단축키 */
  getQuickShortcut?(): Promise<QuickShortcut>
  setQuickShortcut?(shortcut: string): Promise<QuickShortcut>
  /** 자동 백업: 폴더(빈 값 = 기본 폴더)에 백업 파일을 쓰고 최근 keep 개만 남김 → 저장 경로 */
  writeBackup?(p: { content: string; folder: string; keep: number }): Promise<string>
  /** 백업 폴더에 아직 없는 첨부 파일 id */
  missingBackupFiles?(folder: string, ids: string[]): Promise<string[]>
  writeBackupFile?(p: { folder: string; id: string; name: string; data: ArrayBuffer }): Promise<void>
  /** 고른 백업 JSON 옆 폴더에서 첨부 파일 읽기 (없으면 null) */
  readBackupFile?(json: File, id: string): Promise<Uint8Array<ArrayBuffer> | null>
  /** 기본 백업 폴더 경로 (문서\Omnia 백업) */
  defaultBackupFolder?(): Promise<string>
  /** 폴더 선택 대화상자 → 경로, 취소하면 null */
  chooseFolder?(current: string): Promise<string | null>
  /** 탐색기로 폴더 열기 */
  openFolder?(folder: string): Promise<void>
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
