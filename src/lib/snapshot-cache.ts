// 前回取得したデータを IndexedDB に保存し、次回起動時に即表示するためのキャッシュ。
// 表示後にサーバーから最新を取得して差し替える（stale-while-revalidate）。
// データ形式を変えたときは CACHE_VERSION を上げること（古いキャッシュは無視される）。

const DB_NAME = 'mitsumori-cache'
const STORE = 'snapshot'
const KEY = 'app-state'
const CACHE_VERSION = 1

export const SNAPSHOT_KEYS = [
  'customers', 'outsourcers', 'jobs', 'jobItems', 'documents', 'documentItems', 'products', 'settings',
] as const

export type Snapshot = Record<(typeof SNAPSHOT_KEYS)[number], unknown>

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export async function loadSnapshot(): Promise<Snapshot | null> {
  try {
    const db = await openDb()
    return await new Promise(resolve => {
      const req = db.transaction(STORE).objectStore(STORE).get(KEY)
      req.onsuccess = () => {
        const v = req.result
        resolve(v && v.version === CACHE_VERSION ? (v.data as Snapshot) : null)
      }
      req.onerror = () => resolve(null)
    })
  } catch {
    return null
  }
}

export async function saveSnapshot(data: Snapshot): Promise<void> {
  try {
    const db = await openDb()
    db.transaction(STORE, 'readwrite').objectStore(STORE).put({ version: CACHE_VERSION, data }, KEY)
  } catch {
    // キャッシュ保存の失敗は無視（次回は通常どおりサーバーから取得する）
  }
}

export async function clearSnapshot(): Promise<void> {
  try {
    const db = await openDb()
    db.transaction(STORE, 'readwrite').objectStore(STORE).delete(KEY)
  } catch {
    // ignore
  }
}
