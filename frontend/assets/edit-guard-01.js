'use strict';
/* Edit persistence guard: user ke saved edits reopen par reset na hon.
   localStorage ka mirror IndexedDB me rakhta hai; agar reopen par kuch
   keys gayab milen to wapas bhar kar ek baar reload kar deta hai.
   User khud edit kare to naya value hi mirror hota hai. */
(function () {
  var DB_NAME = 'edit-guard-db';
  var STORE = 'kv';
  var SNAP_KEY = '__edit_guard_snapshot__';
  var restoredFlag = '__edit_guard_restored__';

  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persist().catch(function () {});
  }

  function openDb() {
    return new Promise(function (resolve, reject) {
      var req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function () { req.result.createObjectStore(STORE); };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function idbGet(db, key) {
    return new Promise(function (resolve, reject) {
      var req = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function idbSet(db, key, value) {
    return new Promise(function (resolve, reject) {
      var tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(value, key);
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { reject(tx.error); };
    });
  }

  function snapshotLocal() {
    var out = {};
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!k || k === restoredFlag) continue;
        out[k] = localStorage.getItem(k);
      }
    } catch (e) { /* storage unavailable */ }
    return out;
  }

  var dbPromise = openDb().catch(function () { return null; });

  // 1) Reopen par gayab keys wapas bharo (sirf jo missing hain, maujood
  //    values ko kabhi overwrite nahi karte — user ka latest edit hi rahega).
  dbPromise.then(function (db) {
    if (!db) return;
    return idbGet(db, SNAP_KEY).then(function (snap) {
      if (!snap || typeof snap !== 'object') return;
      var restored = 0;
      Object.keys(snap).forEach(function (k) {
        try {
          if (localStorage.getItem(k) === null && snap[k] !== null) {
            localStorage.setItem(k, snap[k]);
            restored++;
          }
        } catch (e) { /* quota */ }
      });
      if (restored > 0 && !sessionStorage.getItem(restoredFlag)) {
        try { sessionStorage.setItem(restoredFlag, '1'); } catch (e) {}
        location.reload();
      }
    });
  }).catch(function () {});

  // 2) Mirror fresh rakho: har 5 second + page band/chhupne par.
  var lastJson = '';
  function mirror() {
    dbPromise.then(function (db) {
      if (!db) return;
      var snap = snapshotLocal();
      if (!Object.keys(snap).length) return;
      var json = JSON.stringify(snap);
      if (json === lastJson) return;
      lastJson = json;
      idbSet(db, SNAP_KEY, snap).catch(function () {});
    }).catch(function () {});
  }
  setInterval(mirror, 5000);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') mirror();
  });
  window.addEventListener('pagehide', mirror);
  window.addEventListener('beforeunload', mirror);
  setTimeout(mirror, 1500);
})();
