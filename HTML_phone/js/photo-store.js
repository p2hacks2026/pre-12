(function (global) {
  "use strict";

  const DATABASE_NAME = "pre12-photo-pairs";
  const DATABASE_VERSION = 1;
  const STORE_NAME = "photos";

  function openDatabase() {
    return new Promise(function (resolve, reject) {
      if (!global.indexedDB) {
        reject(new Error("IndexedDB is not available."));
        return;
      }

      let request;
      try {
        request = global.indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
      } catch (error) {
        reject(error);
        return;
      }

      request.onupgradeneeded = function () {
        const database = request.result;
        if (!database.objectStoreNames.contains(STORE_NAME)) {
          database.createObjectStore(STORE_NAME, { keyPath: "id" });
        }
      };
      request.onsuccess = function () {
        resolve(request.result);
      };
      request.onerror = function () {
        reject(request.error || new Error("Could not open the photo database."));
      };
      request.onblocked = function () {
        reject(new Error("The photo database upgrade is blocked."));
      };
    });
  }

  function createId() {
    const suffix = global.crypto && typeof global.crypto.randomUUID === "function"
      ? global.crypto.randomUUID()
      : Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
    return String(Date.now()).padStart(13, "0") + "-" + suffix;
  }

  function transact(mode, makeRequest) {
    return openDatabase().then(function (database) {
      return new Promise(function (resolve, reject) {
        let transaction;
        let request;
        let result;
        let settled = false;

        function fail(error) {
          if (settled) return;
          settled = true;
          database.close();
          reject(error || new Error("The photo database request failed."));
        }

        try {
          transaction = database.transaction(STORE_NAME, mode);
          request = makeRequest(transaction.objectStore(STORE_NAME));
        } catch (error) {
          fail(error);
          return;
        }

        if (request) {
          request.onsuccess = function () {
            result = request.result;
          };
          request.onerror = function () {
            fail(request.error);
          };
        }
        transaction.oncomplete = function () {
          if (settled) return;
          settled = true;
          database.close();
          resolve(result);
        };
        transaction.onerror = function () {
          fail(transaction.error);
        };
        transaction.onabort = function () {
          fail(transaction.error);
        };
      });
    });
  }

  function savePair(images) {
    const record = {
      id: createId(),
      cutoutImage: images.cutoutImage,
      originalImage: images.originalImage,
    };
    return transact("readwrite", function (store) {
      return store.add(record);
    }).then(function () {
      return record;
    });
  }

  function getAll() {
    return transact("readonly", function (store) {
      return store.getAll();
    }).then(function (records) {
      return (records || []).sort(function (a, b) {
        return String(a.id).localeCompare(String(b.id));
      });
    });
  }

  function getById(id) {
    return transact("readonly", function (store) {
      return store.get(id);
    }).then(function (record) {
      return record || null;
    });
  }

  function deleteById(id) {
    return transact("readwrite", function (store) {
      return store.delete(id);
    });
  }

  global.PhotoStore = {
    savePair: savePair,
    getAll: getAll,
    getById: getById,
    deleteById: deleteById,
  };
})(window);
