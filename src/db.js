const DB_NAME = 'weiming-writer'
const STORE = 'state'

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function transact(mode, action) {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode)
    const request = action(tx.objectStore(STORE))
    let result
    request.onsuccess = () => { result = request.result }
    tx.oncomplete = () => { db.close(); resolve(result) }
    tx.onabort = () => { db.close(); reject(tx.error || request.error || new Error('存储事务已中止')) }
    tx.onerror = () => { db.close(); reject(tx.error || request.error || new Error('存储事务失败')) }
  })
}

export const loadState = () => transact('readonly', (store) => store.get('workspace'))
let saveQueue = Promise.resolve()
export function saveState(value) {
  saveQueue = saveQueue.catch(() => {}).then(() => transact('readwrite', (store) => store.put(value, 'workspace')))
  return saveQueue
}
