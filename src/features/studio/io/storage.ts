import type { ModelDoc } from "../core/types";
import { parseModelFile, toModelFile } from "./modelFile";

/*
 * Minimal promise wrapper around IndexedDB — one database, one store, one key.
 * IndexedDB (rather than localStorage) because models can grow past localStorage's
 * few-megabyte limit and it doesn't block the main thread with sync writes.
 */
const DB_NAME = "transitverse";
const STORE = "studio";
const KEY = "current-model";

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = null;
      reject(request.error);
    };
  });
  return dbPromise;
}

function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const request = action(tx.objectStore(STORE));
        tx.oncomplete = () => resolve(request.result);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

export type LoadResult = { status: "empty" } | { status: "loaded"; doc: ModelDoc } | { status: "corrupt" };

export async function loadModel(): Promise<LoadResult> {
  const raw = await run("readonly", (s) => s.get(KEY));
  if (raw === undefined) return { status: "empty" };
  const doc = parseModelFile(raw);
  return doc ? { status: "loaded", doc } : { status: "corrupt" };
}

export async function saveModel(doc: ModelDoc): Promise<void> {
  await run("readwrite", (s) => s.put(toModelFile(doc), KEY));
}
