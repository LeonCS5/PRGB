// The last test recording, kept in this browser (IndexedDB) so a reload or a closed tab does not lose it. It is small
// and has no network code: "Apagar dados locais" and "Descartar" both end here.

import type { StoredRecording } from './recorder';

export const TEST_DB_NAME = 'prgb-test-recordings';
const STORE = 'recordings';
const KEY = 'last';

const open = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB indisponível')); return; }
    const request = indexedDB.open(TEST_DB_NAME, 1);
    request.onupgradeneeded = () => { request.result.createObjectStore(STORE); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB'));
  });

const run = async <T>(mode: IDBTransactionMode, act: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = act(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB'));
      transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB'));
    });
  } finally {
    db.close();
  }
};

export const saveLastRecording = async (recording: StoredRecording): Promise<void> => {
  await run('readwrite', (store) => store.put(recording, KEY));
};

export const loadLastRecording = async (): Promise<StoredRecording | null> => {
  const value = await run<unknown>('readonly', (store) => store.get(KEY));
  if (!value || typeof value !== 'object') return null;
  const stored = value as Partial<StoredRecording>;
  if (typeof stored.json !== 'string' || typeof stored.savedAt !== 'string' || !(stored.wav instanceof Uint8Array)) return null;
  return { savedAt: stored.savedAt, json: stored.json, wav: stored.wav };
};

export const eraseLastRecording = async (): Promise<void> => {
  await run('readwrite', (store) => store.clear());
};

// For "Apagar dados locais": removes the whole database, whatever it holds
export const deleteTestRecordings = (): Promise<void> =>
  new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') { resolve(); return; }
    const request = indexedDB.deleteDatabase(TEST_DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    // Another tab holding the database open: it is deleted as soon as that tab lets go
    request.onblocked = () => resolve();
  });
