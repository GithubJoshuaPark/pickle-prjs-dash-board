/**
 * Firebase 공개 웹 클라이언트 설정 (프로젝트 `joshua-24f46` · "Joshua")
 *
 *  `assets/firebase-auth.js` · `assets/firebase-data-cache.js` 와 같은 공개 웹 설정 값이다.
 *  비밀키·서비스 계정·토큰은 여기에 없다(누구나 볼 수 있는 클라이언트 식별자만).
 */

export const FIREBASE_CONFIG: Record<string, string> = {
  apiKey: 'AIzaSyDdO7K7GsU9Z9BIJSgePHC6cvtFaqonKEs',
  authDomain: 'joshua-24f46.firebaseapp.com',
  projectId: 'joshua-24f46',
  storageBucket: 'joshua-24f46.firebasestorage.app',
  messagingSenderId: '149798099677',
  appId: '1:149798099677:web:46bf3e9cf7bcf01778d934',
};

export const FIREBASE_SDK_VERSION = '11.10.0';
export const FIREBASE_CDN = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}/`;

/** Firestore REST v1 — `dashboard/current` 공개 읽기 · `user_profile/{uid}` 본인 읽기 */
export const FIRESTORE_REST_BASE = `https://firestore.googleapis.com/v1/projects/${FIREBASE_CONFIG.projectId}/databases/(default)/documents`;

/** RTDB — `/i18n/{projectId}` 공개 읽기 전용 */
export const RTDB_BASE = `https://${FIREBASE_CONFIG.projectId}-default-rtdb.asia-southeast1.firebasedatabase.app`;
export const RTDB_I18N_BASE = `${RTDB_BASE}/i18n`;

/** Cloud Functions (2nd Gen) HTTPS Callable — 리전 asia-northeast3 · 관리자 사용자 관리(listUsersByAdmin · deleteUserAccountByAdmin) */
export const CLOUD_FUNCTIONS_REGION = 'asia-northeast3';
export const CLOUD_FUNCTIONS_BASE = `https://${CLOUD_FUNCTIONS_REGION}-${FIREBASE_CONFIG.projectId}.cloudfunctions.net`;

export const DASHBOARD_PROJECT_ID = 'pickle-prjs-dash-board';
export const DASHBOARD_I18N_RTDB_BASE = `${RTDB_I18N_BASE}/${DASHBOARD_PROJECT_ID}`;
