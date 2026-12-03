// 동기화 엔진: 기기 변경분을 서버로 올리고 서버 변경분을 받아온다.
// 실행 시점: 앱 시작, 기기에서 변경 직후(디바운스), 온라인 복귀, 앱으로 돌아왔을 때, 1분마다.
// 동기화가 꺼져 있으면(로컬 전용) 아무것도 보내지 않고, 변경분은 '대기'로 쌓였다가 나중에 켜면 올라간다.
import { ApiError } from '../api/client'
import { syncApi } from '../api/sync'
import { canSync, loadSyncConfig, normalizeServerUrl, saveSyncConfig, type SyncConfig } from '../lib/syncConfig'
import { syncFiles } from './fileSync'
import { applySyncResult, countPending, getMeta, getPending, resetForNewServer, subscribe } from './store'

/** local: 동기화 꺼짐(이 기기 전용) */
export type SyncStatus = 'idle' | 'syncing' | 'offline' | 'error' | 'local'

export interface SyncState {
  status: SyncStatus
  /** 서버에 아직 반영되지 않은 항목 수 */
  pending: number
  lastSyncedAt: string | null
  error: string | null
  config: SyncConfig
}

export function syncLabel(s: SyncState): string {
  switch (s.status) {
    case 'local':
      return '로컬 전용'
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

const initialConfig = loadSyncConfig()
let state: SyncState = {
  status: canSync(initialConfig) ? 'idle' : 'local',
  pending: 0,
  lastSyncedAt: null,
  error: null,
  config: initialConfig,
}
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
  const config = state.config
  if (!canSync(config)) {
    setState({ status: 'local', error: null, pending: await countPending() })
    return
  }
  if (running) {
    again = true // 진행 중 들어온 변경은 끝난 뒤 한 번 더
    return
  }
  running = true
  setState({ status: 'syncing' })
  try {
    const pending = await getPending()
    const since = await getMeta<string>('since')
    const res = await syncApi.sync({ ...pending, since }, config.serverUrl)
    // 동기화 도중 서버 설정이 바뀌었으면 이 응답은 버린다 (다른 서버의 데이터)
    if (state.config !== config) return
    await applySyncResult(pending, res)
    // 첨부 파일은 실패해도 글 동기화에는 영향 없음 (첨부 기능이 없는 예전 서버 포함) → 다음에 다시
    await syncFiles(config.serverUrl).catch((e) => console.warn('첨부 파일 동기화 실패', e))
    if (res.rejected.length) console.warn('서버에서 거부된 항목', res.rejected)
    setState({ status: 'idle', error: null, lastSyncedAt: await getMeta<string>('lastSyncedAt') })
  } catch (e) {
    // fetch 자체 실패(네트워크·CORS·서버 꺼짐) 또는 프록시 5xx → 오프라인 취급, 데이터는 기기에 안전하게 남아 있음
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

/**
 * 동기화 설정 변경. 서버 주소가 바뀌면 새 서버와 처음부터 맞춘다
 * (이 기기 데이터를 전부 올리고, 새 서버 데이터를 전부 받아 마지막 수정 우선으로 합침).
 */
export async function updateSyncConfig(next: SyncConfig) {
  const normalized = { ...next, serverUrl: normalizeServerUrl(next.serverUrl) }
  const serverChanged = normalized.serverUrl !== state.config.serverUrl
  saveSyncConfig(normalized)
  setState({ config: normalized, error: null })
  if (serverChanged) {
    await resetForNewServer()
    setState({ lastSyncedAt: null })
  }
  await syncNow()
}

/** 서버 주소 연결 확인 (데이터는 주고받지 않음) */
export async function testServer(serverUrl: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const base = normalizeServerUrl(serverUrl)
  try {
    await syncApi.sync({ since: '2100-01-01T00:00:00Z', todos: [], schedules: [], assignments: [], notes: [] }, base)
    return { ok: true }
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, message: `서버가 응답했지만 오류가 났어요 (${e.status})` }
    return {
      ok: false,
      message: '서버에 연결할 수 없어요. 주소, 인터넷·Tailscale 연결, 서버가 켜져 있는지 확인하세요.',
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
