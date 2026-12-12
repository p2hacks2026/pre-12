(function (global) {
  "use strict";

  const DATABASE_NAME = "pre12-photo-pairs";
  const DATABASE_VERSION = 1;
  const STORE_NAME = "photos";
  const MAX_TOWN_PHOTOS = 20;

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

  function createId(timestamp) {
    const suffix = global.crypto && typeof global.crypto.randomUUID === "function"
      ? global.crypto.randomUUID()
      : Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
    return String(timestamp || Date.now()).padStart(13, "0") + "-" + suffix;
  }

  function formatJapaneseDate(date) {
    return date.getFullYear() + "年" + (date.getMonth() + 1) + "月" + date.getDate() + "日";
  }

  function getDateFromId(id) {
    const timestamp = Number(String(id).split("-")[0]);
    const date = Number.isFinite(timestamp) && timestamp > 0 ? new Date(timestamp) : new Date();
    return formatJapaneseDate(date);
  }

  function runTransaction(mode, operation) {
    return openDatabase().then(function (database) {
      return new Promise(function (resolve, reject) {
        let transaction;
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
          operation(transaction.objectStore(STORE_NAME), function (value) {
            result = value;
          });
        } catch (error) {
          if (transaction) {
            try {
              transaction.abort();
            } catch (abortError) {
              // The transaction may already have completed.
            }
          }
          fail(error);
        }
      });
    });
  }

  function savePair(images) {
    const createdAt = new Date();
    const record = {
      id: createId(createdAt.getTime()),
      cutoutImage: images.cutoutImage,
      originalImage: images.originalImage,
      name: typeof images.name === "string" ? images.name : "",
      birthday: images.birthday || formatJapaneseDate(createdAt),
      inTown: false,
    };
    return runTransaction("readwrite", function (store, setResult) {
      const request = store.add(record);
      request.onsuccess = function () {
        setResult(record);
      };
    });
  }

  function getAll() {
    return runTransaction("readonly", function (store, setResult) {
      const request = store.getAll();
      request.onsuccess = function () {
        const records = request.result || [];
        records.sort(function (a, b) {
          return String(a.id).localeCompare(String(b.id));
        });
        setResult(records);
      };
    }).then(function (records) {
      return records || [];
    });
  }

  function getById(id) {
    return runTransaction("readwrite", function (store, setResult) {
      const request = store.get(id);
      request.onsuccess = function () {
        const record = request.result || null;
        if (!record) {
          setResult(null);
          return;
        }

        let needsUpdate = false;
        if (typeof record.name !== "string") {
          record.name = "";
          needsUpdate = true;
        }
        if (typeof record.birthday !== "string" || !record.birthday) {
          record.birthday = getDateFromId(record.id);
          needsUpdate = true;
        }
        if (typeof record.inTown !== "boolean") {
          record.inTown = false;
          needsUpdate = true;
        }
        if (needsUpdate) {
          const updateRequest = store.put(record);
          updateRequest.onsuccess = function () {
            setResult(record);
          };
        } else {
          setResult(record);
        }
      };
    });
  }

  function updateName(id, name) {
    return runTransaction("readwrite", function (store, setResult) {
      const request = store.get(id);
      request.onsuccess = function () {
        const record = request.result || null;
        if (!record) {
          setResult(null);
          return;
        }
        record.name = String(name);
        if (typeof record.birthday !== "string" || !record.birthday) {
          record.birthday = getDateFromId(record.id);
        }
        const updateRequest = store.put(record);
        updateRequest.onsuccess = function () {
          setResult(record);
        };
      };
    }).then(function (record) {
      if (!record) throw new Error("The saved photo was not found.");
      return record;
    });
  }

  function markShared(id, sharedPaths) {
    return runTransaction("readwrite", function (store, setResult) {
      const request = store.get(id);
      request.onsuccess = function () {
        const record = request.result || null;
        if (!record) {
          setResult(null);
          return;
        }
        record.shared = true;
        record.sharedAt = record.sharedAt || new Date().toISOString();
        if (sharedPaths && sharedPaths.objectPath) {
          record.sharedObjectPath = sharedPaths.objectPath;
          record.sharedOriginalObjectPath = sharedPaths.originalObjectPath || "";
        }
        const updateRequest = store.put(record);
        updateRequest.onsuccess = function () { setResult(record); };
      };
    }).then(function (record) {
      if (!record) throw new Error("The saved photo was not found.");
      return record;
    });
  }

  function markUnshared(id) {
    return runTransaction("readwrite", function (store, setResult) {
      const request = store.get(id);
      request.onsuccess = function () {
        const record = request.result || null;
        if (!record) {
          setResult(null);
          return;
        }
        record.shared = false;
        delete record.sharedAt;
        delete record.sharedObjectPath;
        delete record.sharedOriginalObjectPath;
        const updateRequest = store.put(record);
        updateRequest.onsuccess = function () { setResult(record); };
      };
    }).then(function (record) {
      if (!record) throw new Error("The saved photo was not found.");
      return record;
    });
  }

  function deleteById(id) {
    return runTransaction("readwrite", function (store, setResult) {
      store.delete(id);
      setResult(true);
    });
  }

  function getTownPhotos() {
    return runTransaction("readwrite", function (store, setResult) {
      const request = store.getAll();
      request.onsuccess = function () {
        const records = (request.result || []).filter(function (record) {
          return record.inTown === true;
        });
        records.sort(function (a, b) {
          return String(a.id).localeCompare(String(b.id));
        });

        const visibleRecords = records.slice(0, MAX_TOWN_PHOTOS);
        records.slice(MAX_TOWN_PHOTOS).forEach(function (record) {
          record.inTown = false;
          store.put(record);
        });
        setResult(visibleRecords);
      };
    }).then(function (records) {
      return records || [];
    });
  }

  function getTownCount() {
    return getTownPhotos().then(function (records) {
      return records.length;
    });
  }

  function setInTown(id, shouldBeInTown) {
    return runTransaction("readwrite", function (store, setResult) {
      const request = store.getAll();
      request.onsuccess = function () {
        const records = request.result || [];
        const record = records.find(function (item) {
          return item.id === id;
        });
        const townCount = records.filter(function (item) {
          return item.inTown === true;
        }).length;

        if (!record) {
          setResult({ record: null, count: townCount, limitReached: false });
          return;
        }

        const wasInTown = record.inTown === true;
        const nextState = Boolean(shouldBeInTown);
        if (nextState && !wasInTown && townCount >= MAX_TOWN_PHOTOS) {
          setResult({ record: record, count: townCount, limitReached: true });
          return;
        }

        record.inTown = nextState;
        const updateRequest = store.put(record);
        updateRequest.onsuccess = function () {
          const countChange = nextState && !wasInTown ? 1 : (!nextState && wasInTown ? -1 : 0);
          setResult({
            record: record,
            count: townCount + countChange,
            limitReached: false,
          });
        };
      };
    }).then(function (result) {
      if (!result || !result.record) {
        throw new Error("The saved photo was not found.");
      }
      return result;
    });
  }

  global.PhotoStore = {
    savePair: savePair,
    getAll: getAll,
    getById: getById,
    updateName: updateName,
    markShared: markShared,
    markUnshared: markUnshared,
    deleteById: deleteById,
    getTownPhotos: getTownPhotos,
    getTownCount: getTownCount,
    setInTown: setInTown,
    maxTownPhotos: MAX_TOWN_PHOTOS,
  };
})(window);
