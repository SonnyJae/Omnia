// 동기화 엔진: 기기 변경분을 서버로 올리고 서버 변경분을 받아온다.
// 실행 시점: 앱 시작, 기기에서 변경 직후(디바운스), 온라인 복귀, 앱으로 돌아왔을 때, 1분마다.
import { ApiError } from '../api/client'
import { syncApi } from '../api/sync'
import { applySyncResult, countPending, getMeta, getPending, subscribe } from './store'

export type SyncStatus = 'idle' | 'syncing' | 'offline' | 'error'

export interface SyncState {
  status: SyncStatus
  /** 서버에 아직 반영되지 않은 항목 수 */
  pending: number
  lastSyncedAt: string | null
  error: string | null
}

export function syncLabel(s: SyncState): string {
  switch (s.status) {
    case 'syncing':
      return '동기화 중…'
    case 'offline':
      return s.pending ? `오프라인 · 대기 ${s.pending}` : '오프라인'
    case 'error':
      return '동기화 오류'
    default:
      return s.pending ? `대기 ${s.pending}` : '동기화됨'
  }
}

const DEBOUNCE_MS = 800
const INTERVAL_MS = 60_000

let state: SyncState = { status: 'idle', pending: 0, lastSyncedAt: null, error: null }
const listeners = new Set<() => void>()

function setState(patch: Partial<SyncState>) {
  state = { ...state, ...patch }
  listeners.forEach((fn) => fn())
}

/** useSyncExternalStore 용 */
export const syncStore = {
  get: () => state,
  subscribe: (fn: () => void) => {
    listeners.add(fn)
    return () => { listeners.delete(fn) }
  },
}

let running = false
let again = false

export async function syncNow(): Promise<void> {
  if (running) {
    again = true // 진행 중 들어온 변경은 끝난 뒤 한 번 더
    return
  }
  running = true
  setState({ status: 'syncing' })
  try {
    const pending = await getPending()
    const since = await getMeta<string>('since')
    const res = await syncApi.sync({ ...pending, since })
    await applySyncResult(pending, res)
    if (res.rejected.length) console.warn('서버에서 거부된 항목', res.rejected)
    setState({ status: 'idle', error: null, lastSyncedAt: await getMeta<string>('lastSyncedAt') })
  } catch (e) {
    // fetch 자체 실패(네트워크) 또는 프록시/서버 다운(5xx) → 오프라인으로 취급, 데이터는 기기에 안전하게 남아 있음
    const offline = !navigator.onLine || e instanceof TypeError || (e instanceof ApiError && e.status >= 500)
    setState({
      status: offline ? 'offline' : 'error',
      error: offline ? null : e instanceof Error ? e.message : String(e),
    })
  } finally {
    running = false
    setState({ pending: await countPending() })
    if (again) {
      again = false
      void syncNow()
    }
  }
}

let debounceTimer: ReturnType<typeof setTimeout> | undefined

function scheduleSync() {
  clearTimeout(debounceTimer)
  debounceTimer = setTimeout(() => void syncNow(), DEBOUNCE_MS)
}

/** 앱 시작 시 한 번 호출. 반환값은 정리 함수. */
export function startSync(): () => void {
  const unsubscribe = subscribe((local) => {
    if (local) scheduleSync()
    void countPending().then((pending) => setState({ pending }))
  })
  const onOnline = () => void syncNow()
  const onVisible = () => {
    if (document.visibilityState === 'visible') void syncNow()
  }
  window.addEventListener('online', onOnline)
  document.addEventListener('visibilitychange', onVisible)
  const interval = setInterval(() => void syncNow(), INTERVAL_MS)

  void getMeta<string>('lastSyncedAt').then((lastSyncedAt) => setState({ lastSyncedAt }))
  void syncNow()

  return () => {
    unsubscribe()
    window.removeEventListener('online', onOnline)
    document.removeEventListener('visibilitychange', onVisible)
    clearInterval(interval)
    clearTimeout(debounceTimer)
  }
}
