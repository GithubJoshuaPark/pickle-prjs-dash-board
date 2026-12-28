'use strict';

/**
 * Pickle Projects Dashboard — Firebase Functions (2nd Gen · Admin 가드 + 《세 줄 일기》 글 사진)
 *
 * 프로젝트: joshua-24f46 · 리전: asia-northeast3
 * Admin 판별은 ID 토큰의 Custom Claim `admin: true` 만 본다(이메일 하드코딩 없음 · 이메일 인증 완료 포함).
 * 소스에는 개인 이메일을 두지 않으며, 최초 1회 부트스트랩이 필요할 때만
 * Cloud Functions 환경변수 `ADMIN_EMAIL` 을 설정해 syncAdminClaim 이 그 이메일 본인을 허용하게 한다.
 *
 * 내보낸 Callable 함수:
 *   - adminHealth       : Admin 인증 상태·claim·서버 시각 반환 (requireAdmin 가드)
 *   - syncAdminClaim    : admin claim 보유자(또는 ADMIN_EMAIL 환경변수 대상)가 호출하면 admin·roles claim 보장
 *   - uploadEssayImage  : 《여백의 기록》 긴 글 인라인 사진 업로드 (이메일 인증 사용자 · 서버가 essays/{uid}/{postId}/{fileName} 경로 강제)
 *   - deleteEssayImages : 작성자 본인 사진 비동기 삭제 (essays/{uid}/ 접두사 소유권 강제 · 최대 20개)
 *   - updateEssayImageVisibility : 작성자 본인 사진 공개 범위(customMetadata.visibility) 갱신 (essays/{uid}/{postId}/{fileName} · 최대 20개)
 *   - createTrackUploadUrl      : 《DailyMusicPlayer》 트랙 미디어(MP3/MP4 · 자켓 · .lrc) 업로드 세션 발급 (music/{uid}/{trackId}/{fileName})
 *   - deleteTrackMedia          : 트랙 작성자 본인 확인 후 music/{uid}/{trackId}/ 접두사 파일 삭제
 *   - updateTrackVisibility     : 트랙 작성자 본인 확인 후 music/{uid}/{trackId}/ customMetadata.visibility 동기화
 *
 * 내보낸 Firestore 트리거:
 *   - onEssayDeleted    : essays/{essayId} 문서 삭제 시 Storage essays/{authorUid}/{essayId}/ 접두사 고아 사진 자동 정리
 *   - onTrackDeleted    : tracks/{trackId} 문서 삭제 시 Storage music/{authorUid}/{trackId}/ 접두사 고아 파일 + tracks/{trackId}/comments 서브컬렉션 자동 정리
 *
 * 배포(로컬 맥에서 Firebase CLI 로그인 후):
 *   firebase deploy --only functions --project joshua-24f46
 *
 * 클라이언트 호출 예 (Firebase JS SDK v10 modular, 토큰 갱신 후):
 *   const fn = httpsCallable(getFunctions(app, 'asia-northeast3'), 'uploadEssayImage');
 *   const { data } = await fn({ postId, fileName, contentType, dataBase64, visibility });
 */

const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { onDocumentDeleted } = require('firebase-functions/v2/firestore');
const { setGlobalOptions } = require('firebase-functions/v2');
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getStorage } = require('firebase-admin/storage');
const { getFirestore } = require('firebase-admin/firestore');

initializeApp();

const REGION = 'asia-northeast3';
const ADMIN_CLAIMS = Object.freeze({ admin: true, roles: ['user', 'admin'] });

// 《여백의 기록》 긴 글 사진 — Storage essays/{uid}/{postId}/{fileName}
const ESSAY_IMAGE_ROOT = 'essays';
const ESSAY_IMAGE_MAX_BYTES = 2 * 1024 * 1024;
const ESSAY_IMAGE_MAX_BASE64_LENGTH = Math.ceil(ESSAY_IMAGE_MAX_BYTES / 3) * 4 + 4;
const ESSAY_IMAGE_CONTENT_TYPES = Object.freeze(['image/webp', 'image/jpeg', 'image/png']);
const ESSAY_VISIBILITY_VALUES = Object.freeze(['public', 'private']);
const ESSAY_DELETE_MAX_PATHS = 20;
const ESSAY_VISIBILITY_MAX_PATHS = 20;
const ESSAY_POST_ID_RE = /^[A-Za-z0-9_-]{4,80}$/;
const ESSAY_FILE_NAME_RE = /^[A-Za-z0-9._-]{1,120}\.(?:webp|jpg|jpeg|png)$/;
const ESSAY_BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;
const ESSAY_PATH_SEGMENT_RE = /^[A-Za-z0-9_-]{1,128}$/;

// 《DailyMusicPlayer》 트랙 미디어 — Storage music/{uid}/{trackId}/{fileName} (오디오 · 자켓 · .lrc 가사)
const TRACK_MEDIA_ROOT = 'music';
const TRACK_ID_RE = /^[A-Za-z0-9_-]{4,80}$/;
const TRACK_FILE_NAME_RE = /^[A-Za-z0-9._-]{1,120}$/;
const TRACK_PATH_SEGMENT_RE = /^[A-Za-z0-9_-]{1,128}$/;
const TRACK_MEDIA_MAX_BYTES = 20 * 1024 * 1024; // MP3/MP4 — 20MB
const TRACK_IMAGE_MAX_BYTES = 2 * 1024 * 1024; // 자켓 — 2MB
const TRACK_TEXT_MAX_BYTES = 64 * 1024; // .lrc 가사 — 64KB
const TRACK_VISIBILITY_VALUES = Object.freeze(['public', 'private']);
// contentType → 허용 확장자(소문자) — 오디오 · 비디오 · 자켓 이미지 · .lrc(text/plain)
const TRACK_EXT_BY_CONTENT_TYPE = Object.freeze({
  'audio/mpeg': ['mp3'],
  'audio/mp3': ['mp3'],
  'audio/mp4': ['m4a'],
  'audio/x-m4a': ['m4a'],
  'video/mp4': ['mp4'],
  'video/webm': ['webm'],
  'image/webp': ['webp'],
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
  'text/plain': ['lrc'],
});

// GitHub Pages 라이브 + 로컬 개발 origin 만 허용한다.
const CORS_ORIGINS = [
  'https://githubjoshuapark.github.io',
  /^https?:\/\/localhost(:\d+)?$/,
  /^http:\/\/127\.0\.0\.1(:\d+)?$/,
];

// Origin 헤더 값 길이 상한(정상 브라우저 origin 은 수십~수백 자). 초과 시 즉시 거부한다.
const CORS_ORIGIN_MAX_LENGTH = 2048;

/**
 * 요청 Origin 값을 CORS_ORIGINS(문자열 완전 일치 · RegExp 일치)와 대조해
 * 허용된 origin 이면 그 값을 그대로, 아니면 null 을 반환한다.
 * 허용 목록에 없는 외부 origin 은 절대 반사하지 않는다(Origin 없음 포함).
 */
function resolveAllowedCorsOrigin(origin) {
  if (typeof origin !== 'string') return null;
  const value = origin.trim();
  if (!value || value.length > CORS_ORIGIN_MAX_LENGTH) return null;
  for (const allowed of CORS_ORIGINS) {
    if (typeof allowed === 'string') {
      if (value === allowed) return value;
    } else if (allowed instanceof RegExp) {
      allowed.lastIndex = 0;
      if (allowed.test(value)) return value;
    }
  }
  return null;
}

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

/**
 * 《세 줄 일기》 글 사진 공통 가드 — 로그인(request.auth != null) + 이메일 인증(email_verified === true).
 * 미충족 시 HttpsError('permission-denied') 를 던지고, 통과 시 { uid, email, emailVerified } 를 반환한다.
 */
function requireVerifiedUser(request) {
  if (!request || !request.auth) {
    throw new HttpsError('permission-denied', '로그인이 필요합니다.');
  }
  const token = request.auth.token || {};
  if (token.email_verified !== true) {
    throw new HttpsError('permission-denied', '이메일 인증이 필요합니다.');
  }
  const uid = typeof request.auth.uid === 'string' ? request.auth.uid.trim() : '';
  if (!uid) {
    throw new HttpsError('permission-denied', '로그인이 필요합니다.');
  }
  return { uid, email: token.email || '', emailVerified: true };
}

/** postId 검증 — ^[A-Za-z0-9_-]{4,80}$ */
function validateEssayPostId(value) {
  if (typeof value !== 'string' || !ESSAY_POST_ID_RE.test(value)) {
    throw new HttpsError('invalid-argument', 'postId 형식이 올바르지 않습니다.');
  }
  return value;
}

/** fileName 검증 — ^[A-Za-z0-9._-]{1,120}\.(webp|jpg|jpeg|png)$ */
function validateEssayFileName(value) {
  if (typeof value !== 'string' || !ESSAY_FILE_NAME_RE.test(value)) {
    throw new HttpsError('invalid-argument', 'fileName 형식이 올바르지 않습니다. (webp · jpg · jpeg · png)');
  }
  return value;
}

/** contentType 검증 — image/webp · image/jpeg · image/png */
function validateEssayContentType(value) {
  const normalized = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!ESSAY_IMAGE_CONTENT_TYPES.includes(normalized)) {
    throw new HttpsError('invalid-argument', 'contentType 은 image/webp · image/jpeg · image/png 중 하나여야 합니다.');
  }
  return normalized;
}

/** visibility 검증 — 'public' 또는 'private' (기본값 'private') */
function normalizeEssayVisibility(value) {
  if (value === undefined || value === null || value === '') return 'private';
  if (typeof value !== 'string' || !ESSAY_VISIBILITY_VALUES.includes(value)) {
    throw new HttpsError('invalid-argument', "visibility 는 'public' 또는 'private' 여야 합니다.");
  }
  return value;
}

/** dataBase64 디코딩 — 유효한 base64 인지 확인한 뒤 1 <= bytes <= 2MB 검증 */
function decodeEssayImageBase64(dataBase64) {
  if (typeof dataBase64 !== 'string') {
    throw new HttpsError('invalid-argument', 'dataBase64 가 필요합니다.');
  }
  const raw = dataBase64.trim();
  if (!raw) {
    throw new HttpsError('invalid-argument', '이미지 데이터가 비어 있습니다.');
  }
  if (raw.length > ESSAY_IMAGE_MAX_BASE64_LENGTH) {
    throw new HttpsError('invalid-argument', '이미지는 최대 2MB 까지 업로드할 수 있습니다.');
  }
  if (raw.length % 4 !== 0 || !ESSAY_BASE64_RE.test(raw)) {
    throw new HttpsError('invalid-argument', 'dataBase64 형식이 올바르지 않습니다.');
  }
  const buffer = Buffer.from(raw, 'base64');
  const canonical = raw.replace(/=+$/, '');
  if (buffer.length === 0 || buffer.toString('base64').replace(/=+$/, '') !== canonical) {
    throw new HttpsError('invalid-argument', 'dataBase64 형식이 올바르지 않습니다.');
  }
  if (buffer.length < 1 || buffer.length > ESSAY_IMAGE_MAX_BYTES) {
    throw new HttpsError('invalid-argument', '이미지는 최대 2MB 까지 업로드할 수 있습니다.');
  }
  return buffer;
}

/** Storage 경로 강제 — 서버가 request.auth.uid 로 essays/{uid}/{postId}/{fileName} 를 만든다 */
function buildEssayImagePath(uid, postId, fileName) {
  return `${ESSAY_IMAGE_ROOT}/${uid}/${postId}/${fileName}`;
}

/**
 * 삭제 경로 검증 — 문자열 배열(최대 20개) + 각 path 가 essays/{uid}/ 로 시작하고 '..' 를 포함하지 않아야 한다.
 * 소유권(접두사) 위반은 permission-denied.
 */
function validateEssayDeletePaths(uid, paths) {
  if (!Array.isArray(paths)) {
    throw new HttpsError('invalid-argument', 'paths 는 문자열 배열이어야 합니다.');
  }
  if (paths.length > ESSAY_DELETE_MAX_PATHS) {
    throw new HttpsError('invalid-argument', `한 번에 최대 ${ESSAY_DELETE_MAX_PATHS}개 경로만 삭제할 수 있습니다.`);
  }
  const prefix = `${ESSAY_IMAGE_ROOT}/${uid}/`;
  const validated = [];
  for (const item of paths) {
    if (typeof item !== 'string' || !item) {
      throw new HttpsError('invalid-argument', 'paths 의 각 항목은 비어 있지 않은 문자열이어야 합니다.');
    }
    if (!item.startsWith(prefix) || item.length <= prefix.length || item.includes('..')) {
      throw new HttpsError('permission-denied', '본인 글의 이미지만 삭제할 수 있습니다.');
    }
    validated.push(item);
  }
  return validated;
}

/**
 * 공개 범위 갱신 경로 검증 — 문자열 배열(1~20개)이고 각 path 가 essays/{uid}/{postId}/{fileName} 형식이어야 한다.
 *  · 비배열 · 0개 · 20개 초과 · 비문자열/빈 항목 → invalid-argument
 *  · 타인 uid · '..' 포함 · 파일명 없음(세그먼트 불일치) → permission-denied (혼합 배열도 전체 거부)
 * 통과 시 [{ path, postId }] 를 반환한다.
 */
function validateEssayVisibilityPaths(uid, paths) {
  if (!Array.isArray(paths)) {
    throw new HttpsError('invalid-argument', 'paths 는 문자열 배열이어야 합니다.');
  }
  if (paths.length < 1) {
    throw new HttpsError('invalid-argument', 'paths 가 비어 있습니다.');
  }
  if (paths.length > ESSAY_VISIBILITY_MAX_PATHS) {
    throw new HttpsError('invalid-argument', `한 번에 최대 ${ESSAY_VISIBILITY_MAX_PATHS}개 경로만 갱신할 수 있습니다.`);
  }
  const prefix = `${ESSAY_IMAGE_ROOT}/${uid}/`;
  const validated = [];
  for (const item of paths) {
    if (typeof item !== 'string' || !item) {
      throw new HttpsError('invalid-argument', 'paths 의 각 항목은 비어 있지 않은 문자열이어야 합니다.');
    }
    if (!item.startsWith(prefix) || item.length <= prefix.length || item.includes('..')) {
      throw new HttpsError('permission-denied', '본인 글의 이미지만 공개 범위를 바꿀 수 있습니다.');
    }
    const parts = item.slice(prefix.length).split('/');
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
      throw new HttpsError('permission-denied', '이미지 경로 형식이 올바르지 않습니다. (essays/{uid}/{postId}/{fileName})');
    }
    validated.push({ path: item, postId: parts[0] });
  }
  return validated;
}

/** 공개 범위 값 검증 — 'public' 또는 'private' 만 허용한다(기본값 없음). */
function validateEssayVisibilityValue(value) {
  if (typeof value !== 'string' || !ESSAY_VISIBILITY_VALUES.includes(value)) {
    throw new HttpsError('invalid-argument', "visibility 는 'public' 또는 'private' 여야 합니다.");
  }
  return value;
}

/** Storage 객체 없음(404 · object-not-found) 판별 — 이미 없는 객체는 동기화할 것이 없으므로 성공으로 본다. */
function isStorageNotFoundError(err) {
  const code = String((err && err.code) || '');
  const status = Number(err && (err.statusCode || err.status));
  return status === 404 || code === '404' || /not[-_ ]?found/i.test(code);
}

/** Storage 경로 강제 — 서버가 request.auth.uid 로 music/{uid}/{trackId}/{fileName} 를 만든다 */
function buildTrackMediaPath(uid, trackId, fileName) {
  return `${TRACK_MEDIA_ROOT}/${uid}/${trackId}/${fileName}`;
}

/** 《DailyMusicPlayer》 trackId 검증 — ^[A-Za-z0-9_-]{4,80}$ */
function validateTrackId(value) {
  if (typeof value !== 'string' || !TRACK_ID_RE.test(value)) {
    throw new HttpsError('invalid-argument', 'trackId 형식이 올바르지 않습니다.');
  }
  return value;
}

/** 《DailyMusicPlayer》 fileName 검증 — ^[A-Za-z0-9._-]{1,120}$ · '/'·'..' 금지 */
function validateTrackFileName(value) {
  if (typeof value !== 'string' || !TRACK_FILE_NAME_RE.test(value) || value.includes('..')) {
    throw new HttpsError('invalid-argument', 'fileName 형식이 올바르지 않습니다.');
  }
  return value;
}

/** contentType 검증 + fileName 확장자 일치 확인 — 오디오/비디오 · 자켓 이미지 · .lrc(text/plain) */
function validateTrackContentType(value, fileName) {
  const normalized = typeof value === 'string' ? value.trim().toLowerCase() : '';
  const allowedExts = TRACK_EXT_BY_CONTENT_TYPE[normalized];
  if (!allowedExts) {
    throw new HttpsError(
      'invalid-argument',
      'contentType 은 audio/mpeg · audio/mp4 · video/mp4 · video/webm · image/webp · image/jpeg · image/png · text/plain(.lrc) 중 하나여야 합니다.',
    );
  }
  const lowerName = fileName.toLowerCase();
  const dot = lowerName.lastIndexOf('.');
  const ext = dot >= 0 ? lowerName.slice(dot + 1) : '';
  if (!allowedExts.includes(ext)) {
    throw new HttpsError(
      'invalid-argument',
      `fileName 확장자(.${ext || '없음'})가 contentType(${normalized})과 맞지 않습니다.`,
    );
  }
  return normalized;
}

/** contentType 별 최대 허용 바이트 — 미디어 20MB · 자켓 2MB · .lrc 64KB */
function trackMaxBytesForContentType(contentType) {
  if (contentType.startsWith('image/')) return TRACK_IMAGE_MAX_BYTES;
  if (contentType === 'text/plain') return TRACK_TEXT_MAX_BYTES;
  return TRACK_MEDIA_MAX_BYTES;
}

/** sizeBytes 검증 — 1 ~ maxBytes 정수 */
function validateTrackSizeBytes(value, maxBytes) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > maxBytes) {
    throw new HttpsError(
      'invalid-argument',
      `sizeBytes 는 1 ~ ${maxBytes} 바이트의 정수여야 합니다.`,
    );
  }
  return value;
}

/** visibility 검증(선택값) — 'public' 또는 'private' (생략 시 'private') */
function normalizeTrackVisibility(value) {
  if (value === undefined || value === null || value === '') return 'private';
  if (typeof value !== 'string' || !TRACK_VISIBILITY_VALUES.includes(value)) {
    throw new HttpsError('invalid-argument', "visibility 는 'public' 또는 'private' 여야 합니다.");
  }
  return value;
}

/** visibility 검증(필수값) — 'public' 또는 'private' 만 허용한다(기본값 없음). */
function validateTrackVisibilityValue(value) {
  if (typeof value !== 'string' || !TRACK_VISIBILITY_VALUES.includes(value)) {
    throw new HttpsError('invalid-argument', "visibility 는 'public' 또는 'private' 여야 합니다.");
  }
  return value;
}

/** tracks/{trackId} 문서 조회 — 없으면 null (삭제 정리는 허용 · 공개 범위 변경은 not-found) */
async function getTrackDocIfAny(trackId) {
  const snap = await getFirestore().doc(`tracks/${trackId}`).get();
  if (!snap || !snap.exists) return null;
  const data = typeof snap.data === 'function' ? snap.data() : null;
  return data || {};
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

/**
 * 《여백의 기록》 긴 글 인라인 사진 업로드 핸들러.
 * 인증 가드 → 입력 검증 → 서버가 정한 경로(essays/{uid}/{postId}/{fileName})에 저장.
 * 반환: { ok: true, path, sizeBytes, contentType }
 */
async function handleUploadEssayImage(request) {
  const user = requireVerifiedUser(request);
  const data = (request && request.data) || {};
  const postId = validateEssayPostId(data.postId);
  const fileName = validateEssayFileName(data.fileName);
  const contentType = validateEssayContentType(data.contentType);
  const visibility = normalizeEssayVisibility(data.visibility);
  const buffer = decodeEssayImageBase64(data.dataBase64);
  const path = buildEssayImagePath(user.uid, postId, fileName);

  await getStorage()
    .bucket()
    .file(path)
    .save(buffer, {
      resumable: false,
      metadata: {
        contentType,
        cacheControl: 'public, max-age=31536000',
        metadata: { visibility, postId, uid: user.uid },
      },
    });

  return { ok: true, path, sizeBytes: buffer.length, contentType };
}

const uploadEssayImage = onCall(
  { region: REGION, cors: CORS_ORIGINS, memory: '256MiB', timeoutSeconds: 60 },
  handleUploadEssayImage,
);

/**
 * 《여백의 기록》 긴 글 사진 작성자 전용 비동기 삭제 핸들러.
 * 각 path 가 essays/{uid}/ 로 시작하고 '..' 가 없어야 한다(위반 시 permission-denied).
 * file(path).delete({ ignoreNotFound: true }) 를 병렬 실행하고 { ok: true, deleted, failed } 를 반환한다.
 */
async function handleDeleteEssayImages(request) {
  const user = requireVerifiedUser(request);
  const data = (request && request.data) || {};
  const paths = validateEssayDeletePaths(user.uid, data.paths);
  if (!paths.length) return { ok: true, deleted: [], failed: [] };

  const bucket = getStorage().bucket();
  const results = await Promise.all(
    paths.map(async (path) => {
      try {
        await bucket.file(path).delete({ ignoreNotFound: true });
        return { ok: true, path };
      } catch (err) {
        return {
          ok: false,
          path,
          code: String((err && err.code) || 'error'),
          message: String((err && err.message) || err || '삭제하지 못했습니다.'),
        };
      }
    }),
  );

  const deleted = [];
  const failed = [];
  for (const result of results) {
    if (result.ok) deleted.push(result.path);
    else failed.push({ path: result.path, code: result.code, message: result.message });
  }
  return { ok: true, deleted, failed };
}

const deleteEssayImages = onCall({ region: REGION, cors: CORS_ORIGINS }, handleDeleteEssayImages);

/**
 * 《여백의 기록》 긴 글 사진 공개 범위 갱신 핸들러.
 * 각 path 의 customMetadata { visibility, postId, uid } 를 Admin SDK 로 갱신한다(글 🌐↔🔒 전환 · 수정 시 사용).
 * file.setMetadata({ metadata: { visibility, postId, uid } }) 를 병렬 실행하고 { ok: true, updated, failed } 를 반환한다.
 */
async function handleUpdateEssayImageVisibility(request) {
  const user = requireVerifiedUser(request);
  const data = (request && request.data) || {};
  const visibility = validateEssayVisibilityValue(data.visibility);
  const items = validateEssayVisibilityPaths(user.uid, data.paths);

  const bucket = getStorage().bucket();
  const results = await Promise.all(
    items.map(async ({ path, postId }) => {
      try {
        await bucket.file(path).setMetadata({
          metadata: { visibility, postId, uid: user.uid },
        });
        return { ok: true, path };
      } catch (err) {
        if (isStorageNotFoundError(err)) {
          return { ok: true, path };
        }
        return {
          ok: false,
          path,
          code: String((err && err.code) || 'error'),
          message: String((err && err.message) || err || '공개 범위를 바꾸지 못했습니다.'),
        };
      }
    }),
  );

  const updated = [];
  const failed = [];
  for (const result of results) {
    if (result.ok) updated.push(result.path);
    else failed.push({ path: result.path, code: result.code, message: result.message });
  }
  return { ok: true, updated, failed };
}

const updateEssayImageVisibility = onCall(
  { region: REGION, cors: CORS_ORIGINS },
  handleUpdateEssayImageVisibility,
);

/**
 * essays/{essayId} 문서 삭제 트리거 — 고아 이미지 0건 안전망.
 * snap.data().authorUid 가 있으면 Storage essays/{authorUid}/{essayId}/ 접두사 파일을 일괄 삭제한다.
 */
async function handleEssayDeleted(event) {
  const snap = event && event.data;
  const data = snap && typeof snap.data === 'function' ? snap.data() : null;
  const authorUid = data && typeof data.authorUid === 'string' ? data.authorUid.trim() : '';
  const essayId =
    (event && event.params && typeof event.params.essayId === 'string' && event.params.essayId) ||
    (snap && typeof snap.id === 'string' ? snap.id : '');

  if (!authorUid || !essayId) {
    return { ok: true, skipped: true, reason: 'authorUid 또는 essayId 없음' };
  }
  if (!ESSAY_PATH_SEGMENT_RE.test(authorUid) || !ESSAY_PATH_SEGMENT_RE.test(essayId)) {
    return { ok: true, skipped: true, reason: '경로 문자 검증 실패' };
  }

  const prefix = `${ESSAY_IMAGE_ROOT}/${authorUid}/${essayId}/`;
  await getStorage().bucket().deleteFiles({ prefix, force: true });
  return { ok: true, skipped: false, essayId, prefix };
}

const onEssayDeleted = onDocumentDeleted(
  { document: 'essays/{essayId}', region: REGION },
  handleEssayDeleted,
);

/**
 * 《DailyMusicPlayer》 트랙 미디어 업로드 세션 발급 핸들러.
 * Callable 요청 본문 제한(10MB)을 피하려고 파일 바이트는 업로드 세션 URI 로 직접 PUT 한다.
 *  · Admin SDK 로 GCS resumable 업로드 세션을 만들고(대상 경로·contentType·customMetadata 고정 · X-Upload-Content-Length 로 크기 지정),
 *    세션 URI(uploadUrl · 발급 후 약 1주 유효 · 추가 인증 불필요)만 반환한다.
 *  · 런타임 서비스 계정(compute)에 iam.serviceAccounts.signBlob 이 없어 v4 signedUrl 은 쓸 수 없다(2026-12-27 확인).
 *  · 서버가 요청 본문에 담긴 파일 바이트를 받지 않으므로 sizeBytes 는 선언값이며, 세션 헤더 X-Upload-Content-Length 로 전달된다.
 *  · 브라우저 Origin(CORS_ORIGINS 허용 목록 일치)이 있으면 createResumableUpload({ origin }) 로 GCS 세션에 넘긴다.
 *    origin 을 넘기지 않으면 GCS 가 후속 브라우저 PUT 응답에 Access-Control-Allow-Origin 을 싣지 않아 CORS 로 실패한다(2026-12-27 PR #54).
 *    허용 목록에 없는 origin(또는 Origin 없음)은 절대 반사하지 않고 origin 옵션을 생략한다.
 * 반환: { ok: true, path, uploadUrl, method: 'PUT', headers: { 'Content-Type' }, contentType, visibility, maxBytes, sizeBytes }
 */
async function handleCreateTrackUploadUrl(request) {
  const user = requireVerifiedUser(request);
  const data = (request && request.data) || {};
  const trackId = validateTrackId(data.trackId);
  const fileName = validateTrackFileName(data.fileName);
  const contentType = validateTrackContentType(data.contentType, fileName);
  const visibility = normalizeTrackVisibility(data.visibility);
  const maxBytes = trackMaxBytesForContentType(contentType);
  const sizeBytes = validateTrackSizeBytes(data.sizeBytes, maxBytes);
  const path = buildTrackMediaPath(user.uid, trackId, fileName);

  // Express(rawRequest) 는 헤더 키를 소문자로 정규화한다 — 대소문자 키 모두 방어적으로 읽는다.
  const rawHeaders = request && request.rawRequest && request.rawRequest.headers;
  const rawOrigin = rawHeaders ? rawHeaders.origin || rawHeaders.Origin : undefined;
  const allowedOrigin = resolveAllowedCorsOrigin(rawOrigin);

  const resumableOptions = {
    metadata: {
      contentType,
      contentLength: sizeBytes,
      cacheControl: 'public, max-age=31536000',
      metadata: { visibility, uid: user.uid, trackId },
    },
  };
  if (allowedOrigin) {
    resumableOptions.origin = allowedOrigin;
  }

  const [uploadUrl] = await getStorage()
    .bucket()
    .file(path)
    .createResumableUpload(resumableOptions);

  return {
    ok: true,
    path,
    uploadUrl,
    method: 'PUT',
    headers: { 'Content-Type': contentType },
    contentType,
    visibility,
    maxBytes,
    sizeBytes,
  };
}

const createTrackUploadUrl = onCall(
  { region: REGION, cors: CORS_ORIGINS, memory: '256MiB', timeoutSeconds: 60 },
  handleCreateTrackUploadUrl,
);

/**
 * 《DailyMusicPlayer》 트랙 미디어 작성자 전용 삭제 핸들러.
 * tracks/{trackId} 문서가 있으면 authorUid 가 본인인지 확인한다(타인 트랙이면 permission-denied).
 * 문서가 없어도 경로는 music/{uid}/{trackId}/ 로 서버가 강제하므로 본인 접두사만 지운다(고아 파일 정리 겸용).
 * 반환: { ok: true, trackId, prefix }
 */
async function handleDeleteTrackMedia(request) {
  const user = requireVerifiedUser(request);
  const data = (request && request.data) || {};
  const trackId = validateTrackId(data.trackId);

  const track = await getTrackDocIfAny(trackId);
  if (track && track.authorUid !== user.uid) {
    throw new HttpsError('permission-denied', '본인 트랙의 미디어만 삭제할 수 있습니다.');
  }

  const prefix = `${TRACK_MEDIA_ROOT}/${user.uid}/${trackId}/`;
  await getStorage().bucket().deleteFiles({ prefix, force: true });
  return { ok: true, trackId, prefix };
}

const deleteTrackMedia = onCall({ region: REGION, cors: CORS_ORIGINS }, handleDeleteTrackMedia);

/**
 * 《DailyMusicPlayer》 트랙 미디어 공개 범위(customMetadata.visibility) 동기화 핸들러.
 * tracks/{trackId} 문서가 있어야 하고 authorUid 가 본인이어야 한다(없으면 not-found · 타인이면 permission-denied).
 * music/{uid}/{trackId}/ 접두사 객체 전부의 customMetadata 를 { visibility, uid, trackId } 로 병렬 갱신한다.
 * 반환: { ok: true, trackId, visibility, updated, failed }
 */
async function handleUpdateTrackVisibility(request) {
  const user = requireVerifiedUser(request);
  const data = (request && request.data) || {};
  const trackId = validateTrackId(data.trackId);
  const visibility = validateTrackVisibilityValue(data.visibility);

  const track = await getTrackDocIfAny(trackId);
  if (!track) {
    throw new HttpsError('not-found', '트랙을 찾을 수 없습니다.');
  }
  if (track.authorUid !== user.uid) {
    throw new HttpsError('permission-denied', '본인 트랙의 공개 범위만 바꿀 수 있습니다.');
  }

  const prefix = `${TRACK_MEDIA_ROOT}/${user.uid}/${trackId}/`;
  const [files] = await getStorage().bucket().getFiles({ prefix });

  const results = await Promise.all(
    files.map(async (file) => {
      try {
        await file.setMetadata({ metadata: { visibility, uid: user.uid, trackId } });
        return { ok: true, path: file.name };
      } catch (err) {
        if (isStorageNotFoundError(err)) {
          return { ok: true, path: file.name };
        }
        return {
          ok: false,
          path: file.name,
          code: String((err && err.code) || 'error'),
          message: String((err && err.message) || err || '공개 범위를 바꾸지 못했습니다.'),
        };
      }
    }),
  );

  const updated = [];
  const failed = [];
  for (const result of results) {
    if (result.ok) updated.push(result.path);
    else failed.push({ path: result.path, code: result.code, message: result.message });
  }
  return { ok: true, trackId, visibility, updated, failed };
}

const updateTrackVisibility = onCall({ region: REGION, cors: CORS_ORIGINS }, handleUpdateTrackVisibility);

/** 정리 실패 에러를 로그 친화적인 문자열로 요약한다(onTrackDeleted 부분 실패 메시지용). */
function describeTrackDeleteError(err) {
  if (err && typeof err.message === 'string' && err.message) return err.message;
  return String(err || '알 수 없는 오류');
}

/**
 * tracks/{trackId} 문서 삭제 트리거 — 고아 데이터 0건 안전망.
 * trackId 가 유효하면 두 정리를 Promise.allSettled 로 서로 독립 실행한다(하나가 실패해도 나머지는 반드시 실행).
 *   ① Firestore tracks/{trackId}/comments 서브컬렉션 — authorUid 유무와 무관하게 항상 recursiveDelete.
 *   ② Storage music/{authorUid}/{trackId}/ 접두사 파일 — authorUid 가 있고 경로 문자가 안전할 때만 deleteFiles({ prefix, force: true }).
 * 둘 중 하나라도 실패하면 에러 내용을 포함해 throw → Cloud Functions 로그·재시도가 누락을 감지한다.
 * 반환: { ok: true, skipped: false, trackId, prefix, storageDeleted, commentsDeleted } (Storage 를 건너뛰면 prefix=null·storageDeleted=false).
 */
async function handleTrackDeleted(event) {
  const snap = event && event.data;
  const data = snap && typeof snap.data === 'function' ? snap.data() : null;
  const authorUid = data && typeof data.authorUid === 'string' ? data.authorUid.trim() : '';
  const trackId =
    (event && event.params && typeof event.params.trackId === 'string' && event.params.trackId) ||
    (snap && typeof snap.id === 'string' ? snap.id : '');

  if (!trackId) {
    return { ok: true, skipped: true, reason: 'trackId 없음' };
  }
  if (!TRACK_PATH_SEGMENT_RE.test(trackId)) {
    return { ok: true, skipped: true, reason: '경로 문자 검증 실패' };
  }

  const db = getFirestore();
  const prefix =
    authorUid && TRACK_PATH_SEGMENT_RE.test(authorUid)
      ? `${TRACK_MEDIA_ROOT}/${authorUid}/${trackId}/`
      : null;

  const commentsTask = async () =>
    db.recursiveDelete(db.collection('tracks').doc(trackId).collection('comments'));
  const storageTask = async () => {
    if (!prefix) return null;
    return getStorage().bucket().deleteFiles({ prefix, force: true });
  };
  const [commentsResult, storageResult] = await Promise.allSettled([
    commentsTask(),
    storageTask(),
  ]);

  const failures = [];
  if (commentsResult.status === 'rejected') {
    failures.push(`comments 서브컬렉션 정리 실패: ${describeTrackDeleteError(commentsResult.reason)}`);
  }
  if (storageResult.status === 'rejected') {
    failures.push(`Storage ${prefix} 정리 실패: ${describeTrackDeleteError(storageResult.reason)}`);
  }
  if (failures.length > 0) {
    throw new Error(`onTrackDeleted(${trackId}) 부분 실패 — ${failures.join(' / ')}`);
  }

  return {
    ok: true,
    skipped: false,
    trackId,
    prefix,
    storageDeleted: prefix !== null && storageResult.status === 'fulfilled',
    commentsDeleted: commentsResult.status === 'fulfilled',
  };
}

const onTrackDeleted = onDocumentDeleted(
  { document: 'tracks/{trackId}', region: REGION },
  handleTrackDeleted,
);

exports.adminHealth = adminHealth;
exports.syncAdminClaim = syncAdminClaim;
exports.uploadEssayImage = uploadEssayImage;
exports.deleteEssayImages = deleteEssayImages;
exports.updateEssayImageVisibility = updateEssayImageVisibility;
exports.onEssayDeleted = onEssayDeleted;
exports.createTrackUploadUrl = createTrackUploadUrl;
exports.deleteTrackMedia = deleteTrackMedia;
exports.updateTrackVisibility = updateTrackVisibility;
exports.onTrackDeleted = onTrackDeleted;

// 로컬 단위 테스트용(열거되지 않아 Firebase CLI 가 함수로 배포하지 않는다).
Object.defineProperty(exports, '__test', {
  value: Object.freeze({
    requireAdmin,
    requireSyncAdminCaller,
    requireVerifiedUser,
    bootstrapAdminEmail,
    validateEssayPostId,
    validateEssayFileName,
    validateEssayContentType,
    normalizeEssayVisibility,
    decodeEssayImageBase64,
    buildEssayImagePath,
    validateEssayDeletePaths,
    validateEssayVisibilityPaths,
    validateEssayVisibilityValue,
    isStorageNotFoundError,
    handleUploadEssayImage,
    handleDeleteEssayImages,
    handleUpdateEssayImageVisibility,
    handleEssayDeleted,
    validateTrackId,
    validateTrackFileName,
    validateTrackContentType,
    trackMaxBytesForContentType,
    validateTrackSizeBytes,
    normalizeTrackVisibility,
    validateTrackVisibilityValue,
    buildTrackMediaPath,
    getTrackDocIfAny,
    resolveAllowedCorsOrigin,
    handleCreateTrackUploadUrl,
    handleDeleteTrackMedia,
    handleUpdateTrackVisibility,
    handleTrackDeleted,
    TRACK_MEDIA_ROOT,
    TRACK_MEDIA_MAX_BYTES,
    TRACK_IMAGE_MAX_BYTES,
    TRACK_TEXT_MAX_BYTES,
    TRACK_EXT_BY_CONTENT_TYPE,
    TRACK_VISIBILITY_VALUES,
    createTrackUploadUrl,
    deleteTrackMedia,
    updateTrackVisibility,
    onTrackDeleted,
    ADMIN_CLAIMS,
    REGION,
    CORS_ORIGINS,
    ESSAY_IMAGE_ROOT,
    ESSAY_IMAGE_MAX_BYTES,
    ESSAY_DELETE_MAX_PATHS,
    ESSAY_VISIBILITY_MAX_PATHS,
    ESSAY_IMAGE_CONTENT_TYPES,
    ESSAY_VISIBILITY_VALUES,
    adminHealth,
    syncAdminClaim,
    uploadEssayImage,
    deleteEssayImages,
    updateEssayImageVisibility,
    onEssayDeleted,
  }),
  enumerable: false,
});
