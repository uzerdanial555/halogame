/** One audio file, kept in this browser's IndexedDB. It is never sent anywhere. */
const DB = 'saltrunner', STORE = 'track', KEY = 'mine';
export interface Track { name: string; blob: Blob }

function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  return new Promise((done) => {
    try {
      const open = indexedDB.open(DB, 1);
      open.onupgradeneeded = () => open.result.createObjectStore(STORE);
      open.onerror = () => done(null);
      open.onsuccess = () => {
        const db = open.result, tx = db.transaction(STORE, mode), q = fn(tx.objectStore(STORE));
        tx.oncomplete = () => { db.close(); done(q.result); }; tx.onerror = tx.onabort = () => { db.close(); done(null); };
      };
    } catch { done(null); }
  });
}
export const loadTrack = () => run<Track | undefined>('readonly', (s) => s.get(KEY) as IDBRequest<Track | undefined>);
export const saveTrack = async (blob: Blob, name: string) => (await run('readwrite', (s) => s.put({ name, blob } satisfies Track, KEY))) !== null;
export const removeTrack = () => run('readwrite', (s) => s.delete(KEY));
