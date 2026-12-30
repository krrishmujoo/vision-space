// Small promise layer over IndexedDB, shared by the media library and the knowledge base.
// A database is described as { name, migrations }: migrations[n] upgrades version n to n + 1,
// so the version number is always migrations.length and old migrations are never edited.

export function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function openDatabase({ name, migrations }) {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) return reject(new Error("This browser does not support local file storage."));
    const request = globalThis.indexedDB.open(name, migrations.length);
    request.onupgradeneeded = (event) => {
      for (let version = event.oldVersion; version < migrations.length; version += 1) migrations[version](request.result, request.transaction);
    };
    request.onsuccess = () => {
      // Let another tab upgrade the database instead of blocking it.
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onblocked = () => reject(new Error("Close other Vision Space tabs so local storage can be updated."));
    request.onerror = () => reject(request.error || new Error("Could not open local storage."));
  });
}

function friendlyError(error) {
  if (error?.name === "QuotaExceededError") return new Error("This browser has run out of local storage. Delete a document or media file and try again.");
  return error || new Error("The local storage operation did not complete.");
}

/**
 * Runs `operation` inside one atomic transaction. `operation` receives a map of object stores
 * and must only await IndexedDB requests; if it throws, everything it wrote is rolled back.
 */
export async function transact(database, storeNames, mode, operation) {
  const db = await openDatabase(database);
  const names = [].concat(storeNames);
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(names, mode);
      let result;
      let failure;
      transaction.oncomplete = () => resolve(result);
      transaction.onabort = () => reject(friendlyError(failure || transaction.error));
      transaction.onerror = () => { failure ||= transaction.error; };
      const stores = Object.fromEntries(names.map((name) => [name, transaction.objectStore(name)]));
      Promise.resolve().then(() => operation(stores)).then((value) => { result = value; }, (error) => {
        failure = error;
        try { transaction.abort(); } catch { reject(friendlyError(error)); }
      });
    });
  } finally { db.close(); }
}
