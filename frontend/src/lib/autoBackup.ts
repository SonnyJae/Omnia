/**
 * 자동 백업 (설치형 데스크톱 앱 전용): 정한 주기마다 전체 데이터를 JSON 파일로 폴더에 저장하고
 * 최근 N개만 남긴다. 서버 없이 쓰는 폐쇄망 PC에서 데이터를 잃지 않게 하기 위함.
 * 설정·마지막 백업 기록은 이 기기(localStorage)에만 둔다.
 */
import { getFile, listFiles } from '../db/files'
import { exportAll, listFileRefs, type Backup } from '../db/store'
import { desktop, isDesktop } from './platform'

export type BackupInterval = 'off' | 'daily' | 'every3days' | 'weekly'

export const INTERVAL_LABEL: Record<BackupInterval, string> = {
  off: '끔',
  daily: '매일',
  every3days: '3일마다',
  weekly: '매주',
}

const INTERVAL_MS: Record<BackupInterval, number> = {
  off: Infinity,
  daily: 86_400_000,
  every3days: 3 * 86_400_000,
  weekly: 7 * 86_400_000,
}

export interface AutoBackupSettings {
  interval: BackupInterval
  /** 최근 몇 개까지 남길지 */
  keep: number
  /** 저장 폴더 (빈 값 = 기본: 문서\Omnia 백업) */
  folder: string
}

export interface AutoBackupState {
  /** 마지막으로 성공한 백업 */
  lastAt: string | null
  lastPath: string | null
  /** 마지막 백업 때의 데이터 지문 (바뀐 게 없으면 건너뜀) */
  lastSignature: string | null
  /** 마지막 실패 메시지 */
  error: string | null
}

export const DEFAULT_BACKUP: AutoBackupSettings = { interval: 'daily', keep: 14, folder: '' }
export const KEEP_MAX = 365

const SETTINGS_KEY = 'omnia.autoBackup'
const STATE_KEY = 'omnia.autoBackup.state'
const CHECK_MS = 30 * 60_000
/** 앱을 켠 직후 바로 쓰지 않고 잠깐 뒤에 (첫 화면·동기화가 먼저) */
const START_DELAY_MS = 20_000

function read<T>(key: string, fallback: T): T {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? 'null')
    return v && typeof v === 'object' ? { ...fallback, ...v } : fallback
  } catch {
    return fallback
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // 저장 실패는 무시 (다음 실행 때 다시 백업될 뿐)
  }
}

function normalize(s: Partial<AutoBackupSettings>): AutoBackupSettings {
  return {
    interval: s.interval && s.interval in INTERVAL_MS ? s.interval : DEFAULT_BACKUP.interval,
    keep: Math.max(1, Math.min(KEEP_MAX, Math.round(Number(s.keep) || DEFAULT_BACKUP.keep))),
    folder: typeof s.folder === 'string' ? s.folder : '',
  }
}

let settings = normalize(read(SETTINGS_KEY, DEFAULT_BACKUP))
let state: AutoBackupState = read(STATE_KEY, { lastAt: null, lastPath: null, lastSignature: null, error: null })
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((fn) => fn())

export const getBackupSettings = () => settings
export const getBackupState = () => state

export function setBackupSettings(next: AutoBackupSettings) {
  settings = normalize(next)
  write(SETTINGS_KEY, settings)
  emit()
}

export function subscribeBackup(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

function setState(patch: Partial<AutoBackupState>) {
  state = { ...state, ...patch }
  write(STATE_KEY, state)
  emit()
}

/** 데이터 지문: 항목 수 + 가장 최근 수정 시각 (삭제 포함) */
function signature(b: Backup): string {
  const all = [...b.todos, ...b.schedules, ...b.assignments, ...b.notes]
  const latest = all.reduce((m, x) => (x.editedAt > m ? x.editedAt : m), '')
  return `${all.length}:${latest}`
}

/** 첨부 파일 원본은 백업 폴더 안에 한 번씩만 복사한다 (백업마다 담으면 용량이 금방 불어남) */
async function backupFiles() {
  if (!desktop?.missingBackupFiles || !desktop.writeBackupFile) return
  const have = new Set((await listFiles()).map((f) => f.id))
  const refs = (await listFileRefs()).filter((f) => have.has(f.id))
  if (!refs.length) return
  const missing = new Set(await desktop.missingBackupFiles(settings.folder, refs.map((f) => f.id)))
  for (const { id, name } of refs.filter((f) => missing.has(f.id))) {
    const file = await getFile(id)
    if (file) await desktop.writeBackupFile({ folder: settings.folder, id, name, data: await file.blob.arrayBuffer() })
  }
}

/**
 * 지금 백업. force=false 면 지난 백업 뒤로 바뀐 게 없을 때 건너뛴다.
 * @returns 저장한 경로, 건너뛰면 null
 */
export async function backupNow(force = true): Promise<string | null> {
  if (!desktop?.writeBackup) throw new Error('설치형 데스크톱 앱에서만 쓸 수 있어요.')
  const data = await exportAll(false)
  const sig = signature(data)
  try {
    await backupFiles()
  } catch (e) {
    setState({ error: e instanceof Error ? e.message : String(e) })
    throw e
  }
  if (!force && sig === state.lastSignature) {
    setState({ lastAt: new Date().toISOString(), error: null }) // 확인했음 → 다음 주기까지 대기
    return null
  }
  try {
    const path = await desktop.writeBackup({ content: JSON.stringify(data, null, 2), folder: settings.folder, keep: settings.keep })
    setState({ lastAt: new Date().toISOString(), lastPath: path, lastSignature: sig, error: null })
    return path
  } catch (e) {
    setState({ error: e instanceof Error ? e.message : String(e) })
    throw e
  }
}

/** 주기가 됐으면 백업 */
async function checkDue() {
  if (settings.interval === 'off') return
  const last = state.lastAt ? Date.parse(state.lastAt) : 0
  if (Date.now() - last < INTERVAL_MS[settings.interval]) return
  await backupNow(false)
}

/** 앱 시작 시 한 번 (데스크톱이 아니면 아무것도 안 함) */
export function startAutoBackup(): () => void {
  if (!isDesktop || !desktop?.writeBackup) return () => {}
  const run = () => void checkDue().catch((e) => console.warn('자동 백업 실패', e))
  const first = setTimeout(run, START_DELAY_MS)
  const tick = setInterval(run, CHECK_MS)
  const off = subscribeBackup(run) // 주기를 바꾸면 바로 다시 확인
  return () => {
    clearTimeout(first)
    clearInterval(tick)
    off()
  }
}
