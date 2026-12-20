import type { AuthApi, DashboardFirebaseDataApi } from './dashboard';

/**
 * 라이브 바닐라 앱의 공통 스크립트가 `window` 에 붙이는 전역.
 *
 *  - `assets/firebase-auth.js`  → `window.DashFirebaseAuth` (이름 변경 전 호환을 위해 `PickleFirebaseAuth` 도 허용)
 *  - `assets/firebase-data-cache.js` → `window.DashFirebaseData` · `window.FirebaseDataCache`
 */
declare global {
  interface Window {
    DashFirebaseAuth?: AuthApi;
    PickleFirebaseAuth?: AuthApi;
    DashFirebaseData?: DashboardFirebaseDataApi;
    FirebaseDataCache?: DashboardFirebaseDataApi;
  }
}

export {};
