import { requestToPromise, transact } from "./indexedDb.js";

const STORE_NAME = "assets";
const MEDIA_DATABASE = {
  name: "vision-space-media",
  migrations: [
    (db) => {
      const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
      store.createIndex("createdAt", "createdAt");
      store.createIndex("collection", "collection");
    }
  ]
};

function runTransaction(mode, operation) {
  return transact(MEDIA_DATABASE, STORE_NAME, mode, (stores) => requestToPromise(operation(stores[STORE_NAME])));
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
