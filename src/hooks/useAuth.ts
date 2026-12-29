import { useCallback, useEffect, useRef, useState } from 'react';
import { FIREBASE_CDN, FIREBASE_CONFIG, FIRESTORE_REST_BASE } from '../config/firebase';
import type { AuthApi, AuthResult, AuthState, AuthUser, UserProfile } from '../types/dashboard';

/**
 * Firebase Auth + `user_profile/{uid}` 훅 (Step 2)
 *
 *  라이브 `assets/firebase-auth.js` 가 `window.DashFirebaseAuth` 로 노출하는 API 와 호환된다.
 *  (같은 스크립트의 옛 전역 이름 `PickleFirebaseAuth` 도 함께 인식한다.)
 *
 *    - 상태 : ready · status · user(roles·isAdmin 포함) · redirectOutcome
 *    - 로그인 : signInWithGoogle · signInWithEmail · signUpWithEmail · resendVerification · sendPasswordReset
 *    - 로그아웃 : signOut
 *    - 프로필 : 로그인 후 본인 `user_profile/{uid}` 를 Firestore REST 로 읽는다
 *               (규칙상 본인만 읽기 → Firebase Auth SDK 의 ID 토큰을 Bearer 로 붙임.
 *                토큰/문서를 못 읽으면 script 가 내려 준 settled user 로 최소 프로필을 유지)
 *    - 오류 : authError = { code, messageKey, source } — messageKey 는 i18n 키(authErr* / toast*)
 */

const PROFILE_COLLECTION = 'user_profile';
const AUTH_SCRIPT_ID = 'pickle-dash-firebase-auth';
const AUTH_SCRIPT_TIMEOUT_MS = 8000;

export type AuthActionSource =
  | 'init'
  | 'signInWithGoogle'
  | 'signInWithEmail'
  | 'signUpWithEmail'
  | 'resendVerification'
  | 'sendPasswordReset'
  | 'signOut';

export interface AuthErrorState {
  code: string;
  /** `data/pickle-prjs-dash-board_i18n.json` 의 authErr… · toast… 키 */
  messageKey: string;
  source: AuthActionSource;
}

export interface UseAuthResult {
  ready: boolean;
  status: string;
  user: AuthUser | null;
  isSignedIn: boolean;
  isAdmin: boolean;
  profile: UserProfile | null;
  profileStatus: string;
  authError: AuthErrorState | null;
  apiAvailable: boolean;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<AuthResult>;
  signInWithEmail: (email: string, password: string) => Promise<AuthResult>;
  signUpWithEmail: (email: string, password: string) => Promise<AuthResult>;
  resendVerification: (email: string, password: string) => Promise<AuthResult>;
  sendPasswordReset: (email: string) => Promise<AuthResult>;
  signOut: () => Promise<AuthResult>;
}

/* ───────────────────────────── 스크립트 로드 ───────────────────────────── */

function resolveAuthApi(): AuthApi | null {
  return window.DashFirebaseAuth ?? window.PickleFirebaseAuth ?? null;
}

let authScriptPromise: Promise<AuthApi | null> | null = null;

function loadAuthScript(): Promise<AuthApi | null> {
  const existingApi = resolveAuthApi();
  if (existingApi) return Promise.resolve(existingApi);
  if (typeof document === 'undefined') return Promise.resolve(null);

  return new Promise<AuthApi | null>((resolve) => {
    const existing = document.getElementById(AUTH_SCRIPT_ID) as HTMLScriptElement | null;
    let settled = false;
    const finish = (api: AuthApi | null) => {
      if (settled) return;
      settled = true;
      resolve(api);
    };
    const script = existing ?? document.createElement('script');
    script.addEventListener('load', () => finish(resolveAuthApi()));
    script.addEventListener('error', () => finish(null));
    if (!existing) {
      script.id = AUTH_SCRIPT_ID;
      // Vite 개발 서버는 루트 자산 JS 를 ESM 으로 변환해 내려 주므로 module 로 불러야 한다.
      // 라이브 정적 서버(GitHub Pages)에서는 IIFE 그대로 실행돼 window.DashFirebaseAuth 가 붙는다.
      script.type = 'module';
      script.src = `${import.meta.env.BASE_URL}assets/firebase-auth.js`;
      script.async = true;
      document.head.appendChild(script);
    }
    window.setTimeout(() => finish(resolveAuthApi()), AUTH_SCRIPT_TIMEOUT_MS);
  });
}

function getAuthApi(): Promise<AuthApi | null> {
  const existing = resolveAuthApi();
  if (existing) return Promise.resolve(existing);
  if (!authScriptPromise) {
    authScriptPromise = loadAuthScript().then((api) => {
      if (!api) authScriptPromise = null; // 실패 시 다음 호출에서 재시도
      return api;
    });
  }
  return authScriptPromise;
}

/* ───────────────────────────── user_profile/{uid} ───────────────────────────── */

interface FirebaseAppModule {
  getApps?: () => unknown[];
  getApp?: () => unknown;
  initializeApp: (config: Record<string, string>) => unknown;
}

interface FirebaseAuthSdkUser {
  getIdToken: (forceRefresh?: boolean) => Promise<string>;
}

interface FirebaseAuthModule {
  getAuth: (app: unknown) => { currentUser: FirebaseAuthSdkUser | null };
}

interface FirestoreRestValue {
  stringValue?: string;
  timestampValue?: string;
  booleanValue?: boolean;
  arrayValue?: { values?: FirestoreRestValue[] };
}

function minimalProfile(user: AuthUser): UserProfile {
  return {
    uid: user.uid,
    email: user.email,
    roles: [...user.roles],
    isEmailVerified: user.emailVerified,
    joinedDt: null,
    latestLoginDt: null,
    updatedAt: null,
    source: 'auth',
  };
}

function restString(value: FirestoreRestValue | undefined): string | null {
  if (!value) return null;
  if (typeof value.stringValue === 'string') return value.stringValue;
  if (typeof value.timestampValue === 'string') return value.timestampValue;
  return null;
}

function parseProfile(uid: string, fields: Record<string, FirestoreRestValue> | undefined): UserProfile | null {
  if (!fields) return null;
  const email = restString(fields.email);
  if (email === null) return null;
  const roles = (fields.roles?.arrayValue?.values ?? [])
    .map((value) => value.stringValue)
    .filter((value): value is string => typeof value === 'string');
  return {
    uid,
    email,
    roles,
    isEmailVerified: fields.isEmailVerified?.booleanValue === true,
    joinedDt: restString(fields.joinedDt),
    latestLoginDt: restString(fields.latestLoginDt),
    updatedAt: restString(fields.updatedAt),
    source: 'firestore',
  };
}

/** 이미 초기화된 같은 Firebase 앱 인스턴스에서 현재 사용자의 ID 토큰을 가져온다. (관리자 Callable 호출에서도 재사용) */
export async function getFirebaseIdToken(): Promise<string | null> {
  try {
    const appMod = (await import(/* @vite-ignore */ `${FIREBASE_CDN}firebase-app.js`)) as FirebaseAppModule;
    const authMod = (await import(/* @vite-ignore */ `${FIREBASE_CDN}firebase-auth.js`)) as FirebaseAuthModule;
    const app =
      appMod.getApps && appMod.getApps().length > 0 && appMod.getApp
        ? appMod.getApp()
        : appMod.initializeApp(FIREBASE_CONFIG);
    const currentUser = authMod.getAuth(app).currentUser;
    if (!currentUser) return null;
    return await currentUser.getIdToken();
  } catch {
    return null;
  }
}

async function fetchUserProfile(user: AuthUser): Promise<UserProfile> {
  const fallback = minimalProfile(user);
  try {
    const token = await getFirebaseIdToken();
    if (!token) return fallback;
    const res = await fetch(
      `${FIRESTORE_REST_BASE}/${PROFILE_COLLECTION}/${encodeURIComponent(user.uid)}?key=${FIREBASE_CONFIG.apiKey}`,
      { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' },
    );
    if (!res.ok) return fallback;
    const doc = (await res.json()) as { fields?: Record<string, FirestoreRestValue> };
    return parseProfile(user.uid, doc.fields) ?? fallback;
  } catch {
    return fallback;
  }
}

/* ───────────────────────────── 오류 → i18n 키 ───────────────────────────── */

const AUTH_ERROR_KEYS: Record<string, string> = {
  'auth/invalid-email': 'authErrInvalidEmail',
  'auth/missing-email': 'authErrInvalidEmail',
  'auth/email-already-in-use': 'authErrAlreadyInUse',
  'auth/weak-password': 'authErrWeakPw',
  'auth/wrong-password': 'authErrCredential',
  'auth/user-not-found': 'authErrCredential',
  'auth/invalid-credential': 'authErrCredential',
  'auth/invalid-login-credentials': 'authErrCredential',
  'auth/too-many-requests': 'authErrTooMany',
  'auth/network-request-failed': 'authErrNetwork',
  offline: 'authErrNetwork',
  unavailable: 'authErrNetwork',
  'auth/operation-not-allowed': 'authErrNotAllowed',
  'auth/admin-restricted-operation': 'authErrNotAllowed',
  'auth/operation-not-supported-in-this-environment': 'authErrNotAllowed',
  'auth/user-disabled': 'authErrDisabled',
  'auth/missing-password': 'authErrPwRequired',
  'auth/email-not-verified': 'toastEmailVerifyNeeded',
  'auth/mail-send-failed': 'authErrMailFailed',
  'auth/mail_failed': 'authErrMailFailed',
  'auth/popup-closed-by-user': 'toastAuthCancelled',
  'auth/cancelled-popup-request': 'toastAuthCancelled',
  'auth/user-cancelled': 'toastAuthCancelled',
  'auth/popup-timeout': 'toastAuthCancelled',
  cancelled: 'toastAuthCancelled',
  'auth/popup-blocked': 'toastRedirecting',
  'auth/sdk-unavailable': 'authErrNotReady',
};

/** 라이브 `dashboard-app.js` 의 authErrorText 와 같은 매핑 */
export function authErrorKey(code: string | null | undefined): string {
  const value = String(code ?? '');
  if (!value) return 'authErrGeneric';
  const mapped = AUTH_ERROR_KEYS[value];
  if (mapped) return mapped;
  if (value.includes('permission-denied')) return 'authErrNotAllowed';
  if (value.includes('network')) return 'authErrNetwork';
  return 'authErrGeneric';
}

/* ───────────────────────────── 훅 ───────────────────────────── */

const IDLE_AUTH_STATE: AuthState = { ready: false, status: 'idle', user: null, redirectOutcome: null };

function failedResult(code: string): AuthResult {
  return { ok: false, status: 'error', code };
}

export function useAuth(): UseAuthResult {
  const [authState, setAuthState] = useState<AuthState>(IDLE_AUTH_STATE);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authError, setAuthError] = useState<AuthErrorState | null>(null);
  const [apiAvailable, setApiAvailable] = useState<boolean>(() => resolveAuthApi() !== null);
  const apiRef = useRef<AuthApi | null>(resolveAuthApi());
  const profileUidRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | null = null;

    getAuthApi()
      .then((api) => {
        if (cancelled) return;
        if (!api) {
          setApiAvailable(false);
          setAuthState({ ready: false, status: 'error', user: null, redirectOutcome: null });
          setAuthError({
            code: 'auth/sdk-unavailable',
            messageKey: authErrorKey('auth/sdk-unavailable'),
            source: 'init',
          });
          return;
        }
        apiRef.current = api;
        setApiAvailable(true);
        unsubscribe = api.onAuthChange((next) => {
          if (cancelled) return;
          setAuthState(next);
          const nextUser = next.user;
          if (!nextUser) {
            profileUidRef.current = null;
            setProfile(null);
            return;
          }
          if (profileUidRef.current === nextUser.uid) return;
          profileUidRef.current = nextUser.uid;
          setProfile(minimalProfile(nextUser));
          void fetchUserProfile(nextUser).then((loaded) => {
            if (!cancelled && profileUidRef.current === nextUser.uid) setProfile(loaded);
          });
        });
        void api.init();
      })
      .catch(() => {
        if (cancelled) return;
        setApiAvailable(false);
        setAuthState({ ready: false, status: 'error', user: null, redirectOutcome: null });
        setAuthError({
          code: 'auth/sdk-unavailable',
          messageKey: authErrorKey('auth/sdk-unavailable'),
          source: 'init',
        });
      });

    return () => {
      cancelled = true;
      if (unsubscribe) unsubscribe();
    };
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const runAction = useCallback(
    async (source: AuthActionSource, run: (api: AuthApi) => Promise<AuthResult>): Promise<AuthResult> => {
      const api = apiRef.current ?? (await getAuthApi());
      if (!api) {
        const result = failedResult('auth/sdk-unavailable');
        const code = result.code ?? 'auth/sdk-unavailable';
        setAuthError({ code, messageKey: authErrorKey(code), source });
        return result;
      }
      apiRef.current = api;
      setAuthError(null);
      let result: AuthResult;
      try {
        result = await run(api);
      } catch (error) {
        const code = error instanceof Error ? error.message : 'unknown';
        result = failedResult(code);
      }
      if (!result.ok) {
        const code = result.code ?? result.status ?? 'unknown';
        setAuthError({ code, messageKey: authErrorKey(code), source });
      }
      return result;
    },
    [],
  );

  const signInWithGoogle = useCallback(
    () => runAction('signInWithGoogle', (api) => api.signInWithGoogle()),
    [runAction],
  );
  const signInWithEmail = useCallback(
    (email: string, password: string) => runAction('signInWithEmail', (api) => api.signInWithEmail(email, password)),
    [runAction],
  );
  const signUpWithEmail = useCallback(
    (email: string, password: string) => runAction('signUpWithEmail', (api) => api.signUpWithEmail(email, password)),
    [runAction],
  );
  const resendVerification = useCallback(
    (email: string, password: string) =>
      runAction('resendVerification', (api) => api.resendVerification(email, password)),
    [runAction],
  );
  const sendPasswordReset = useCallback(
    (email: string) => runAction('sendPasswordReset', (api) => api.sendPasswordReset(email)),
    [runAction],
  );
  const signOut = useCallback(() => runAction('signOut', (api) => api.signOut()), [runAction]);

  const user = authState.user;
  return {
    ready: authState.ready,
    status: authState.status,
    user,
    isSignedIn: user !== null,
    isAdmin: user?.isAdmin === true,
    profile,
    profileStatus: user?.profileStatus ?? (profile ? profile.source : 'idle'),
    authError,
    apiAvailable,
    clearAuthError,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    resendVerification,
    sendPasswordReset,
    signOut,
  };
}
