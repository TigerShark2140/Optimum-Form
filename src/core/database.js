const DB_NAME = "optimum-form";
const DB_VERSION = 1;
const STORES = ["settings", "workouts", "schedule", "nutrition", "kegel", "edging", "progress"];
export const STORE_NAMES = Object.freeze([...STORES]);

let databasePromise;

export function openDatabase() {
  if (typeof indexedDB === "undefined" || !indexedDB) {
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
      let blocked = false;
      request.onsuccess = () => {
        const db = request.result;
        if (blocked) {
          db.close();
          return;
        }
        db.onversionchange = () => {
          db.close();
          databasePromise = undefined;
        };
        db.onclose = () => {
          databasePromise = undefined;
        };
        resolve(db);
      };
      request.onerror = () => {
        databasePromise = undefined;
        reject(request.error || new Error("Could not open local storage."));
      };
      request.onblocked = () => {
        blocked = true;
        databasePromise = undefined;
        reject(new Error("A storage update is waiting for another open Optimum Form tab to close. Close other Optimum Form tabs, then try again."));
      };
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
    const rejectSaveError=()=>{const error=transaction.error;if(error?.name==="QuotaExceededError"){const friendly=new Error("Optimum Form could not save because the browser storage allowance appears to be full. Delete a few old progress photos or martial-arts videos, then try again. Your existing photos have not been intentionally deleted.");friendly.name="QuotaExceededError";reject(friendly);return;}reject(error||new Error("Could not save local data."));};
    transaction.onerror = rejectSaveError;
    transaction.onabort = rejectSaveError;
  });
}

export async function putRecords(entries) {
  if (!Array.isArray(entries) || !entries.length) throw new Error("At least one record is required.");
  for (const entry of entries) {
    if (!entry || typeof entry !== "object" || !STORES.includes(entry.storeName) || !entry.record || typeof entry.record !== "object" || !entry.record.id) {
      throw new Error("The records to save are invalid.");
    }
  }
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([...new Set(entries.map(entry => entry.storeName))], "readwrite");
    for (const entry of entries) transaction.objectStore(entry.storeName).put(entry.record);
    transaction.oncomplete = () => resolve(entries.length);
    const rejectSaveError = () => {
      const error = transaction.error;
      if (error?.name === "QuotaExceededError") {
        const friendly = new Error("Optimum Form could not save because the browser storage allowance appears to be full. Delete a few old progress photos or martial-arts videos, then try again. Existing records have not been intentionally deleted.");
        friendly.name = "QuotaExceededError";
        reject(friendly);
        return;
      }
      reject(error || new Error("Could not save local data."));
    };
    transaction.onerror = rejectSaveError;
    transaction.onabort = rejectSaveError;
  });
}

export async function addRecords(entries) {
  if (!Array.isArray(entries) || !entries.length) throw new Error("At least one record is required.");
  for (const entry of entries) {
    if (!entry || typeof entry !== "object" || !STORES.includes(entry.storeName) || !entry.record || typeof entry.record !== "object" || !entry.record.id) {
      throw new Error("The records to import are invalid.");
    }
  }
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([...new Set(entries.map(entry => entry.storeName))], "readwrite");
    for (const entry of entries) transaction.objectStore(entry.storeName).add(entry.record);
    transaction.oncomplete = () => resolve(entries.length);
    transaction.onerror = () => reject(transaction.error || new Error("Could not save the imported records."));
    transaction.onabort = () => reject(transaction.error || new Error("The import was cancelled. No records were saved."));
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


export function validateRestoreRecords(recordsByStore) {
  if (!recordsByStore || typeof recordsByStore !== "object" || Array.isArray(recordsByStore) || (Object.getPrototypeOf(recordsByStore) !== Object.prototype && Object.getPrototypeOf(recordsByStore) !== null)) throw new Error("Backup records are invalid.");
  const suppliedStores = Object.keys(recordsByStore);
  if (suppliedStores.length !== STORES.length || STORES.some(storeName => !Object.prototype.hasOwnProperty.call(recordsByStore, storeName)) || suppliedStores.some(storeName => !STORES.includes(storeName))) throw new Error("Backup records are incomplete or contain unsupported data categories.");
  const normalized = {};
  for (const storeName of STORES) {
    const records = recordsByStore[storeName];
    if (!Array.isArray(records)) throw new Error("Backup records are invalid.");
    const seen = new Set();
    for (const record of records) {
      if (!record || typeof record !== "object" || Array.isArray(record) || (Object.getPrototypeOf(record) !== Object.prototype && Object.getPrototypeOf(record) !== null) || typeof record.id !== "string" || !record.id || seen.has(record.id)) throw new Error("Backup records are invalid.");
      if (storeName === "progress" && ["progress-photo", "movement-reference-photo", "martial-arts-photo"].includes(record.kind)) {
        const photoPattern = record.kind === "movement-reference-photo"
          ? /^data:image\/jpeg;base64,(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=|[A-Za-z0-9+/]{4})$/
          : /^data:image\/(?:jpeg|png|webp);base64,(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=|[A-Za-z0-9+/]{4})$/;
        const encodedData=typeof record.dataUrl==="string"?record.dataUrl.slice(record.dataUrl.indexOf(",")+1):"";
        if(typeof record.dataUrl!=="string"||!encodedData||record.dataUrl.length>350000||!photoPattern.test(record.dataUrl))throw new Error("Backup contains an invalid or oversized photo.");
      }
      if(storeName==="progress"&&record.kind==="martial-arts-video"){
        const videoPattern=/^data:video\/(?:mp4|quicktime|webm|x-m4v);base64,(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=|[A-Za-z0-9+/]{4})$/;
        const encodedData=typeof record.dataUrl==="string"?record.dataUrl.slice(record.dataUrl.indexOf(",")+1):"";
        if(typeof record.dataUrl!=="string"||!encodedData||record.dataUrl.length>8500000||!videoPattern.test(record.dataUrl))throw new Error("Backup contains an invalid or oversized martial-arts video.");
      }
      seen.add(record.id);
    }
    normalized[storeName] = records.filter(record => !(storeName === "settings" && ["edging-privacy","photo-library-privacy"].includes(record.id)));
  }
  return normalized;
}

export async function restoreRecords(recordsByStore, mode = "merge") {
  if (!["merge", "replace"].includes(mode)) throw new Error("Restore instructions are invalid.");
  const normalized = validateRestoreRecords(recordsByStore);
  const devicePrivacy = mode === "replace" ? await Promise.all(["edging-privacy","photo-library-privacy"].map(id => getRecord("settings", id))) : [];
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORES, "readwrite");
    let inserted = 0, skipped = 0;
    for (const storeName of STORES) {
      const store = transaction.objectStore(storeName), records = normalized[storeName];
      if (mode === "replace") {
        store.clear();
        for (const record of records) { store.put(record); inserted++; }
        if (storeName === "settings") for (const credential of devicePrivacy) if (credential) store.put(credential);
      } else {
        const request = store.getAllKeys();
        request.onsuccess = () => {
          const existing = new Set(request.result);
          for (const record of records) {
            if (existing.has(record.id)) { skipped++; continue; }
            existing.add(record.id); store.put(record); inserted++;
          }
        };
      }
    }
    transaction.oncomplete = () => resolve({ mode, inserted, skipped, preservedDevicePrivacy: devicePrivacy.some(Boolean) });
    transaction.onerror = () => reject(transaction.error || new Error("Could not restore the backup."));
    transaction.onabort = () => reject(transaction.error || new Error("The restore was cancelled."));
  });
}


export async function clearAllRecords() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORES, "readwrite");
    for (const storeName of STORES) transaction.objectStore(storeName).clear();
    transaction.oncomplete = () => resolve(true);
    transaction.onerror = () => reject(transaction.error || new Error("Could not clear local app data."));
    transaction.onabort = () => reject(transaction.error || new Error("The data deletion was cancelled."));
  });
}
