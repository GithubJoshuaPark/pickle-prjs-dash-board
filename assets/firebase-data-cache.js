/*!
 * DashFirebaseData — 《Pickle Projects Dashboard》 Firestore `dashboard/current` 읽기 클라이언트 (Step 3 · 2026-12-19)
 *
 *  Firestore 구조 (프로젝트 joshua-24f46):
 *    dashboard/current  { version, updatedAt, contentHash, syncedAt, itemCount:{projects,learning,tasks,timeline}, json: '<dashboard.json 전체 문자열>' }
 *
 *  읽기 횟수 절약:
 *    - localStorage 캐시(pickle-dash:data-cache-v1)의 metaKey == Firestore 문서 → getDoc 1회만 읽고 종료(status:'unchanged')
 *    - 첫 로딩/변경 시 → getDoc 1회 + payload 사용
 *    - 권한 거부·오프라인·미적재(status != 'ok') 시 index.html 이 `./data/dashboard.json` 정적 폴백을 사용한다.
 *
 *  Firestore JS SDK 는 필요할 때만 gstatic CDN ESM 을 동적 import() 한다(빌드 도구 없음).
 *  오류는 콘솔 에러 없이 status 로만 기록한다. 비밀키·토큰은 저장하지 않는다.
 */
(function (global) {
  'use strict';

  var FIREBASE_CONFIG = {
    apiKey: 'AIzaSyDdO7K7GsU9Z9BIJSgePHC6cvtFaqonKEs',
    authDomain: 'joshua-24f46.firebaseapp.com',
    projectId: 'joshua-24f46',
    storageBucket: 'joshua-24f46.firebasestorage.app',
    messagingSenderId: '149798099677',
    appId: '1:149798099677:web:46bf3e9cf7bcf01778d934'
  };
  var FIREBASE_SDK_VERSION = '11.10.0';
  var FIREBASE_CDN = 'https://www.gstatic.com/firebasejs/' + FIREBASE_SDK_VERSION + '/';
  var COLLECTION = 'dashboard';
  var DOC_ID = 'current';
  var FS_TIMEOUT_MS = 9000;

  var ctxPromise = null;
  var status = 'idle';
  var lastReads = 0;

  function classify(err) {
    var code = String((err && err.code) || '');
    if (code.indexOf('permission-denied') >= 0) return 'permission-denied';
    if (code.indexOf('unavailable') >= 0) return 'unavailable';
    if (code.indexOf('failed-precondition') >= 0) return 'failed-precondition';
    if (code === 'timeout') return 'timeout';
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline';
    return 'error';
  }

  function withTimeout(promise, ms, label) {
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(function () {
        var e = new Error('timeout: ' + (label || 'firestore'));
        e.code = 'timeout';
        reject(e);
      }, ms);
      Promise.resolve(promise).then(function (v) {
        clearTimeout(timer);
        resolve(v);
      }, function (e) {
        clearTimeout(timer);
        reject(e);
      });
    });
  }

  function getCtx() {
    if (ctxPromise) return ctxPromise;
    ctxPromise = (async function () {
      var appMod = await import(FIREBASE_CDN + 'firebase-app.js');
      var fsMod = await import(FIREBASE_CDN + 'firebase-firestore.js');
      var app = appMod.getApps && appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(FIREBASE_CONFIG);
      return { db: fsMod.getFirestore(app), fs: fsMod };
    })().catch(function (e) {
      ctxPromise = null;
      throw e;
    });
    return ctxPromise;
  }

  function metaKeyOf(m) {
    if (!m) return '';
    return [m.version == null ? '' : m.version, m.updatedAt || '', m.contentHash || ''].join('|');
  }

  /**
   * Firestore `dashboard/current` 문서를 읽는다.
   * @param {{cachedMetaKey?: string}} opts
   * @returns {Promise<{status:string, metaKey?:string, version?:number, updatedAt?:string|null, contentHash?:string|null, syncedAt?:string|null, data?:object, reads?:number}>}
   */
  async function loadDashboard(opts) {
    opts = opts || {};
    lastReads = 0;
    try {
      status = 'loading';
      var ctx = await withTimeout(getCtx(), FS_TIMEOUT_MS, 'sdk');
      var snap = await withTimeout(ctx.fs.getDoc(ctx.fs.doc(ctx.db, COLLECTION, DOC_ID)), FS_TIMEOUT_MS, 'dashboard');
      lastReads++;
      if (!snap.exists()) {
        status = 'missing';
        return { status: 'missing', reads: lastReads };
      }
      var m = snap.data() || {};
      var metaKey = metaKeyOf(m);
      if (opts.cachedMetaKey && opts.cachedMetaKey === metaKey) {
        status = 'unchanged';
        return { status: 'unchanged', metaKey: metaKey, reads: lastReads };
      }
      var data = null;
      try {
        data = m.json ? JSON.parse(m.json) : null;
      } catch (_) {
        data = null;
      }
      if (!data || !Array.isArray(data.projects)) {
        status = 'empty';
        return { status: 'empty', metaKey: metaKey, reads: lastReads };
      }
      status = 'ok';
      return {
        status: 'ok',
        metaKey: metaKey,
        version: m.version || data.version || 1,
        updatedAt: (data.meta && data.meta.updatedAt) || m.updatedAt || null,
        contentHash: m.contentHash || null,
        syncedAt: m.syncedAt || null,
        itemCount: m.itemCount || null,
        data: data,
        reads: lastReads
      };
    } catch (err) {
      status = classify(err);
      return { status: status, reads: lastReads };
    }
  }

  function summary() {
    return { status: status, reads: lastReads };
  }

  global.DashFirebaseData = {
    FIREBASE_CONFIG: FIREBASE_CONFIG,
    COLLECTION: COLLECTION,
    DOC_ID: DOC_ID,
    loadDashboard: loadDashboard,
    metaKeyOf: metaKeyOf,
    summary: summary
  };
  global.FirebaseDataCache = global.DashFirebaseData;
})(window);
