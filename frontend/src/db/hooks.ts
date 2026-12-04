import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { listCalendar, subscribe } from './store'
import { themeStore, type Accent, type ThemePref } from '../lib/theme'
import { useToday } from '../lib/useToday'
import { syncStore } from './sync'

/**
 * 로컬 DB 조회 결과를 상태로 유지하고, 데이터가 바뀌면(기기 수정·동기화) 자동으로 다시 조회한다.
 * query 는 useCallback 으로 고정해서 넘길 것.
 */
/** from~to 캘린더 데이터 (일정은 반복 회차로 펼쳐짐) */
export function useCalendar(from: string, to: string) {
  return useLiveQuery(useCallback(() => listCalendar(from, to), [from, to]))
}

export function useLiveQuery<T>(query: () => Promise<T>): T | undefined {
  const [data, setData] = useState<T>()
  const day = useToday() // 자정이 지나면 다시 조회
  useEffect(() => {
    let alive = true
    const load = () => {
      query().then((d) => alive && setData(d)).catch((e) => console.error('로컬 데이터 조회 실패', e))
    }
    load()
    const unsubscribe = subscribe(load)
    return () => {
      alive = false
      unsubscribe()
    }
  }, [query, day])
  return data
}

export function useSyncState() {
  return useSyncExternalStore(syncStore.subscribe, syncStore.get)
}

/** 테마 설정, 실제 다크 여부, 강조색 */
export function useTheme(): { pref: ThemePref; dark: boolean; accent: Accent } {
  const snapshot = useSyncExternalStore(themeStore.subscribe, themeStore.get)
  const [pref, mode, accent] = snapshot.split(':') as [ThemePref, string, Accent]
  return { pref, dark: mode === 'dark', accent }
}
