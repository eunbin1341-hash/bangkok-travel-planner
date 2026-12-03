// IndexedDB 저장소. 상태 전체를 하나의 레코드로 보관하고, 실패하면 localStorage 로 대체한다.
const DB_NAME = "bangkok-travel-planner";
const STORE = "kv";
const KEY = "state";
const PHOTOS = "photos";
const LS_KEY = "btp-state-fallback";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in globalThis)) return reject(new Error("no indexedDB"));
    const req = indexedDB.open(DB_NAME, 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      if (!db.objectStoreNames.contains(PHOTOS)) db.createObjectStore(PHOTOS);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadState<T>(): Promise<T | undefined> {
  try {
    const db = await open();
    return await new Promise<T | undefined>((resolve, reject) => {
      const req = db.transaction(STORE, "readonly").objectStore(STORE).get(KEY);
      req.onsuccess = () => resolve(req.result as T | undefined);
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(LS_KEY);
      return raw ? (JSON.parse(raw) as T) : undefined;
    } catch {
      return undefined;
    }
  }
}

export async function saveState<T>(value: T): Promise<void> {
  try {
    const db = await open();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(value, KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    localStorage.setItem(LS_KEY, JSON.stringify(value));
  }
}

// ---------- 사진 (일정 상태와 분리해 Blob 으로 저장) ----------
function photoTx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return open().then(
    (db) =>
      new Promise<T | undefined>((resolve, reject) => {
        const tx = db.transaction(PHOTOS, mode);
        const req = fn(tx.objectStore(PHOTOS));
        tx.oncomplete = () => resolve(req ? (req.result as T) : undefined);
        tx.onerror = () => reject(tx.error);
      }),
  );
}
export const putPhoto = (id: string, blob: Blob) => photoTx("readwrite", (s) => void s.put(blob, id));
export const getPhoto = (id: string) => photoTx<Blob>("readonly", (s) => s.get(id));
export const deletePhoto = (id: string) => photoTx("readwrite", (s) => void s.delete(id));
export const clearPhotos = () => photoTx("readwrite", (s) => void s.clear());

export async function clearState(): Promise<void> {
  try {
    const db = await open();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete(KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    /* noop */
  }
  try {
    localStorage.removeItem(LS_KEY);
  } catch {
    /* noop */
  }
}
