'use strict';

/**
 * Pickle Projects Dashboard — Firebase Functions (2nd Gen · Admin 가드)
 *
 * 프로젝트: joshua-24f46 · 리전: asia-northeast3
 * Admin 판별은 ID 토큰의 Custom Claim `admin: true` 만 본다(이메일 하드코딩 없음 · 이메일 인증 완료 포함).
 * 소스에는 개인 이메일을 두지 않으며, 최초 1회 부트스트랩이 필요할 때만
 * Cloud Functions 환경변수 `ADMIN_EMAIL` 을 설정해 syncAdminClaim 이 그 이메일 본인을 허용하게 한다.
 *
 * 내보낸 Callable 함수:
 *   - adminHealth      : Admin 인증 상태·claim·서버 시각 반환 (requireAdmin 가드)
 *   - syncAdminClaim   : admin claim 보유자(또는 ADMIN_EMAIL 환경변수 대상)가 호출하면 admin·roles claim 보장
 *
 * 배포(로컬 맥에서 Firebase CLI 로그인 후):
 *   firebase deploy --only functions --project joshua-24f46
 *
 * 클라이언트 호출 예 (Firebase JS SDK v10 modular, 토큰 갱신 후):
 *   const fn = httpsCallable(getFunctions(app, 'asia-northeast3'), 'adminHealth');
 *   const { data } = await fn();
 */

const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { setGlobalOptions } = require('firebase-functions/v2');
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');

initializeApp();

const REGION = 'asia-northeast3';
const ADMIN_CLAIMS = Object.freeze({ admin: true, roles: ['user', 'admin'] });

// GitHub Pages 라이브 + 로컬 개발 origin 만 허용한다.
const CORS_ORIGINS = [
  'https://githubjoshuapark.github.io',
  /^https?:\/\/localhost(:\d+)?$/,
  /^http:\/\/127\.0\.0\.1(:\d+)?$/,
];

setGlobalOptions({ region: REGION, maxInstances: 10 });

/** 환경변수 ADMIN_EMAIL(선택) — 최초 부트스트랩 대상 이메일. 소스에 하드코딩하지 않는다. */
function bootstrapAdminEmail() {
  return String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
}

/**
 * Admin 전용 가드.
 * request.auth != null · email_verified === true · admin === true (Custom Claim) 만 검증하고,
 * 실패하면 HttpsError('permission-denied') 를 던진다.
 * 통과 시 호출자 요약({ uid, email, emailVerified, admin, roles })을 반환한다.
 */
function requireAdmin(request) {
  if (!request || !request.auth) {
    throw new HttpsError('permission-denied', 'Admin 권한이 필요합니다. (로그인 필요)');
  }
  const token = request.auth.token || {};
  if (token.email_verified !== true) {
    throw new HttpsError('permission-denied', 'Admin 권한이 필요합니다. (이메일 인증 필요)');
  }
  if (token.admin !== true) {
    throw new HttpsError('permission-denied', 'Admin 권한이 필요합니다.');
  }
  return {
    uid: request.auth.uid,
    email: token.email || '',
    emailVerified: true,
    admin: true,
    roles: Array.isArray(token.roles) ? token.roles.slice() : [],
  };
}

/**
 * syncAdminClaim 호출 가드.
 *  ① 이미 admin claim 이 있는 호출자(requireAdmin 과 동일 조건)  또는
 *  ② 환경변수 ADMIN_EMAIL 이 설정된 경우 그 이메일과 일치하는 이메일 인증 호출자(최초 1회 부트스트랩)
 * 둘 다 아니면 permission-denied.
 */
function requireSyncAdminCaller(request) {
  if (!request || !request.auth) {
    throw new HttpsError('permission-denied', 'Admin 권한이 필요합니다. (로그인 필요)');
  }
  const token = request.auth.token || {};
  if (token.email_verified !== true) {
    throw new HttpsError('permission-denied', 'Admin 권한이 필요합니다. (이메일 인증 필요)');
  }
  const bootstrapEmail = bootstrapAdminEmail();
  const callerEmail = String(token.email || '').trim().toLowerCase();
  const bootstrapAllowed = !!bootstrapEmail && callerEmail === bootstrapEmail;
  if (token.admin !== true && !bootstrapAllowed) {
    throw new HttpsError('permission-denied', 'Admin 권한이 필요합니다.');
  }
  return {
    uid: request.auth.uid,
    email: token.email || '',
    emailVerified: true,
    admin: token.admin === true,
    roles: Array.isArray(token.roles) ? token.roles.slice() : [],
  };
}

/** Admin 인증 상태·claim·서버 시각 반환 */
const adminHealth = onCall({ region: REGION, cors: CORS_ORIGINS }, (request) => {
  const admin = requireAdmin(request);
  return {
    ok: true,
    admin,
    claim: { admin: admin.admin, roles: admin.roles },
    region: REGION,
    serverTime: new Date().toISOString(),
  };
});

/** Admin 호출 시 { admin: true, roles: ['user', 'admin'] } custom claim 보장 */
const syncAdminClaim = onCall({ region: REGION, cors: CORS_ORIGINS }, async (request) => {
  const caller = requireSyncAdminCaller(request);
  const auth = getAuth();
  const user = await auth.getUser(caller.uid);
  const existing = (user && user.customClaims) || {};
  const existingRoles = Array.isArray(existing.roles) ? existing.roles.map(String) : [];
  const mergedRoles = Array.from(new Set([...existingRoles, ...ADMIN_CLAIMS.roles]));
  const claims = Object.assign({}, existing, { admin: ADMIN_CLAIMS.admin, roles: mergedRoles });
  const already =
    existing.admin === ADMIN_CLAIMS.admin &&
    ADMIN_CLAIMS.roles.every((role) => existingRoles.includes(role));

  if (!already) {
    await auth.setCustomUserClaims(caller.uid, claims);
  }
  const updated = await auth.getUser(caller.uid);
  const after = (updated && updated.customClaims) || {};
  const verified = after.admin === true && Array.isArray(after.roles) && after.roles.includes('admin');

  return {
    ok: verified,
    uid: caller.uid,
    email: caller.email,
    changed: !already,
    verified,
    claims: after,
    note: verified
      ? already
        ? '이미 admin claim 이 설정되어 있습니다. 클라이언트 토큰을 갱신하면 즉시 반영됩니다.'
        : 'admin claim 설정 완료. 클라이언트에서 getIdToken(true) 로 토큰을 갱신하세요.'
      : 'admin claim 반영 확인 실패',
  };
});

exports.adminHealth = adminHealth;
exports.syncAdminClaim = syncAdminClaim;

// 로컬 단위 테스트용(열거되지 않아 Firebase CLI 가 함수로 배포하지 않는다).
Object.defineProperty(exports, '__test', {
  value: Object.freeze({
    requireAdmin,
    requireSyncAdminCaller,
    bootstrapAdminEmail,
    ADMIN_CLAIMS,
    REGION,
    CORS_ORIGINS,
    adminHealth,
    syncAdminClaim,
  }),
  enumerable: false,
});
