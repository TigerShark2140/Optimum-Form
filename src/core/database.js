const DB_NAME = "optimum-form";
const DB_VERSION = 1;
const STORES = ["settings", "workouts", "schedule", "nutrition", "kegel", "edging", "progress"];

let databasePromise;

export function openDatabase() {
  if (!("indexedDB" in window)) {
    return Promise.reject(new Error("This browser does not support local app storage."));
  }
  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        for (const name of STORES) {
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: "id" });
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          databasePromise = undefined;
        };
        resolve(db);
      };
      request.onerror = () => {
        databasePromise = undefined;
        reject(request.error || new Error("Could not open local storage."));
      };
      request.onblocked = () => reject(new Error("A storage update is waiting for another open Optimum Form tab to close."));
    });
  }
  return databasePromise;
}

function assertStore(storeName) {
  if (!STORES.includes(storeName)) throw new Error("Unknown local data category.");
}

export async function getRecord(storeName, id) {
  assertStore(storeName);
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(storeName, "readonly").objectStore(storeName).get(id);
    request.onsuccess = () => resolve(request.result ?? null);
    request.onerror = () => reject(request.error || new Error("Could not read local data."));
  });
}

export async function getAllRecords(storeName) {
  assertStore(storeName);
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(storeName, "readonly").objectStore(storeName).getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error || new Error("Could not read local records."));
  });
}

export async function putRecord(storeName, record) {
  assertStore(storeName);
  if (!record || record.id === undefined || record.id === null || record.id === "") {
    throw new Error("A stable record ID is required before saving.");
  }
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, "readwrite");
    transaction.objectStore(storeName).put(record);
    transaction.oncomplete = () => resolve(record);
    transaction.onerror = () => reject(transaction.error || new Error("Could not save local data."));
    transaction.onabort = () => reject(transaction.error || new Error("The save was cancelled."));
  });
}

export async function deleteRecord(storeName, id) {
  assertStore(storeName);
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, "readwrite");
    transaction.objectStore(storeName).delete(id);
    transaction.oncomplete = () => resolve(true);
    transaction.onerror = () => reject(transaction.error || new Error("Could not delete local data."));
    transaction.onabort = () => reject(transaction.error || new Error("The deletion was cancelled."));
  });
}
