const DB_NAME = "vision-space-media";
const DB_VERSION = 1;
const STORE_NAME = "assets";

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) return reject(new Error("This browser does not support local media storage."));
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("createdAt", "createdAt");
        store.createIndex("collection", "collection");
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not open media storage."));
  });
}

function runTransaction(mode, operation) {
  return openDatabase().then((db) => new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, mode);
    let result;
    try { result = operation(transaction.objectStore(STORE_NAME)); }
    catch (error) { db.close(); reject(error); return; }
    transaction.oncomplete = () => { db.close(); resolve(result?.result); };
    transaction.onerror = () => { db.close(); reject(transaction.error || new Error("Media storage transaction failed.")); };
    transaction.onabort = () => { db.close(); reject(transaction.error || new Error("Media storage transaction was cancelled.")); };
  }));
}

export function classifyMedia(file) {
  if (file.type.startsWith("image/")) return "image";
  if (file.type.startsWith("video/")) return "video";
  if (file.type.startsWith("audio/")) return "audio";
  if (file.type === "application/pdf") return "document";
  return "file";
}

export async function listMedia() {
  const records = await runTransaction("readonly", (store) => store.getAll());
  return (records || []).map(({ blob, ...metadata }) => metadata).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getMediaBlob(id) {
  const record = await runTransaction("readonly", (store) => store.get(id));
  return record?.blob || null;
}

export async function saveMediaFile(file, metadata = {}) {
  const record = {
    id: metadata.id || crypto.randomUUID(),
    title: metadata.title || file.name,
    originalName: file.name,
    type: file.type || "application/octet-stream",
    kind: classifyMedia(file),
    size: file.size,
    collection: metadata.collection || "Unsorted",
    caption: metadata.caption || "",
    createdAt: new Date().toISOString(),
    blob: file
  };
  await runTransaction("readwrite", (store) => store.put(record));
  const { blob, ...safe } = record;
  return safe;
}

export async function updateMediaRecord(id, patch) {
  const record = await runTransaction("readonly", (store) => store.get(id));
  if (!record) throw new Error("This media item no longer exists.");
  const updated = { ...record, ...patch, id, blob: record.blob };
  await runTransaction("readwrite", (store) => store.put(updated));
  const { blob, ...safe } = updated;
  return safe;
}

export async function deleteMediaRecord(id) {
  await runTransaction("readwrite", (store) => store.delete(id));
}

export async function getMediaStorageEstimate() {
  if (!navigator.storage?.estimate) return { usage: 0, quota: 0, persisted: false };
  const estimate = await navigator.storage.estimate();
  let persisted = false;
  try { persisted = navigator.storage.persisted ? await navigator.storage.persisted() : false; } catch {}
  return { usage: estimate.usage || 0, quota: estimate.quota || 0, persisted };
}
