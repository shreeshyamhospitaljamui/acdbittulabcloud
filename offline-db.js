 "use strict";

/* ACD BITTU LAB CLOUD — OFFLINE DATABASE
   Tenant-scoped IndexedDB cache and durable cloud-sync queue.
*/
(function () {
  const DB_NAME = "acd_bittu_lab_offline_v1";
  const DB_VERSION = 4;
  const STORES = [
    "meta", "patients", "orders", "order_items", "results",
    "catalogue", "parameters", "report_settings", "signature_assets",
    "opd_visits", "surgeries", "ipd_beds", "cp_ledger", "expenses",
    "inventory", "cash_handovers", "audit_logs", "sync_queue"
  ];

  let dbPromise = null;

  function makeUuid() {
    if (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") {
      return globalThis.crypto.randomUUID();
    }
    if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === "function") {
      const bytes = new Uint8Array(16);
      globalThis.crypto.getRandomValues(bytes);
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    }
    return `acd-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  function openDB() {
    if (dbPromise) return dbPromise;

    dbPromise = new Promise((resolve, reject) => {
      if (!globalThis.indexedDB) {
        reject(new Error("This browser does not support IndexedDB."));
        return;
      }

      let request;
      try {
        request = globalThis.indexedDB.open(DB_NAME, DB_VERSION);
      } catch (error) {
        dbPromise = null;
        reject(error);
        return;
      }

      request.onupgradeneeded = event => {
        const database = event.target.result;
        for (const storeName of STORES) {
          const store = database.objectStoreNames.contains(storeName)
            ? event.target.transaction.objectStore(storeName)
            : database.createObjectStore(storeName, { keyPath: "key" });

          // Repair indexes on existing stores as well as creating them on new stores.
          if (!store.indexNames.contains("lab_id")) {
            store.createIndex("lab_id", "lab_id", { unique: false });
          }
          if (storeName === "sync_queue" && !store.indexNames.contains("status")) {
            store.createIndex("status", "status", { unique: false });
          }
        }
      };

      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => {
          database.close();
          dbPromise = null;
        };
        resolve(database);
      };

      request.onerror = () => {
        dbPromise = null;
        reject(request.error || new Error("Offline database could not open."));
      };

      request.onblocked = () => {
        console.warn("Offline database upgrade is blocked. Close other ACD Lab tabs and retry.");
      };
    });

    return dbPromise;
  }

  function validLabId(labId) {
    if (typeof labId !== "string" || !labId.trim()) {
      throw new Error("Valid Laboratory ID is required.");
    }
    return labId.trim();
  }

  function validStore(storeName) {
    if (!STORES.includes(storeName)) {
      throw new Error("Invalid offline data store: " + storeName);
    }
    return storeName;
  }

  function makeKey(labId, id) {
    return `${validLabId(labId)}::${String(id)}`;
  }

  function runRequest(storeName, mode, action) {
    return openDB().then(database => new Promise((resolve, reject) => {
      let tx;
      let result;
      try {
        tx = database.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const request = action(store);
        if (request) {
          request.onsuccess = () => { result = request.result; };
          request.onerror = () => reject(request.error || new Error("Offline database request failed."));
        }
        tx.oncomplete = () => resolve(result);
        tx.onerror = () => reject(tx.error || new Error("Offline database transaction failed."));
        tx.onabort = () => reject(tx.error || new Error("Offline database transaction was aborted."));
      } catch (error) {
        reject(error);
      }
    }));
  }

  async function putRecord(storeName, labId, record) {
    validStore(storeName);
    labId = validLabId(labId);
    if (!record || record.id === undefined || record.id === null || record.id === "") {
      throw new Error("Record ID is required.");
    }

    const value = {
      ...record,
      key: makeKey(labId, record.id),
      lab_id: labId,
      offline_updated_at: new Date().toISOString()
    };

    await runRequest(storeName, "readwrite", store => store.put(value));
    return value;
  }

  async function getRecords(storeName, labId) {
    validStore(storeName);
    labId = validLabId(labId);
    const records = await runRequest(storeName, "readonly", store =>
      store.index("lab_id").getAll(labId)
    );
    return records || [];
  }

  async function replaceRecords(storeName, labId, records) {
    validStore(storeName);
    labId = validLabId(labId);
    if (!Array.isArray(records)) throw new Error("Replacement records must be an array.");
    const database = await openDB();
    return new Promise((resolve, reject) => {
      const tx = database.transaction(storeName, "readwrite");
      const store = tx.objectStore(storeName);
      const index = store.index("lab_id");
      const request = index.openCursor(IDBKeyRange.only(labId));
      request.onsuccess = () => {
        const cursor = request.result;
        if (cursor) { cursor.delete(); cursor.continue(); return; }
        for (const record of records) {
          if (!record || record.id === undefined || record.id === null || record.id === "") {
            tx.abort(); reject(new Error("Every replacement record needs an ID.")); return;
          }
          store.put({ ...record, key: makeKey(labId, record.id), lab_id: labId, offline_updated_at: new Date().toISOString() });
        }
      };
      request.onerror = () => reject(request.error || new Error("Offline cache replacement failed."));
      tx.oncomplete = () => resolve(records.length);
      tx.onerror = () => reject(tx.error || new Error("Offline cache replacement transaction failed."));
      tx.onabort = () => reject(tx.error || new Error("Offline cache replacement was aborted."));
    });
  }

  async function getRecord(storeName, labId, id) {
    validStore(storeName);
    const record = await runRequest(storeName, "readonly", store =>
      store.get(makeKey(labId, id))
    );
    return record || null;
  }

  async function deleteRecord(storeName, labId, id) {
    validStore(storeName);
    await runRequest(storeName, "readwrite", store =>
      store.delete(makeKey(labId, id))
    );
    return true;
  }

  async function enqueueSyncJob(labId, tableName, operation, payload) {
    labId = validLabId(labId);
    const allowedTables = [
      "lab_patients", "lab_orders", "lab_order_items", "lab_test_results",
      "hospital_opd_visits", "hospital_surgeries", "hospital_ipd_beds",
      "hospital_cp_ledger", "hospital_expenses", "hospital_inventory",
      "hospital_cash_handovers", "hospital_audit_logs"
    ];

    if (!allowedTables.includes(tableName)) {
      throw new Error("Table is not allowed in the offline sync queue.");
    }
    if (!["insert", "update", "delete"].includes(operation)) {
      throw new Error("Invalid sync operation.");
    }
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      throw new Error("Sync payload must be an object.");
    }
    if (operation !== "insert" && (payload.id === undefined || payload.id === null)) {
      throw new Error("Record ID is required for queued updates and deletes.");
    }

    const jobId = makeUuid();
    const job = {
      id: jobId,
      key: makeKey(labId, jobId),
      lab_id: labId,
      table_name: tableName,
      operation,
      payload: { ...payload, lab_id: labId },
      status: "pending",
      attempts: 0,
      created_at: new Date().toISOString(),
      last_error: null
    };

    await runRequest("sync_queue", "readwrite", store => store.add(job));
    return job;
  }

  async function getPendingSyncJobs(labId) {
    const jobs = await getRecords("sync_queue", labId);
    return jobs
      .filter(job => job.status === "pending")
      .sort((a, b) => String(a.created_at || "").localeCompare(String(b.created_at || "")));
  }

  async function updateSyncJob(labId, jobId, changes) {
    if (!changes || typeof changes !== "object" || Array.isArray(changes)) {
      throw new Error("Sync job changes must be an object.");
    }
    const existing = await getRecord("sync_queue", labId, jobId);
    if (!existing) throw new Error("Sync job not found.");

    return putRecord("sync_queue", labId, {
      ...existing,
      ...changes,
      id: jobId,
      lab_id: validLabId(labId)
    });
  }

  globalThis.ACDOfflineDB = Object.freeze({
    open: openDB,
    putRecord,
    getRecords,
    replaceRecords,
    getRecord,
    deleteRecord,
    enqueueSyncJob,
    getPendingSyncJobs,
    updateSyncJob
  });
})();
