// 최소한의 IndexedDB 래퍼 (외부 의존성 없음)
const DB_NAME = 'omnia'
const DB_VERSION = 3 // v2: assignments, notes 추가, v3: photos 추가

export type StoreName = 'todos' | 'schedules' | 'assignments' | 'notes' | 'photos' | 'meta'

let dbPromise: Promise<IDBDatabase> | null = null

export function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      // 스키마를 바꾸면 DB_VERSION 을 올리고 여기서 이전 버전 → 새 버전 변환
      for (const name of ['todos', 'schedules', 'assignments', 'notes', 'photos']) {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' })
    }
    req.onsuccess = () => {
      // 다른 창에서 새 버전으로 열려고 하면 비켜 준다 (다음에 쓸 때 다시 연다)
      req.result.onversionchange = () => {
        req.result.close()
        dbPromise = null
      }
      resolve(req.result)
    }
    req.onerror = () => {
      dbPromise = null
      reject(req.error)
    }
  })
  return dbPromise
}

/** IDBRequest → Promise (트랜잭션 안에서 await 해도 트랜잭션이 유지된다) */
export function promisify<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

/**
 * 트랜잭션 실행. fn 안에서는 IDB 요청만 await 할 것 (fetch 등 다른 비동기 작업을 끼우면 트랜잭션이 자동 종료됨).
 * 트랜잭션이 커밋된 뒤에 resolve 된다.
 */
export async function transaction<T>(
  stores: StoreName[],
  mode: IDBTransactionMode,
  fn: (tx: IDBTransaction) => Promise<T>,
): Promise<T> {
  const db = await openDb()
  const tx = db.transaction(stores, mode)
  const done = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error ?? new Error('트랜잭션이 중단되었습니다.'))
  })
  try {
    const result = await fn(tx)
    await done
    return result
  } catch (e) {
    try { tx.abort() } catch { /* 이미 종료됨 */ }
    throw e
  }
}

export function getAll<T>(store: StoreName): Promise<T[]> {
  return transaction([store], 'readonly', (tx) => promisify(tx.objectStore(store).getAll() as IDBRequest<T[]>))
}

export function getOne<T>(store: StoreName, key: string): Promise<T | undefined> {
  return transaction([store], 'readonly', (tx) => promisify(tx.objectStore(store).get(key) as IDBRequest<T | undefined>))
}
