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
 *   - updateTrackMeta           : 트랙 메타데이터(제목·아티스트·구절·팩·메모) 수정 — 작성자 또는 관리자 · verseKey 재파생 · revision 원자 증가
 *
 * 내보낸 onRequest 함수(사촌 앱 《DailyBibleTouch60》 연동 — 서버-대-서버 전용 · x-bridge-key 헤더 검증):
 *   - getCousinPublicTracks     : 공개 트랙(visibility == 'public') 최신순 최대 500건 공개 투영 목록(14필드 · revision 포함) · 선택형 검색어 q(정규화 like '%q%') · meta/publicTracks.version
 *   - getCousinTrackMedia       : 공개 트랙의 오디오/자켓/가사 Storage 객체 공개 URL · contentType · sizeBytes
 *     ※ 시크릿 이름은 DMP_BRIDGE_KEY(값은 Secret Manager 에만 · 소스·문서·테스트에 남기지 않는다).
 *     ※ 두 함수 모두 브라우저용이 아니라 서버-대-서버 전용이므로 CORS 헤더를 발행하지 않는다.
 *
 * 내보낸 onRequest 함수(《DailyMusicPlayer》 곡별 동적 OG 카드 — 2027-01-02):
 *   - dmpShareOg                : ?track={trackId}&lang=ko|en|ja → 공개 곡(visibility === 'public')만 music.song OG 메타(제목·아티스트·구절·자켓)
 *                                 + 사람 브라우저는 앱 해당 곡으로 즉시 이동(meta refresh · location.replace · <a> 폴백) · 비공개/미존재/오류는 앱 기본 OG 폴백(HTTP 200).
 *                                 정식 URL: https://asia-northeast3-joshua-24f46.cloudfunctions.net/dmpShareOg?track={trackId}
 *     ※ 동적 문자열은 전부 HTML 이스케이프 · 리다이렉트 URL 은 encodeURIComponent(trackId) 만 사용한다.
 *
 * 내보낸 Firestore 트리거:
 *   - onEssayDeleted    : essays/{essayId} 문서 삭제 시 Storage essays/{authorUid}/{essayId}/ 접두사 고아 사진 자동 정리
 *   - onTrackDeleted    : tracks/{trackId} 문서 삭제 시 Storage music/{authorUid}/{trackId}/ 접두사 고아 파일 + tracks/{trackId}/comments 서브컬렉션 자동 정리
 *   - onTrackWritten    : tracks/{trackId} 문서 생성·수정·삭제 시 meta/publicTracks.version 자동 증가 + count(공개 곡 수) 정확 동기화(브리지 공급원 버전)
 *                         + 🌐 공개 곡 신규 등록 · 비공개→공개 전환 시에만 텔레그램 알림(갱신 성공 뒤 실행 · 실패는 warn 만 · throw 없음 · 2027-01-01)
 *
 * 배포(로컬 맥에서 Firebase CLI 로그인 후):
 *   firebase deploy --only functions --project joshua-24f46
 *
 * 클라이언트 호출 예 (Firebase JS SDK v10 modular, 토큰 갱신 후):
 *   const fn = httpsCallable(getFunctions(app, 'asia-northeast3'), 'uploadEssayImage');
 *   const { data } = await fn({ postId, fileName, contentType, dataBase64, visibility });
 */

const { onCall, onRequest, HttpsError } = require('firebase-functions/v2/https');
const { onDocumentDeleted, onDocumentWritten } = require('firebase-functions/v2/firestore');
const { setGlobalOptions } = require('firebase-functions/v2');
const { defineSecret } = require('firebase-functions/params');
const crypto = require('node:crypto');
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getStorage } = require('firebase-admin/storage');
const { getFirestore, FieldValue, Timestamp } = require('firebase-admin/firestore');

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
const TRACK_MEDIA_MAX_BYTES = 5 * 1024 * 1024; // MP3/MP4 — 5MB
const TRACK_IMAGE_MAX_BYTES = 2 * 1024 * 1024; // 자켓 — 2MB
const TRACK_TEXT_MAX_BYTES = 64 * 1024; // .lrc 가사 — 64KB
const TRACK_VISIBILITY_VALUES = Object.freeze(['public', 'private']);
// 《DailyMusicPlayer》 곡 메타데이터 수정(updateTrackMeta) 화이트리스트 6필드 한도 — 2026-12-30
const TRACK_META_TITLE_MAX = 120;
const TRACK_META_ARTIST_MAX = 80;
const TRACK_META_VERSE_REF_MAX = 120;
const TRACK_META_PACK_MAX = 60;
const TRACK_META_MEMO_MAX = 2000;
// updateTrackMeta 선택 필드 verseKey — 표준 키(1cor-2-12 · 1cor-2-12_13 · james-1-2_4) 형식만 허용한다(길이는 COUSIN_VERSE_KEY_MAX).
const TRACK_META_VERSE_KEY_RE = /^[A-Za-z0-9]+(?:-[A-Za-z0-9_]+){1,3}$/;
// 업로드 객체 Cache-Control — 바이트 불변(오디오·영상)은 1년 immutable, 내용 교체 가능(자켓·.lrc)은 no-cache 로 덮어쓰기 즉시 반영한다(2027-01-01 P0-②).
const TRACK_IMMUTABLE_CACHE_CONTROL = 'public, max-age=31536000';
const TRACK_REPLACEABLE_CACHE_CONTROL = 'public, no-cache';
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

// 사촌 앱(《DailyBibleTouch60》) 연동 브리지 — 서버-대-서버 전용 공개 트랙 조회 · 미디어 정보
//  · 인증은 Secret Manager 시크릿 DMP_BRIDGE_KEY(x-bridge-key 헤더) 하나뿐이며 값은 소스에 두지 않는다.
//  · 함수 옵션 secrets: [DMP_BRIDGE_KEY] 로 런타임 환경변수에 주입된다.
const DMP_BRIDGE_KEY = defineSecret('DMP_BRIDGE_KEY');

// 텔레그램 알림 — onTrackWritten 이 🌐 공개 곡(신규 등록 · 비공개→공개 전환)을 감지했을 때 관리자 채팅으로 발송한다(2027-01-01).
//  · 시크릿 TELEGRAM_BOT_TOKEN · TELEGRAM_ADMIN_CHAT_ID 값은 Secret Manager 에만 두고 소스·문서·테스트·로그에 남기지 않는다.
//  · 함수 옵션 secrets: [TELEGRAM_BOT_TOKEN, TELEGRAM_ADMIN_CHAT_ID] 로 런타임 환경변수에 주입된다.
//  · 알림은 부가 기능이므로 어떤 실패도 throw 하지 않는다(retry: true 재시도 폭주 방지).
const TELEGRAM_BOT_TOKEN = defineSecret('TELEGRAM_BOT_TOKEN');
const TELEGRAM_ADMIN_CHAT_ID = defineSecret('TELEGRAM_ADMIN_CHAT_ID');
const TELEGRAM_API_BASE = 'https://api.telegram.org';
const TELEGRAM_NOTIFY_TIMEOUT_MS = 5000;
const DAILY_MUSIC_PLAYER_URL = 'https://githubjoshuapark.github.io/DailyMusicPlayer/';
// 371구절 기준 1년 365곡+ 에서도 예전 구절 곡이 밀려나지 않도록 50 → 500 (2026-12-29).
const COUSIN_PUBLIC_TRACKS_LIMIT = 500;
// 선택형 검색어 ?q=... · POST { q } — trim 후 최대 120자.
const COUSIN_QUERY_MAX = 120;
const COUSIN_REQUEST_BODY_MAX_BYTES = 8 * 1024;
// 표준 verseKey(1cor-2-12 · 1john-5-13 · john-1-12 · rev-3-20) 최대 길이.
const COUSIN_VERSE_KEY_MAX = 40;
// 브리지 공급원 버전 문서 — onTrackWritten 이 증가시키고 getCousinPublicTracks 가 함께 내려준다.
const COUSIN_PUBLIC_TRACKS_META_PATH = 'meta/publicTracks';
const COUSIN_TRACK_ID_RE = /^[A-Za-z0-9_-]{4,64}$/;
const COUSIN_MEDIA_KINDS = Object.freeze(['audio', 'jacket', 'lyrics']);
const COUSIN_MEDIA_KIND_TO_PATH_KEY = Object.freeze({ audio: 'media', jacket: 'jacket', lyrics: 'lrc' });
// Storage 객체 경로는 music/{authorUid}/{trackId}/{fileName} 형식만 허용한다(경로 주입 차단).
const COUSIN_TRACK_MEDIA_PATH_RE = /^music\/([A-Za-z0-9_-]{1,128})\/([A-Za-z0-9_-]{4,80})\/([A-Za-z0-9._-]{1,120})$/;
const COUSIN_MEDIA_MIME_BY_EXT = Object.freeze({
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  mp4: 'video/mp4',
  webm: 'video/webm',
  webp: 'image/webp',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  lrc: 'text/plain',
});
const COUSIN_JSON_CACHE_CONTROL = 'private, max-age=300';
// 트랙 목록은 version 비교가 바로 반영되도록 캐시하지 않는다(no-cache · getCousinTrackMedia 는 300초 유지).
const COUSIN_TRACKS_JSON_CACHE_CONTROL = 'private, no-cache';
const COUSIN_TITLE_MAX = 120;
const COUSIN_ARTIST_MAX = 80;
const COUSIN_VERSE_REF_MAX = 60;
const COUSIN_PACK_MAX = 40;
// 공개 투영에서 구절 표기·곡 팩 표기를 뽑는 패턴(명시 필드가 없을 때만 사용)
//  · 구절 예: "1 Corinthians 2:12" · "1Cor2:12" · "John 1:12" · "고전 2:12"
const COUSIN_VERSE_REF_RE = /((?:[1-3]\s*)?[A-Z][A-Za-z]{1,14}\.?\s*\d{1,3}:\d{1,3}|[가-힣]{1,4}\s*\d{1,3}:\d{1,3})/;
//  · 곡 팩 예: "tms60-26" · "tms-60 #25" → "tms60-25"
const COUSIN_PACK_RE = /\btms[-_ ]?(\d{1,4})[-_ ]#?(\d{1,4})\b/i;
//  · 표준 verseKey(영문 소문자 책 코드-장-절) 별칭표 — 값은 소문자 · 공백·구두점 없이 정규화된 형태만 적는다.
//    (영문 정식·약어 + 한국어 정식·약어 · 예: '1 Corinthians' → 1cor · '고전' → 1cor · '계' → rev)
const COUSIN_BOOK_ALIASES = Object.freeze({
  gen: ['genesis', 'gen', 'ge', 'gn', '창세기', '창'],
  exod: ['exodus', 'exod', 'exo', 'ex', '출애굽기', '출'],
  lev: ['leviticus', 'lev', 'le', 'lv', '레위기', '레'],
  num: ['numbers', 'num', 'nu', 'nm', '민수기', '민'],
  deut: ['deuteronomy', 'deut', 'deu', 'dt', '신명기', '신'],
  josh: ['joshua', 'josh', 'jos', '여호수아', '수'],
  judg: ['judges', 'judg', 'jdg', 'jgs', '사사기', '삿'],
  ruth: ['ruth', 'rut', 'ru', '룻기', '룻'],
  '1sam': ['1samuel', '1sam', '1sa', '1sm', '사무엘상', '삼상'],
  '2sam': ['2samuel', '2sam', '2sa', '2sm', '사무엘하', '삼하'],
  '1kgs': ['1kings', '1kgs', '1kg', '1ki', '열왕기상', '왕상'],
  '2kgs': ['2kings', '2kgs', '2kg', '2ki', '열왕기하', '왕하'],
  '1chr': ['1chronicles', '1chr', '1ch', '역대상', '대상'],
  '2chr': ['2chronicles', '2chr', '2ch', '역대하', '대하'],
  ezra: ['ezra', 'ezr', '에스라', '스'],
  neh: ['nehemiah', 'neh', 'ne', '느헤미야', '느'],
  esth: ['esther', 'esth', 'est', 'es', '에스더', '에'],
  job: ['job', 'jb', '욥기', '욥'],
  ps: ['psalms', 'psalm', 'psa', 'psm', 'ps', '시편', '시'],
  prov: ['proverbs', 'prov', 'pro', 'pr', '잠언', '잠'],
  eccl: ['ecclesiastes', 'eccl', 'ecc', 'ec', 'qoh', '전도서', '전'],
  song: ['songofsolomon', 'songofsongs', 'songs', 'song', 'sos', 'sng', 'canticles', 'cant', '아가', '아'],
  isa: ['isaiah', 'isa', 'is', '이사야', '사'],
  jer: ['jeremiah', 'jer', 'je', '예레미야', '렘'],
  lam: ['lamentations', 'lam', 'la', '예레미야애가', '애가', '애'],
  ezek: ['ezekiel', 'ezek', 'eze', 'ezk', '에스겔', '겔'],
  dan: ['daniel', 'dan', 'da', 'dn', '다니엘', '단'],
  hos: ['hosea', 'hos', 'ho', '호세아', '호'],
  joel: ['joel', 'joe', 'jl', '요엘', '욜'],
  amos: ['amos', 'amo', 'am', '아모스', '암'],
  obad: ['obadiah', 'obad', 'oba', 'ob', '오바댜', '옵'],
  jonah: ['jonah', 'jon', 'jnh', '요나', '욘'],
  mic: ['micah', 'mic', 'mi', '미가', '미'],
  nah: ['nahum', 'nah', 'na', '나훔', '나'],
  hab: ['habakkuk', 'hab', 'hb', '하박국', '합'],
  zeph: ['zephaniah', 'zeph', 'zep', 'zp', '스바냐', '습'],
  hag: ['haggai', 'hag', 'hg', '학개', '학'],
  zech: ['zechariah', 'zech', 'zec', 'zc', '스가랴', '슥'],
  mal: ['malachi', 'mal', 'ml', '말라기', '말'],
  matt: ['matthew', 'matt', 'mat', 'mt', '마태복음', '마태', '마'],
  mark: ['mark', 'mrk', 'mar', 'mk', '마가복음', '마가', '막'],
  luke: ['luke', 'luk', 'lk', '누가복음', '누가', '눅'],
  john: ['john', 'jhn', 'jn', '요한복음', '요한', '요'],
  acts: ['acts', 'act', 'ac', '사도행전', '행'],
  rom: ['romans', 'rom', 'ro', 'rm', '로마서', '롬'],
  '1cor': ['1corinthians', '1cor', '1co', '1cr', '고린도전서', '고전'],
  '2cor': ['2corinthians', '2cor', '2co', '2cr', '고린도후서', '고후'],
  gal: ['galatians', 'gal', 'ga', '갈라디아서', '갈'],
  eph: ['ephesians', 'eph', 'ephes', '에베소서', '엡'],
  phil: ['philippians', 'phil', 'php', 'pp', '빌립보서', '빌'],
  col: ['colossians', 'col', 'cl', '골로새서', '골'],
  '1thess': ['1thessalonians', '1thess', '1th', '1ts', '데살로니가전서', '살전'],
  '2thess': ['2thessalonians', '2thess', '2th', '2ts', '데살로니가후서', '살후'],
  '1tim': ['1timothy', '1tim', '1ti', '1tm', '디모데전서', '딤전'],
  '2tim': ['2timothy', '2tim', '2ti', '2tm', '디모데후서', '딤후'],
  titus: ['titus', 'tit', 'ti', '디도서', '딛'],
  phlm: ['philemon', 'phlm', 'phm', 'philem', '빌레몬서', '몬'],
  heb: ['hebrews', 'heb', 'he', '히브리서', '히'],
  james: ['james', 'jas', 'jam', 'jm', '야고보서', '약'],
  '1pet': ['1peter', '1pet', '1pe', '1pt', '베드로전서', '벧전'],
  '2pet': ['2peter', '2pet', '2pe', '2pt', '베드로후서', '벧후'],
  '1john': ['1john', '1jn', '1jhn', '요한일서', '요일', '요한1서', '1요한'],
  '2john': ['2john', '2jn', '2jhn', '요한이서', '요이', '요한2서', '2요한'],
  '3john': ['3john', '3jn', '3jhn', '요한삼서', '요삼', '요한3서', '3요한'],
  jude: ['jude', 'jud', 'jd', '유다서', '유'],
  rev: ['revelation', 'revelations', 'rev', 're', 'apocalypse', '요한계시록', '계시록', '계'],
});
const COUSIN_BOOK_ALIAS_TO_KEY = (() => {
  const map = new Map();
  for (const [key, aliases] of Object.entries(COUSIN_BOOK_ALIASES)) {
    map.set(key, key);
    for (const alias of aliases) map.set(alias, key);
  }
  return map;
})();
// 긴 제목·아티스트 안에 섞인 구절 표기(예: '조용히 건네받은 것 (1Cor 2:12)')을 찾는 스캔 패턴.
//  · 복수 절(범위 · 나열)을 단일 절로 붕괴시키지 않는다 — canonical 키의 `_` 와 일반 표기의 범위 구분자(- ~ – — ,)를 함께 읽는다.
const COUSIN_VERSE_KEY_SCAN_RE = /(?:[1-3]?[A-Za-z]{2,14})-\d{1,3}-\d{1,3}(?:_\d{1,3})*|(?:[1-3]\s*)?[A-Za-z]{2,15}\.?\s*\d{1,3}\s*[:.\-]\s*\d{1,3}(?:[-~–—,]\d{1,3})*|[가-힣]{1,6}\s*\d{1,3}\s*[:.\-장]\s*\d{1,3}(?:[-~–—,]\d{1,3})*\s*절?/g;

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

/** contentType 별 최대 허용 바이트 — 미디어 5MB · 자켓 2MB · .lrc 64KB */
function trackMaxBytesForContentType(contentType) {
  if (contentType.startsWith('image/')) return TRACK_IMAGE_MAX_BYTES;
  if (contentType === 'text/plain') return TRACK_TEXT_MAX_BYTES;
  return TRACK_MEDIA_MAX_BYTES;
}

/**
 * contentType 별 업로드 객체 Cache-Control.
 *  · 오디오·영상(audio/* · video/*)은 바이트 불변 → 'public, max-age=31536000' 유지.
 *  · 자켓 이미지(image/*) · .lrc(text/plain)는 같은 객체를 덮어쓸 수 있으므로 'public, no-cache' — 영구 낡은 캐시를 막는다.
 */
function trackUploadCacheControl(contentType) {
  if (contentType === 'text/plain' || contentType.startsWith('image/')) {
    return TRACK_REPLACEABLE_CACHE_CONTROL;
  }
  return TRACK_IMMUTABLE_CACHE_CONTROL;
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

/**
 * updateTrackMeta title 검증 — 필수 · 문자열 · trim 후 1~120자. 위반 시 invalid-argument.
 */
function validateTrackMetaTitle(value) {
  if (typeof value !== 'string') {
    throw new HttpsError('invalid-argument', 'title 은(는) 필수입니다.');
  }
  const trimmed = value.trim();
  if (trimmed.length < 1 || trimmed.length > TRACK_META_TITLE_MAX) {
    throw new HttpsError('invalid-argument', `title 은(는) 1~${TRACK_META_TITLE_MAX}자여야 합니다.`);
  }
  return trimmed;
}

/**
 * updateTrackMeta 선택 문자열 필드 검증 — 미지정/빈 값은 '' · 문자열만 허용 · trim 후 최대 maxLength 자.
 * 위반 시 invalid-argument.
 */
function normalizeTrackMetaOptionalText(value, fieldName, maxLength) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') {
    throw new HttpsError('invalid-argument', `${fieldName} 은(는) 문자열이어야 합니다.`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new HttpsError('invalid-argument', `${fieldName} 은(는) 최대 ${maxLength}자까지 입력할 수 있습니다.`);
  }
  return trimmed;
}

/**
 * updateTrackMeta 선택 필드 verseKey 검증 — 미지정·빈 값은 '' (기존처럼 재파생/미설정),
 * 값이 있으면 표준 키 패턴(1cor-2-12 · 1cor-2-12_13 · james-1-2_4)과 최대 길이를 검증한다.
 * 위반 시 invalid-argument.
 */
function normalizeTrackMetaVerseKey(value) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') {
    throw new HttpsError('invalid-argument', 'verseKey 은(는) 문자열이어야 합니다.');
  }
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.length > COUSIN_VERSE_KEY_MAX || !TRACK_META_VERSE_KEY_RE.test(trimmed)) {
    throw new HttpsError(
      'invalid-argument',
      `verseKey 는 1cor-2-12 · 1cor-2-12_13 형식(최대 ${COUSIN_VERSE_KEY_MAX}자)이어야 합니다.`,
    );
  }
  return trimmed;
}

/** tracks/{trackId} 문서 조회 — 없으면 null (삭제 정리는 허용 · 공개 범위 변경은 not-found) */
async function getTrackDocIfAny(trackId, db = getFirestore()) {
  const snap = await db.doc(`tracks/${trackId}`).get();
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
      cacheControl: trackUploadCacheControl(contentType),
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
 *  · 곡 소유자(authorUid === caller.uid): 기존 동작 그대로 — music/{uid}/{trackId}/ 객체 전부의
 *    customMetadata 를 { visibility, uid, trackId } 로 병렬 갱신 → { ok: true, trackId, visibility, updated, failed }.
 *  · 관리자 대행(2026-12-29 확장): 소유자가 아니어도 requireAdminWithProfile(Custom Claim admin === true ·
 *    email_verified === true · user_profile/{caller.uid}.roles 에 'admin') 통과 시 허용한다.
 *    → Storage music/{track.authorUid}/{trackId}/ 객체 metadata 갱신 + Firestore tracks/{trackId}.visibility 도
 *      Admin SDK 로 함께 갱신(클라이언트는 타인 곡 updateDoc 이 규칙상 막혀 있어 서버에서 반영) + [ADMIN AUDIT] 로그.
 *      meta/publicTracks.version 은 기존 onTrackWritten 트리거가 자동 증가시킨다.
 *      Storage 갱신이 일부라도 실패하면 Firestore visibility 는 바꾸지 않는다(trackUpdated: false).
 *  · tracks/{trackId} 문서가 없으면 not-found, 소유자도 관리자도 아니면 permission-denied.
 *  · 반환(소유자): { ok: true, trackId, visibility, updated, failed }
 *    반환(관리자 대행): { ok: true, success: true, adminAction: true, trackId, visibility, authorUid, updated, failed, trackUpdated }
 */
async function handleUpdateTrackVisibility(request, deps = {}) {
  const db = deps.db || getFirestore();
  const bucket = deps.bucket || getStorage().bucket();
  const log = deps.logger || {
    info: (...args) => console.log(...args),
    warn: (...args) => console.warn(...args),
    error: (...args) => console.error(...args),
  };
  const user = requireVerifiedUser(request);
  const data = (request && request.data) || {};
  const trackId = validateTrackId(data.trackId);
  const visibility = validateTrackVisibilityValue(data.visibility);

  const track = await getTrackDocIfAny(trackId, db);
  if (!track) {
    throw new HttpsError('not-found', '트랙을 찾을 수 없습니다.');
  }
  const isOwner = track.authorUid === user.uid;
  let adminCaller = null;
  if (!isOwner) {
    let caller = null;
    try {
      caller = await requireAdminWithProfile(request, { db });
    } catch (err) {
      if (err instanceof HttpsError && err.code === 'permission-denied') caller = null;
      else throw err;
    }
    if (!caller) {
      throw new HttpsError('permission-denied', '본인 트랙의 공개 범위만 바꿀 수 있습니다.');
    }
    adminCaller = caller;
  }

  const authorUid = typeof track.authorUid === 'string' ? track.authorUid.trim() : '';
  if (!authorUid || !TRACK_PATH_SEGMENT_RE.test(authorUid)) {
    throw new HttpsError('failed-precondition', '트랙 소유자 정보가 올바르지 않아 공개 범위를 바꿀 수 없습니다.');
  }
  const prefix = `${TRACK_MEDIA_ROOT}/${authorUid}/${trackId}/`;
  const [files] = await bucket.getFiles({ prefix });

  const results = await Promise.all(
    files.map(async (file) => {
      try {
        await file.setMetadata({ metadata: { visibility, uid: authorUid, trackId } });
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

  if (adminCaller) {
    const fromVisibility = typeof track.visibility === 'string' ? track.visibility : 'unknown';
    log.info(
      `[ADMIN AUDIT] admin ${adminCaller.email || ''} (${adminCaller.uid}) changed track ${trackId} visibility ${fromVisibility} -> ${visibility} (author ${authorUid})`,
    );
    let trackUpdated = false;
    if (failed.length === 0) {
      await db.collection('tracks').doc(trackId).update({ visibility });
      trackUpdated = true;
    }
    return {
      ok: true,
      success: true,
      adminAction: true,
      trackId,
      visibility,
      authorUid,
      updated,
      failed,
      trackUpdated,
    };
  }

  return { ok: true, trackId, visibility, updated, failed };
}

const updateTrackVisibility = onCall({ region: REGION, cors: CORS_ORIGINS }, handleUpdateTrackVisibility);

/**
 * 《DailyMusicPlayer》 곡 메타데이터(제목·아티스트·구절·팩·메모) 수정 핸들러(2026-12-30).
 *  · 로그인(request.auth.uid) 필수 — 없으면 HttpsError('unauthenticated').
 *  · trackId 검증 → tracks/{trackId} 문서 조회(없으면 not-found).
 *  · 권한: 작성자(data.authorUid === callerUid) 또는 관리자(requireAdminWithProfile — Custom Claim admin === true ·
 *    email_verified === true · user_profile/{callerUid}.roles 에 'admin' 포함). 그 외 permission-denied.
 *  · 화이트리스트 6필드만 수신·검증·정규화 — title(필수 · trim 1~120) · artist(≤80) · verseRef(≤120) · verseKey(선택 · 표준 키 패턴 ≤40) · pack(≤60) · memo(≤2000).
 *    authorUid · visibility · storagePaths · createdAt 같은 내부 필드는 절대 수신·변경하지 않는다.
 *  · verseKey — 명시 data.verseKey(패턴 통과 값)가 최우선이고, 없으면 공개 투영(getCousinPublicTracks)과 같은 파생 함수(bridgeExtractVerseKey)로
 *    새 필드에서 다시 계산해 저장한다(verseRef → artist → title → memo 순 · 파생 불가면 null).
 *  · revision 원자 증가 — 트랜잭션에서 current(정수 ≥1 · 없으면 1) + 1 → 최초 수정 시 2 저장.
 *  · updatedAt — 트랜잭션에서 한 번 정한 서버 시각(ms)을 문서에는 Timestamp.fromMillis(nowMs) · 응답에는 같은 ms 숫자로 돌려준다(1ms까지 일치).
 *  · 관리자가 타인 곡을 수정하면 [ADMIN AUDIT] 로그를 남긴다.
 *  · onTrackWritten 트리거가 meta/publicTracks.version +1 · 공개 곡 수 재집계를 자동 수행한다.
 *  · 반환: { success: true, trackId, revision, updatedAt(ms), verseRef, verseKey, pack, title, artist, memo }
 */
async function handleUpdateTrackMeta(request, deps = {}) {
  const db = deps.db || getFirestore();
  const log = deps.logger || {
    info: (...args) => console.log(...args),
    warn: (...args) => console.warn(...args),
    error: (...args) => console.error(...args),
  };

  const rawCallerUid = request && request.auth && request.auth.uid;
  const callerUid = typeof rawCallerUid === 'string' ? rawCallerUid.trim() : '';
  if (!callerUid) {
    throw new HttpsError('unauthenticated', '로그인이 필요합니다.');
  }
  const data = (request && request.data) || {};
  const trackId = validateTrackId(data.trackId);
  const trackRef = db.collection('tracks').doc(trackId);
  const token = (request && request.auth && request.auth.token) || {};
  const callerEmail = typeof token.email === 'string' ? token.email : '';

  const outcome = await db.runTransaction(async (tx) => {
    const snap = await tx.get(trackRef);
    const track =
      snap && snap.exists === true && typeof snap.data === 'function' ? snap.data() || {} : null;
    if (!track) {
      throw new HttpsError('not-found', '트랙을 찾을 수 없습니다.');
    }

    const authorUid = typeof track.authorUid === 'string' ? track.authorUid.trim() : '';
    let adminCaller = null;
    if (authorUid !== callerUid) {
      let caller = null;
      try {
        caller = await requireAdminWithProfile(request, { db });
      } catch (err) {
        if (err instanceof HttpsError && err.code === 'permission-denied') caller = null;
        else throw err;
      }
      if (!caller) {
        throw new HttpsError('permission-denied', '본인 또는 관리자만 곡 정보를 수정할 수 있습니다.');
      }
      adminCaller = caller;
    }

    // 화이트리스트 6필드만 수신·검증·정규화한다(그 외 요청 필드는 무시).
    const title = validateTrackMetaTitle(data.title);
    const artist = normalizeTrackMetaOptionalText(data.artist, 'artist', TRACK_META_ARTIST_MAX);
    const verseRef = normalizeTrackMetaOptionalText(data.verseRef, 'verseRef', TRACK_META_VERSE_REF_MAX);
    const explicitVerseKey = normalizeTrackMetaVerseKey(data.verseKey);
    const pack = normalizeTrackMetaOptionalText(data.pack, 'pack', TRACK_META_PACK_MAX);
    const memo = normalizeTrackMetaOptionalText(data.memo, 'memo', TRACK_META_MEMO_MAX);

    // verseKey — 명시 verseKey 가 최우선, 없으면 공개 투영과 같은 파생 함수로 새 필드에서 다시 계산한다.
    const verseKey = bridgeExtractVerseKey({ verseKey: explicitVerseKey, verseRef, artist, title, memo });
    const currentRevision =
      Number.isInteger(track.revision) && track.revision >= 1 ? track.revision : 1;
    const nextRevision = currentRevision + 1;
    // 문서 updatedAt 과 응답 updatedAt(ms)을 같은 값으로 고정해 클라이언트가 별도 시각을 만들지 않게 한다.
    const updatedAtMs = Date.now();

    tx.update(trackRef, {
      title,
      artist,
      verseRef,
      verseKey,
      pack,
      memo,
      revision: nextRevision,
      updatedAt: Timestamp.fromMillis(updatedAtMs),
    });

    return {
      adminCaller,
      authorUid,
      nextRevision,
      updatedAtMs,
      title,
      artist,
      verseRef,
      verseKey,
      pack,
      memo,
    };
  });

  if (outcome.adminCaller) {
    log.info(
      `[ADMIN AUDIT] admin ${outcome.adminCaller.email || callerEmail} (${outcome.adminCaller.uid || callerUid}) updated track ${trackId} meta (author ${outcome.authorUid}) — revision ${outcome.nextRevision}`,
    );
  }

  return {
    success: true,
    trackId,
    revision: outcome.nextRevision,
    updatedAt: outcome.updatedAtMs,
    verseRef: outcome.verseRef,
    verseKey: outcome.verseKey || '',
    pack: outcome.pack,
    title: outcome.title,
    artist: outcome.artist,
    memo: outcome.memo,
  };
}

const updateTrackMeta = onCall({ region: REGION, cors: CORS_ORIGINS }, handleUpdateTrackMeta);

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

/**
 * 공개 트랙 수 집계 — meta/publicTracks.count 정확 동기화용(onTrackWritten 전용, 2026-12-29).
 *  · 1순위: Firestore 집계 쿼리 where('visibility','==','public').count().get() → data().count (읽기 과금 최소).
 *  · 실패(집계 미지원·인덱스 오류 등) 시: 같은 조건 .get() 스냅샷 .size 폴백.
 *  · 둘 다 실패하면 throw → handleTrackWritten 이 version·count 를 쓰지 않고 재시도(retry: true).
 */
async function countPublicTracks(db) {
  const query = db.collection('tracks').where('visibility', '==', 'public');
  try {
    const agg = await query.count().get();
    const payload = agg && typeof agg.data === 'function' ? agg.data() : null;
    const value = payload ? payload.count : null;
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return value;
    throw new Error('invalid aggregate count result');
  } catch (aggErr) {
    console.error(
      'countPublicTracks aggregate failed, falling back to get():',
      aggErr && aggErr.message ? aggErr.message : aggErr,
    );
    const snap = await query.get();
    if (snap && typeof snap.size === 'number') return snap.size;
    return snap && Array.isArray(snap.docs) ? snap.docs.length : 0;
  }
}

/** Firestore 문서 스냅샷 → 데이터 객체(없음 · 삭제 · 조회 실패 시 null) */
function readEventDocData(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return null;
  if (snapshot.exists === false) return null;
  if (typeof snapshot.data !== 'function') return null;
  try {
    const data = snapshot.data();
    return data && typeof data === 'object' ? data : null;
  } catch (err) {
    return null;
  }
}

/**
 * 공개 곡 발행 알림 종류 판정 — 순수 함수.
 *  · 'created'   : 문서가 새로 생기면서 처음부터 visibility === 'public'
 *  · 'published' : 기존 비공개 문서가 visibility === 'public' 으로 전환
 *  · null        : 알림 대상 아님(이미 public 인 곡의 메타·제목·revision 수정 · public → private · 삭제 · private 신규)
 */
function resolveTrackPublishKind(beforeData, afterData) {
  if (!afterData || typeof afterData !== 'object') return null;
  if (afterData.visibility !== 'public') return null;
  if (!beforeData || typeof beforeData !== 'object') return 'created';
  if (beforeData.visibility !== 'public') return 'published';
  return null;
}

/** 공개 곡 발행 알림 발송 대상 여부(위 종류 판정의 boolean 래퍼) */
function shouldNotifyTrackPublished(beforeData, afterData) {
  return resolveTrackPublishKind(beforeData, afterData) !== null;
}

/** 텔레그램 HTML parse_mode 용 이스케이프 — & 를 먼저 바꾼다 */
function escapeTelegramHtml(value) {
  const text = value === undefined || value === null ? '' : String(value);
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** defineSecret 값 조회 — 배포 분석 단계 · 미설정이면 '' (값은 절대 로그에 남기지 않는다) */
function readTrackNotifySecretValue(secret) {
  try {
    const value = secret && typeof secret.value === 'function' ? secret.value() : '';
    return typeof value === 'string' ? value.trim() : '';
  } catch (err) {
    return '';
  }
}

/**
 * 공개 곡 발행 텔레그램 메시지(HTML) 조립 — 동적 문자열은 전부 escapeTelegramHtml 을 거친다.
 *  · 제목: 신규 생성 '🎵 새 공개 곡 등록' · 비공개→공개 '🌐 공개 전환'
 *  · 곡 제목 · 아티스트 · 성구(verseRef) · 팩(pack) · 공개 곡 수(count) · 브리지 버전(version, 있을 때만) · DailyMusicPlayer 링크
 */
function formatTrackPublishedMessage(input = {}) {
  const kind = input.kind === 'published' ? 'published' : 'created';
  const title = bridgeSafeString(input.title, TRACK_META_TITLE_MAX);
  const artist = bridgeSafeString(input.artist, TRACK_META_ARTIST_MAX);
  const verseRef = bridgeSafeString(input.verseRef, TRACK_META_VERSE_REF_MAX);
  const pack = bridgeSafeString(input.pack, TRACK_META_PACK_MAX);
  const trackId = bridgeSafeString(input.trackId, 80);
  const count =
    typeof input.count === 'number' && Number.isFinite(input.count) && input.count >= 0
      ? Math.floor(input.count)
      : null;
  const version = bridgeNormalizeTracksVersion(input.version);

  const heading = kind === 'published' ? '🌐 <b>공개 전환</b>' : '🎵 <b>새 공개 곡 등록</b>';
  const lines = [
    `${heading} — <b>DailyMusicPlayer</b>`,
    '━━━━━━━━━━━━━━━━━━',
    `• <b>제목</b>: ${title ? escapeTelegramHtml(title) : '(제목 없음)'}`,
  ];
  if (trackId) lines.push(`• <b>곡 ID</b>: <code>${escapeTelegramHtml(trackId)}</code>`);
  if (artist) lines.push(`• <b>아티스트</b>: ${escapeTelegramHtml(artist)}`);
  if (verseRef) lines.push(`• <b>성구</b>: ${escapeTelegramHtml(verseRef)}`);
  if (pack) lines.push(`• <b>팩</b>: ${escapeTelegramHtml(pack)}`);
  if (count !== null) lines.push(`• <b>공개 곡 수</b>: ${count}곡`);
  if (version !== null) lines.push(`• <b>브리지 버전</b>: ${escapeTelegramHtml(version)}`);
  lines.push('━━━━━━━━━━━━━━━━━━');
  lines.push(`🎧 <a href="${DAILY_MUSIC_PLAYER_URL}">DailyMusicPlayer 열기</a>`);
  return lines.join('\n');
}

/**
 * 텔레그램 sendMessage 발송 — 절대 throw 하지 않는다(5초 AbortController 타임아웃).
 * 반환: { sent: true } | { sent: false, reason: 'missing_config' | 'invalid_payload' | 'http_error' | 'timeout' | 'network_error' }
 *  · 토큰 · chat_id · URL 은 로그에 남기지 않는다.
 */
async function sendTelegramMessage(params = {}) {
  const token = typeof params.token === 'string' ? params.token.trim() : '';
  const chatId = typeof params.chatId === 'string' ? params.chatId.trim() : '';
  const text = typeof params.text === 'string' ? params.text : '';
  const logger = params.logger || console;
  const warn = logger && typeof logger.warn === 'function' ? logger.warn.bind(logger) : () => {};
  if (!token || !chatId) {
    warn('telegram notify skipped: TELEGRAM_BOT_TOKEN 또는 TELEGRAM_ADMIN_CHAT_ID 가 비어 있습니다.');
    return { sent: false, reason: 'missing_config' };
  }
  const fetchImpl = typeof params.fetch === 'function' ? params.fetch : typeof fetch === 'function' ? fetch : null;
  if (!text || !fetchImpl) {
    warn('telegram notify skipped: 메시지 또는 fetch 가 없습니다.');
    return { sent: false, reason: 'invalid_payload' };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TELEGRAM_NOTIFY_TIMEOUT_MS);
  try {
    const response = await fetchImpl(`${TELEGRAM_API_BASE}/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
      signal: controller.signal,
    });
    const ok =
      Boolean(response) &&
      (response.ok === true || (typeof response.status === 'number' && response.status >= 200 && response.status < 300));
    if (!ok) {
      warn(`telegram notify failed: HTTP ${response && typeof response.status === 'number' ? response.status : 'unknown'}`);
      return { sent: false, reason: 'http_error' };
    }
    return { sent: true };
  } catch (err) {
    const aborted = Boolean(err && (err.name === 'AbortError' || err.code === 'ABORT_ERR'));
    const label = err && (err.name || err.code) ? `${err.name || ''}${err.code ? `/${err.code}` : ''}` : 'Error';
    warn(`telegram notify failed: ${aborted ? 'timeout' : 'network_error'} (${label})`);
    return { sent: false, reason: aborted ? 'timeout' : 'network_error' };
  } finally {
    clearTimeout(timer);
  }
}

/** meta/publicTracks 갱신 뒤 실제 version 읽기 — 실패하면 null(메시지에서 생략) */
async function readPublicTracksVersionAfterWrite(db, logger) {
  try {
    const snap = await db.doc(COUSIN_PUBLIC_TRACKS_META_PATH).get();
    const data = snap && snap.exists === true && typeof snap.data === 'function' ? snap.data() : null;
    return bridgeNormalizeTracksVersion(data && data.version);
  } catch (err) {
    if (logger && typeof logger.warn === 'function') {
      logger.warn('onTrackWritten version read failed:', err && err.message ? err.message : err);
    }
    return null;
  }
}

/**
 * tracks/{trackId} 문서 생성·수정·삭제 트리거 — 사촌 앱 브리지 공급원 버전 증가 + 공개 곡 수 동기화(onTrackWritten, 2026-12-29).
 * 클라이언트의 쓰기 경로·권한과 무관하게 Admin SDK 로 meta/publicTracks.version 을 FieldValue.increment(1) 로 올리고
 * updatedAt 을 FieldValue.serverTimestamp() 로 갱신하며, 현재 공개 트랙 수(where visibility == 'public')를
 * count 필드에 정확히 다시 써 넣는다(문서가 없으면 merge 생성 → version 1).
 * 공개↔비공개 전환·생성·수정·삭제 어느 쓰기든 version 이 오르므로(과다 증가는 무해 · 누락 0) 브리지 응답의 version 이 바뀐다.
 * getCousinPublicTracks 가 이 version 을 함께 내려 사촌 앱이 캐시(tracks_meta)를 무효화하는 판단에 쓴다.
 * 2027-01-01: meta/publicTracks 갱신이 성공한 뒤에만, 🌐 공개 곡 신규 등록 · 비공개→공개 전환 시 텔레그램 알림을 보낸다.
 *   알림은 try/catch 로 격리해 어떤 실패도 throw 하지 않는다(retry: true 재시도 폭주 방지 · 결과 { ok: true, notified: false }).
 * @param {object} event onDocumentWritten 이벤트({ data: { before, after }, params: { trackId } })
 * @param {object} deps  테스트 주입용 — db · fetch · telegramToken · telegramChatId · logger(모두 선택)
 */
async function handleTrackWritten(event, deps = {}) {
  const db = deps.db || getFirestore();
  const logger = deps.logger || console;
  const beforeData = readEventDocData(event && event.data ? event.data.before : null);
  const afterData = readEventDocData(event && event.data ? event.data.after : null);
  let count = null;
  try {
    // tracks 컬렉션 변경 시에만 도는 트리거이므로 집계 쿼리 1회로 공개 곡 수를 정확히 맞춘다.
    count = await countPublicTracks(db);
    await db
      .doc(COUSIN_PUBLIC_TRACKS_META_PATH)
      .set(
        { version: FieldValue.increment(1), updatedAt: FieldValue.serverTimestamp(), count },
        { merge: true },
      );
  } catch (err) {
    console.error('onTrackWritten failed:', err && err.message ? err.message : err);
    throw err;
  }

  // ↓ 부가 알림 — meta/publicTracks 갱신 성공 뒤에만 실행하고, 어떤 실패도 throw 하지 않는다.
  const kind = resolveTrackPublishKind(beforeData, afterData);
  if (!kind) return { ok: true, notified: false, reason: 'not_published' };
  try {
    const version = await readPublicTracksVersionAfterWrite(db, logger);
    const trackId =
      event && event.params && typeof event.params.trackId === 'string'
        ? event.params.trackId
        : afterData && typeof afterData.trackId === 'string'
          ? afterData.trackId
          : '';
    const text = formatTrackPublishedMessage({
      kind,
      trackId,
      title: afterData.title,
      artist: afterData.artist,
      verseRef: afterData.verseRef,
      pack: afterData.pack,
      count,
      version,
    });
    const telegramToken =
      typeof deps.telegramToken === 'string' ? deps.telegramToken : readTrackNotifySecretValue(TELEGRAM_BOT_TOKEN);
    const telegramChatId =
      typeof deps.telegramChatId === 'string' ? deps.telegramChatId : readTrackNotifySecretValue(TELEGRAM_ADMIN_CHAT_ID);
    const result = await sendTelegramMessage({
      token: telegramToken,
      chatId: telegramChatId,
      text,
      fetch: deps.fetch,
      logger,
    });
    if (!result.sent) {
      return { ok: true, notified: false, reason: result.reason || 'send_failed' };
    }
    return { ok: true, notified: true, kind, version, count };
  } catch (err) {
    if (logger && typeof logger.warn === 'function') {
      logger.warn('onTrackWritten telegram notify failed:', err && err.message ? err.message : err);
    }
    return { ok: true, notified: false, reason: 'notify_error' };
  }
}

// retry: true — 일시적 실패로 버전 증가가 누락되지 않도록 재시도한다(증가가 중복돼도 단조 증가일 뿐 무해).
//  · 화살표 래퍼로 감싸 프레임워크가 두 번째 인자를 넘겨도 deps 로 오인하지 않게 한다.
//  · 텔레그램 알림은 handleTrackWritten 안에서 try/catch 로 격리(실패해도 throw 없음).
const onTrackWritten = onDocumentWritten(
  {
    document: 'tracks/{trackId}',
    region: REGION,
    retry: true,
    secrets: [TELEGRAM_BOT_TOKEN, TELEGRAM_ADMIN_CHAT_ID],
  },
  (event) => handleTrackWritten(event),
);

/* ------------------------------------------------------------------ *
 * 사촌 앱(《DailyBibleTouch60》) 연동 브리지 — getCousinPublicTracks · getCousinTrackMedia
 *  · 서버-대-서버 전용: `x-bridge-key` 헤더를 DMP_BRIDGE_KEY 시크릿과 상수시간 비교한다.
 *  · 불일치 · 누락 · 시크릿 미설정은 모두 같은 401 로 응답하고 상세 원인을 내보내지 않는다.
 *  · CORS 옵션을 주지 않아(onRequest 기본값) 임의 Origin 을 반사하지 않는다.
 * ------------------------------------------------------------------ */

/** 공개 투영용 문자열 — 문자열일 때만 trim 후 길이 상한으로 자른다 */
function bridgeSafeString(value, maxLength) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLength);
}

/** Firestore Timestamp · Date · ISO 문자열 · 밀리초 숫자 → ISO 8601 문자열(해석 불가면 null) */
function bridgeIsoTimestamp(value) {
  if (value === null || value === undefined) return null;
  let date = null;
  if (typeof value === 'string') {
    const ms = Date.parse(value);
    if (Number.isFinite(ms)) date = new Date(ms);
  } else if (value instanceof Date) {
    date = value;
  } else if (typeof value === 'object') {
    if (typeof value.toDate === 'function') {
      try {
        const converted = value.toDate();
        if (converted instanceof Date) date = converted;
      } catch (err) {
        date = null;
      }
    } else if (typeof value.seconds === 'number' && Number.isFinite(value.seconds)) {
      const nanos = typeof value.nanoseconds === 'number' && Number.isFinite(value.nanoseconds) ? value.nanoseconds : 0;
      date = new Date(value.seconds * 1000 + Math.floor(nanos / 1e6));
    }
  } else if (typeof value === 'number' && Number.isFinite(value)) {
    date = new Date(value);
  }
  if (!date || Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

/** tracks/{id}.storagePaths[key] 문자열 추출(없으면 '') */
function bridgeStoragePathOf(data, key) {
  const paths = data && data.storagePaths;
  if (!paths || typeof paths !== 'object' || Array.isArray(paths)) return '';
  const value = paths[key];
  return typeof value === 'string' ? value.trim() : '';
}

/** 파일 경로의 소문자 확장자 */
function bridgeExtOf(filePath) {
  const base = String(filePath || '').split('/').pop() || '';
  const dot = base.lastIndexOf('.');
  return dot >= 0 ? base.slice(dot + 1).toLowerCase() : '';
}

/** 트랙 미디어 MIME — 저장 경로 확장자 우선, 없으면 mediaType 폴백 */
function bridgeMimeTypeForTrack(data) {
  const mediaPath = bridgeStoragePathOf(data, 'media');
  if (mediaPath) {
    const mime = COUSIN_MEDIA_MIME_BY_EXT[bridgeExtOf(mediaPath)];
    if (mime) return mime;
  }
  if (data && data.mediaType === 'video') return 'video/mp4';
  if (data && data.mediaType === 'audio') return 'audio/mpeg';
  return null;
}

/** 구절 표기 — 명시 필드(verseRef) 우선, 없으면 artist · title · memo 에서 패턴 추출 */
function bridgeExtractVerseRef(data) {
  const explicit = bridgeSafeString(data && data.verseRef, COUSIN_VERSE_REF_MAX);
  if (explicit) return explicit;
  const fields = [data && data.artist, data && data.title, data && data.memo];
  for (const field of fields) {
    if (typeof field !== 'string' || !field) continue;
    const match = COUSIN_VERSE_REF_RE.exec(field);
    if (match && match[1]) return bridgeSafeString(match[1], COUSIN_VERSE_REF_MAX);
  }
  return null;
}

/** 곡 팩 표기 — 명시 필드(pack · packId) 우선, 없으면 artist · memo · title 에서 tms 패턴 추출 */
function bridgeExtractPack(data) {
  const explicit = bridgeSafeString(
    data && (data.pack || data.packId) ? data.pack || data.packId : '',
    COUSIN_PACK_MAX,
  );
  if (explicit) return explicit;
  const fields = [data && data.artist, data && data.memo, data && data.title];
  for (const field of fields) {
    if (typeof field !== 'string' || !field) continue;
    const match = COUSIN_PACK_RE.exec(field);
    if (match) return `tms${match[1]}-${match[2]}`;
  }
  return null;
}

/** 검색어·표기 비교용 정규화 — 소문자 + 공백·구두점·기호 제거 ('1 Corinthians 2:12' → '1corinthians212') */
function bridgeNormalizeSearchText(value) {
  if (typeof value !== 'string') return '';
  return value.toLowerCase().normalize('NFC').replace(/[\s\p{P}\p{S}]+/gu, '');
}

/**
 * 구절 표기 → 표준 verseKey(영문 소문자 책 코드-장-절, 예: 1cor-2-12 · 1john-5-13 · john-1-12 · rev-3-20).
 * ① 이미 표준 키 형태(1cor-2-12 · 복수 절 1cor-2-12_13)이거나 ② 일반 표기(1 Corinthians 2:12 · 1Cor2:12 · 1 Cor. 2:12 · 고전 2:12 · 고전 2장 12절 · 1 Corinthians 2:12-13)일 때
 * 아는 책 이름 별칭표(COUSIN_BOOK_ALIAS_TO_KEY)와 일치할 때만 키를 돌려준다(아니면 null).
 * 복수 절은 DBT60 정본 후보 형식(`_` 로 이어 붙임 — 예: 1cor-2-12_13 · james-1-2_4)으로 돌려주어 단일 절로 붕괴하지 않는다.
 */
function parseCousinVerseKey(input) {
  if (typeof input !== 'string') return null;
  const raw = input.normalize('NFC').trim();
  if (!raw) return null;
  const canonical = /^([1-3]?[a-z]{2,14})-(\d{1,3})-(\d{1,3}(?:_\d{1,3})*)$/.exec(raw.toLowerCase());
  if (canonical) {
    const bookKey = COUSIN_BOOK_ALIAS_TO_KEY.get(canonical[1]);
    if (bookKey) {
      const verses = canonical[3].split('_').map((n) => Number(n)).join('_');
      return `${bookKey}-${Number(canonical[2])}-${verses}`;
    }
  }
  let text = raw.toLowerCase();
  text = text.replace(/^(first|1st)\s*\.?\s*/i, '1 ');
  text = text.replace(/^(second|2nd)\s*\.?\s*/i, '2 ');
  text = text.replace(/^(third|3rd)\s*\.?\s*/i, '3 ');
  text = text.replace(/^(iii|ii|i)(?=[\s.])/i, (match) => String(match.length));
  text = text.replace(/[.．]/g, '').replace(/\s+/g, '');
  const match = /^((?:[1-3])?[a-z가-힣]+?)(\d{1,3})(?:[:.·\-]|장)(\d{1,3}(?:[-~–—,_]\d{1,3})*)절?$/.exec(text);
  if (!match) return null;
  const bookKey = COUSIN_BOOK_ALIAS_TO_KEY.get(match[1]);
  if (!bookKey) return null;
  const verses = match[3].split(/[-~–—,_]/).map((n) => Number(n)).join('_');
  return `${bookKey}-${Number(match[2])}-${verses}`;
}

/** 문자열 전체 또는 안에 섞인 구절 표기에서 첫 표준 verseKey 를 찾는다. */
function extractCousinVerseKeyFromText(input) {
  if (typeof input !== 'string') return null;
  const raw = input.normalize('NFC').trim();
  if (!raw) return null;
  const whole = parseCousinVerseKey(raw);
  if (whole) return whole;
  COUSIN_VERSE_KEY_SCAN_RE.lastIndex = 0;
  let scanned = 0;
  let match;
  while ((match = COUSIN_VERSE_KEY_SCAN_RE.exec(raw)) !== null && scanned < 8) {
    scanned += 1;
    const key = parseCousinVerseKey(match[0]);
    if (key) return key;
    if (match.index === COUSIN_VERSE_KEY_SCAN_RE.lastIndex) COUSIN_VERSE_KEY_SCAN_RE.lastIndex += 1;
  }
  return null;
}

/**
 * 표준 verseKey — 명시 data.verseKey 우선, 없으면 verseRef · artist · title · memo 에서 영문 표준 키 파생.
 * 명시 값이 해석 불가지만 키 모양(a-z0-9 + 하이픈)이면 소문자 그대로 쓴다.
 */
function bridgeExtractVerseKey(data) {
  if (!data || typeof data !== 'object') return null;
  const explicit = bridgeSafeString(data.verseKey, COUSIN_VERSE_KEY_MAX);
  if (explicit) {
    const normalized = extractCousinVerseKeyFromText(explicit);
    if (normalized) return normalized;
    const lower = explicit.toLowerCase();
    if (/^[a-z0-9]+(?:-[a-z0-9_]+){1,3}$/.test(lower)) return lower;
  }
  const fields = [data.verseRef, data.artist, data.title, data.memo];
  for (const field of fields) {
    if (typeof field !== 'string' || !field) continue;
    const key = extractCousinVerseKeyFromText(field);
    if (key) return key;
  }
  return null;
}

/**
 * 공개 트랙 문서 → 사촌 앱 공개 투영(엄격한 화이트리스트 · 14필드 · revision 포함).
 * 비공개(visibility !== 'public') 문서는 null.
 * 소유자 내부 필드(authorUid · uid · email · storagePaths · audioUrl/jacketUrl/lrcUrl · lrc · memo 원문)는 절대 포함하지 않는다.
 */
function projectPublicTrack(docId, data) {
  if (!data || typeof data !== 'object' || data.visibility !== 'public') return null;
  const id = bridgeSafeString(docId, 80);
  if (!id) return null;
  const hasMedia =
    !!bridgeStoragePathOf(data, 'media') ||
    !!bridgeSafeString(data.audioUrl, 1) ||
    !!bridgeSafeString(data.videoUrl, 1);
  const hasJacket = !!bridgeStoragePathOf(data, 'jacket') || !!bridgeSafeString(data.jacketUrl, 1);
  const hasLyrics =
    !!bridgeStoragePathOf(data, 'lrc') ||
    !!bridgeSafeString(data.lrc, 1) ||
    !!bridgeSafeString(data.lrcUrl, 1);
  const durationRaw = data.durationSec;
  const durationSec =
    typeof durationRaw === 'number' && Number.isFinite(durationRaw) && durationRaw >= 0 && durationRaw <= 86400
      ? durationRaw
      : null;
  const createdAt = bridgeIsoTimestamp(data.createdAt);
  const updatedAt = bridgeIsoTimestamp(data.updatedAt) || createdAt;
  // 곡별 revision — updateTrackMeta 가 원자 증가 · 미수정 기존 곡(필드 없음/잘못된 값)은 1 로 투영한다.
  const revision = Number.isInteger(data.revision) && data.revision >= 1 ? data.revision : 1;
  return {
    id,
    title: bridgeSafeString(data.title, COUSIN_TITLE_MAX),
    artist: bridgeSafeString(data.artist, COUSIN_ARTIST_MAX),
    verseRef: bridgeExtractVerseRef(data),
    verseKey: bridgeExtractVerseKey(data),
    pack: bridgeExtractPack(data),
    durationSec,
    isDark: data.isDark === true,
    mimeType: hasMedia ? bridgeMimeTypeForTrack(data) : null,
    hasJacket,
    hasLyrics,
    createdAt,
    updatedAt,
    revision,
  };
}

/** 런타임 시크릿 DMP_BRIDGE_KEY 값(미설정 · 배포 단계면 '') */
function getBridgeSecretValue() {
  try {
    const value = DMP_BRIDGE_KEY.value();
    return typeof value === 'string' ? value : '';
  } catch (err) {
    return '';
  }
}

/** x-bridge-key 헤더 — Express 는 소문자로 정규화하지만 대소문자 변형도 방어적으로 찾는다(배열 · 비문자열은 빈 값). */
function readBridgeKeyHeader(req) {
  const headers = (req && req.headers) || {};
  let raw = headers['x-bridge-key'];
  if (raw === undefined) {
    for (const key of Object.keys(headers)) {
      if (key.toLowerCase() === 'x-bridge-key') {
        raw = headers[key];
        break;
      }
    }
  }
  return typeof raw === 'string' ? raw : '';
}

/**
 * 브리지 키 비교 — 길이 사전 체크 + SHA-256 digest 에 대한 crypto.timingSafeEqual.
 * 빈 값(헤더 누락 · 시크릿 미설정)은 false → 호출부에서 401.
 */
function isBridgeKeyValid(provided, expected) {
  if (typeof provided !== 'string' || typeof expected !== 'string') return false;
  if (!provided || !expected) return false;
  const lengthsMatch = provided.length === expected.length;
  const providedDigest = crypto.createHash('sha256').update(provided, 'utf8').digest();
  const expectedDigest = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(providedDigest, expectedDigest) && lengthsMatch;
}

/** 요청 인증 — x-bridge-key == DMP_BRIDGE_KEY (불일치 · 누락 · 시크릿 미설정 모두 false) */
function isAuthorizedBridgeRequest(req) {
  const expected = getBridgeSecretValue();
  if (!expected) return false;
  const provided = readBridgeKeyHeader(req);
  if (!provided) return false;
  return isBridgeKeyValid(provided, expected);
}

/** 브리지 JSON 응답 — Content-Type · Cache-Control(성공 private, max-age=300 · 오류 no-store) */
function sendBridgeJson(res, statusCode, body, cacheControl) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', cacheControl || 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(body));
}

/** 저장 경로 → Firebase Storage 토큰 없는 공개 다운로드 주소(DMP 클라이언트 firebaseStorageUrl 과 동일 형식) */
function buildPublicStorageUrl(bucketName, objectPath) {
  return (
    'https://firebasestorage.googleapis.com/v0/b/' +
    encodeURIComponent(bucketName) +
    '/o/' +
    encodeURIComponent(objectPath) +
    '?alt=media'
  );
}

/** FIREBASE_CONFIG 환경변수에서 버킷 이름 폴백 */
function readStorageBucketFromEnv() {
  try {
    const config = JSON.parse(process.env.FIREBASE_CONFIG || '{}');
    return typeof config.storageBucket === 'string' ? config.storageBucket : '';
  } catch (err) {
    return '';
  }
}

/**
 * 요청한 trackId 의 공개 Storage 객체 경로만 허용한다.
 * tracks/{trackId}.storagePaths.{media|jacket|lrc} 가 music/{authorUid}/{trackId}/{fileName} 형식이고
 * 경로의 trackId · authorUid 가 문서와 일치할 때만 그 경로를 돌려준다(아니면 '' → 404).
 */
function resolveCousinMediaObjectPath(trackId, kind, data) {
  const key = COUSIN_MEDIA_KIND_TO_PATH_KEY[kind];
  if (!key) return '';
  const raw = bridgeStoragePathOf(data, key);
  if (!raw || raw.length > 300 || raw.includes('..') || raw.includes('//')) return '';
  const match = COUSIN_TRACK_MEDIA_PATH_RE.exec(raw);
  if (!match) return '';
  const pathAuthorUid = match[1];
  const pathTrackId = match[2];
  if (pathTrackId !== trackId) return '';
  const docAuthorUid = data && typeof data.authorUid === 'string' ? data.authorUid.trim() : '';
  if (docAuthorUid && pathAuthorUid !== docAuthorUid) return '';
  return raw;
}

/**
 * POST 본문 JSON 객체 읽기 — req.body 가 이미 파싱된 객체·문자열이면 그것을 쓰고,
 * 아니면 스트림을 최대 8KB 만 읽어 JSON.parse 한다. 실패 · 비객체는 null(검색어 없음 = 전체 목록).
 */
async function readBridgeJsonBody(req) {
  if (!req) return null;
  const body = req.body;
  if (body !== undefined && body !== null) {
    if (typeof body === 'object' && !Array.isArray(body)) return body;
    if (typeof body === 'string') {
      try {
        const parsed = JSON.parse(body);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
      } catch (err) {
        return null;
      }
    }
    return null;
  }
  if (typeof req.on !== 'function' || req.readableEnded === true) return null;
  return new Promise((resolve) => {
    const chunks = [];
    let size = 0;
    let settled = false;
    const done = (value) => {
      if (!settled) {
        settled = true;
        resolve(value);
      }
    };
    req.on('data', (chunk) => {
      if (settled) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
      size += buf.length;
      if (size > COUSIN_REQUEST_BODY_MAX_BYTES) {
        done(null);
        return;
      }
      chunks.push(buf);
    });
    req.on('end', () => {
      if (settled) return;
      const text = Buffer.concat(chunks).toString('utf8').trim();
      if (!text) {
        done(null);
        return;
      }
      try {
        const parsed = JSON.parse(text);
        done(parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null);
      } catch (err) {
        done(null);
      }
    });
    req.on('error', () => done(null));
    req.on('aborted', () => done(null));
  });
}

/** 선택형 검색어 q 정규화 — 문자열만 수용, trim 후 최대 120자. 빈 문자열 · null · 비문자열 · 미지정은 '' (전체 목록). */
function normalizeCousinQuery(raw) {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, COUSIN_QUERY_MAX).trim();
}

/** GET ?q=... 또는 POST { q } 에서 검색어 읽기(POST 본문 q → 없으면 query.q 폴백). */
async function readCousinQuery(req) {
  const method = String((req && req.method) || 'GET').toUpperCase();
  let raw = null;
  if (method === 'POST') {
    const body = await readBridgeJsonBody(req);
    if (body && Object.prototype.hasOwnProperty.call(body, 'q')) {
      if (body.q === null) return '';
      if (typeof body.q === 'string') raw = body.q;
    }
  }
  if (raw === null) {
    const query = (req && req.query) || {};
    if (typeof query.q === 'string') raw = query.q;
  }
  return normalizeCousinQuery(raw);
}

/**
 * 정규화 like '%q%' 필터.
 *  · q 에서 표준 verseKey 가 파생되면 track.verseKey === qKey 완전 일치를 우선 인정한다.
 *  · 공백·구두점 제거 소문자 haystack(verseKey · verseRef · pack · title · artist)에 normalizedQ 가 includes 되는지 검사.
 *  · '1Cor2:12' ↔ '1 Corinthians 2:12' ↔ '1cor-2-12' 가 서로 매칭된다(verseKey 일치 + 정규화 비교).
 *  · q 가 없거나 빈 문자열·구두점뿐이면(정규화 결과 빈 값) 전체 목록을 그대로 돌려준다.
 */
function filterCousinTracksByQuery(tracks, rawQuery) {
  const list = Array.isArray(tracks) ? tracks : [];
  const query = normalizeCousinQuery(rawQuery);
  if (!query) return list.slice();
  const qKey = extractCousinVerseKeyFromText(query);
  const normalizedQ = bridgeNormalizeSearchText(query);
  if (!qKey && !normalizedQ) return list.slice();
  return list.filter((track) => {
    if (!track) return false;
    if (qKey && track.verseKey === qKey) return true;
    if (!normalizedQ) return false;
    const haystack = bridgeNormalizeSearchText(
      [track.verseKey, track.verseRef, track.pack, track.title, track.artist]
        .filter((value) => typeof value === 'string' && value)
        .join(' '),
    );
    return haystack.includes(normalizedQ);
  });
}

/** meta/publicTracks.version 정규화 — 0 이상 유한 숫자(문자열 숫자는 숫자로) · 그 밖의 비어 있지 않은 문자열은 그대로(64자). */
function bridgeNormalizeTracksVersion(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) return raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (/^\d+$/.test(trimmed)) return Number(trimmed);
    return trimmed.slice(0, 64);
  }
  return null;
}

/** meta/publicTracks 가 없거나 읽지 못했을 때 공개 트랙 전체의 id+updatedAt 으로 만든 결정적 폴백 버전(없으면 '0'). */
function bridgeFallbackTracksVersion(tracks) {
  const list = Array.isArray(tracks) ? tracks : [];
  if (list.length === 0) return '0';
  const basis = list
    .map((track) => `${track && track.id ? track.id : ''}:${track && track.updatedAt ? track.updatedAt : ''}`)
    .join('|');
  const digest = crypto.createHash('sha256').update(basis, 'utf8').digest('hex').slice(0, 16);
  return `tracks-${digest}`;
}

/** 내부 공급원 버전 읽기 — meta/publicTracks.version 우선, 없거나 읽기 오류면 tracks 기반 폴백 해시. */
async function readCousinPublicTracksVersion(db, tracks) {
  try {
    const snap = await db.doc(COUSIN_PUBLIC_TRACKS_META_PATH).get();
    const data = snap && snap.exists === true && typeof snap.data === 'function' ? snap.data() : null;
    const normalized = bridgeNormalizeTracksVersion(data && data.version);
    if (normalized !== null) return normalized;
  } catch (err) {
    console.error('readCousinPublicTracksVersion failed:', err && err.message ? err.message : err);
  }
  return bridgeFallbackTracksVersion(tracks);
}

/**
 * getCousinPublicTracks 핸들러 — GET(또는 POST).
 * x-bridge-key 검증 → Firestore tracks 에서 visibility == 'public' 최신순 최대 500건 조회
 * → 서버 2차 필터(data.visibility === 'public') → 공개 투영(14필드 · verseKey · revision 포함)
 * → 선택형 q(?q=... 또는 POST { q }) 정규화 like '%q%' 필터
 * → meta/publicTracks.version 과 함께 { version, tracks } 반환.
 */
async function handleGetCousinPublicTracks(req, res) {
  if (!isAuthorizedBridgeRequest(req)) {
    sendBridgeJson(res, 401, { ok: false, error: 'unauthorized' });
    return;
  }
  const method = String((req && req.method) || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    sendBridgeJson(res, 405, { ok: false, error: 'method_not_allowed' });
    return;
  }
  try {
    const db = getFirestore();
    const searchQuery = await readCousinQuery(req);
    const snap = await db
      .collection('tracks')
      .where('visibility', '==', 'public')
      .orderBy('createdAt', 'desc')
      .limit(COUSIN_PUBLIC_TRACKS_LIMIT)
      .get();
    const docs = snap && Array.isArray(snap.docs) ? snap.docs : [];
    const projected = [];
    for (const doc of docs) {
      const data = doc && typeof doc.data === 'function' ? doc.data() : null;
      // 서버 2차 필터 — 쿼리 결과에 비공개 문서가 섞여도 절대 내보내지 않는다.
      if (!data || data.visibility !== 'public') continue;
      const track = projectPublicTrack(doc.id, data);
      if (track) projected.push(track);
    }
    const version = await readCousinPublicTracksVersion(db, projected);
    const tracks = filterCousinTracksByQuery(projected, searchQuery);
    sendBridgeJson(res, 200, { version, tracks }, COUSIN_TRACKS_JSON_CACHE_CONTROL);
  } catch (err) {
    console.error('getCousinPublicTracks failed:', err && err.message ? err.message : err);
    sendBridgeJson(res, 500, { ok: false, error: 'internal_error' });
  }
}

/**
 * getCousinTrackMedia 핸들러 — GET ?trackId=...&kind=audio|jacket|lyrics.
 *  · trackId `^[A-Za-z0-9_-]{4,64}$` · kind 화이트리스트 검증(위반 400)
 *  · 트랙 문서 없음 · visibility !== 'public' · 저장 경로 없음/위험 · 객체 없음 · 객체 metadata.visibility == 'private' → 모두 같은 404
 *  · 런타임 SA 에 iam.serviceAccounts.signBlob 이 없어 v4 signed URL 을 만들 수 없다(createTrackUploadUrl 과 같은 제약).
 *    공개 트랙 객체는 Storage 규칙상 토큰 없는 공개 URL 로 읽히므로(DMP 클라이언트 firebaseStorageUrl 과 동일 패턴)
 *    공개 URL 을 돌려주고 expiresAt 은 null 로 둔다(URL 자체는 만료되지 않으며 응답 Cache-Control private, max-age=300).
 */
async function handleGetCousinTrackMedia(req, res) {
  if (!isAuthorizedBridgeRequest(req)) {
    sendBridgeJson(res, 401, { ok: false, error: 'unauthorized' });
    return;
  }
  const method = String((req && req.method) || 'GET').toUpperCase();
  if (method !== 'GET') {
    res.setHeader('Allow', 'GET');
    sendBridgeJson(res, 405, { ok: false, error: 'method_not_allowed' });
    return;
  }
  const query = (req && req.query) || {};
  const trackId = typeof query.trackId === 'string' ? query.trackId : '';
  if (!COUSIN_TRACK_ID_RE.test(trackId)) {
    sendBridgeJson(res, 400, { ok: false, error: 'invalid_track_id' });
    return;
  }
  const kind = typeof query.kind === 'string' ? query.kind : '';
  if (!COUSIN_MEDIA_KINDS.includes(kind)) {
    sendBridgeJson(res, 400, { ok: false, error: 'invalid_kind' });
    return;
  }
  try {
    const track = await getTrackDocIfAny(trackId);
    if (!track || track.visibility !== 'public') {
      sendBridgeJson(res, 404, { ok: false, error: 'not_found' });
      return;
    }
    const objectPath = resolveCousinMediaObjectPath(trackId, kind, track);
    if (!objectPath) {
      sendBridgeJson(res, 404, { ok: false, error: 'not_found' });
      return;
    }
    const bucket = getStorage().bucket();
    let metadata;
    try {
      [metadata] = await bucket.file(objectPath).getMetadata();
    } catch (err) {
      if (isStorageNotFoundError(err)) {
        sendBridgeJson(res, 404, { ok: false, error: 'not_found' });
        return;
      }
      throw err;
    }
    const custom = (metadata && metadata.metadata) || {};
    if (custom.visibility === 'private') {
      sendBridgeJson(res, 404, { ok: false, error: 'not_found' });
      return;
    }
    const bucketName =
      (bucket && typeof bucket.name === 'string' && bucket.name) || readStorageBucketFromEnv() || '';
    if (!bucketName) {
      throw new Error('storage bucket name unavailable');
    }
    const contentType =
      (metadata && typeof metadata.contentType === 'string' && metadata.contentType.trim().toLowerCase()) ||
      COUSIN_MEDIA_MIME_BY_EXT[bridgeExtOf(objectPath)] ||
      'application/octet-stream';
    const sizeRaw = Number(metadata && metadata.size);
    const sizeBytes = Number.isFinite(sizeRaw) && sizeRaw >= 0 ? sizeRaw : null;
    sendBridgeJson(
      res,
      200,
      {
        url: buildPublicStorageUrl(bucketName, objectPath),
        expiresAt: null,
        contentType,
        sizeBytes,
      },
      COUSIN_JSON_CACHE_CONTROL,
    );
  } catch (err) {
    console.error('getCousinTrackMedia failed:', err && err.message ? err.message : err);
    sendBridgeJson(res, 500, { ok: false, error: 'internal_error' });
  }
}

// 서버-대-서버 전용 — cors 옵션을 주지 않아(onRequest 기본값 false) CORS 헤더를 발행하지 않는다.
const getCousinPublicTracks = onRequest(
  { region: REGION, secrets: [DMP_BRIDGE_KEY], memory: '256MiB', timeoutSeconds: 30 },
  handleGetCousinPublicTracks,
);

const getCousinTrackMedia = onRequest(
  { region: REGION, secrets: [DMP_BRIDGE_KEY], memory: '256MiB', timeoutSeconds: 30 },
  handleGetCousinTrackMedia,
);

/* ------------------------------------------------------------------ *
 * 《DailyMusicPlayer》 곡별 동적 OG 카드 — dmpShareOg (onRequest · 2027-01-02)
 *  · 공유 링크 ?track={trackId}&lang=ko|en|ja → 크롤러(Kakao/Slack/iMessage/X/Discord/Telegram)에는 곡별 OG 메타(music.song),
 *    사람 브라우저에는 <meta http-equiv="refresh"> + location.replace + 클릭 가능한 <a> 로 앱의 해당 곡으로 즉시 이동.
 *  · visibility === 'public' 인 트랙만 곡 메타를 쓰고, 비공개 · 미존재 · 오류 · 잘못된 입력은 앱 기본 OG 로 폴백한다
 *    (비공개 제목·가사·자켓 절대 노출 금지 · 항상 HTTP 200 — 404 는 크롤러가 OG 카드 자체를 버린다).
 *  · 모든 동적 문자열은 HTML attribute/text 이스케이프(escapeOgHtml) · 리다이렉트 URL 은 encodeURIComponent(trackId) 로만 구성한다.
 *  · 공개 곡 응답 Cache-Control public, max-age=300, s-maxage=600 · 폴백/오류는 public, max-age=60.
 * ------------------------------------------------------------------ */

// 이 공유 엔드포인트의 정식 URL(og:url 정본) — 요청 Host 헤더를 쓰지 않아 Host 주입을 차단한다.
const DMP_SHARE_OG_ENDPOINT = `https://${REGION}-joshua-24f46.cloudfunctions.net/dmpShareOg`;
const DMP_SHARE_OG_FALLBACK_IMAGE = 'https://githubjoshuapark.github.io/DailyMusicPlayer/og-image.png';
const DMP_SHARE_OG_FALLBACK_IMAGE_WIDTH = 1200;
const DMP_SHARE_OG_FALLBACK_IMAGE_HEIGHT = 630;
const DMP_SHARE_OG_SITE_NAME = 'Daily Music Player';
const DMP_SHARE_OG_TRACK_ID_RE = /^[A-Za-z0-9_-]{1,80}$/;
const DMP_SHARE_OG_LANGS = Object.freeze(['ko', 'en', 'ja']);
const DMP_SHARE_OG_DEFAULT_LANG = 'ko';
const DMP_SHARE_OG_LOCALE_BY_LANG = Object.freeze({ ko: 'ko_KR', en: 'en_US', ja: 'ja_JP' });
const DMP_SHARE_OG_JACKET_URL_MAX = 2048;
const DMP_SHARE_OG_CACHE_PUBLIC = 'public, max-age=300, s-maxage=600';
const DMP_SHARE_OG_CACHE_FALLBACK = 'public, max-age=60';
const DMP_SHARE_OG_TEXT = Object.freeze({
  ko: Object.freeze({
    appTitle: 'Daily Music Player — 자켓 · 싱크 가사 뮤직 플레이어',
    appDescription:
      '자켓 이미지와 실시간 싱크 가사로 듣는 데일리 뮤직 플레이어. 오늘의 찬양 한 곡을 가사 따라 바로 재생해요.',
    songDescription: '자켓 이미지와 실시간 싱크 가사로 듣는 오늘의 한 곡',
    openApp: 'Daily Music Player 에서 듣기',
  }),
  en: Object.freeze({
    appTitle: 'Daily Music Player — Cover art & synced-lyrics music player',
    appDescription:
      "A daily music player with cover art and real-time synced lyrics. Play today's song right along with the lyrics.",
    songDescription: "Today's song with cover art and real-time synced lyrics",
    openApp: 'Listen on Daily Music Player',
  }),
  ja: Object.freeze({
    appTitle: 'Daily Music Player — ジャケットと同期歌詞のミュージックプレーヤー',
    appDescription:
      'ジャケット画像とリアルタイム同期歌詞で聴くデイリー・ミュージックプレーヤー。今日の一曲を歌詞に合わせてすぐ再生。',
    songDescription: 'ジャケット画像とリアルタイム同期歌詞で聴く今日の一曲',
    openApp: 'Daily Music Player で聴く',
  }),
});

/** HTML attribute/text 이스케이프 — & < > " ' 를 전부 엔티티로 바꿔 XSS 를 차단한다. */
function escapeOgHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** <script> 안의 JS 문자열 리터럴 — JSON.stringify 후 < > & U+2028/2029 를 이스케이프해 </script> 탈출을 막는다. */
function escapeOgJsString(value) {
  return JSON.stringify(String(value))
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

/** lang 정규화 — ko | en | ja 만 허용, 그 밖(미지정 · 대문자 · 임의 문자열)은 ko. */
function normalizeDmpShareOgLang(raw) {
  if (typeof raw !== 'string') return DMP_SHARE_OG_DEFAULT_LANG;
  const value = raw.trim().toLowerCase();
  return DMP_SHARE_OG_LANGS.includes(value) ? value : DMP_SHARE_OG_DEFAULT_LANG;
}

/** 쿼리 track(우선) 또는 id(폴백) → 형식이 맞는 trackId 만 돌려준다(아니면 '' → 기본 OG 폴백). */
function resolveDmpShareOgTrackId(query) {
  if (!query || typeof query !== 'object') return '';
  const raw = typeof query.track === 'string' ? query.track : typeof query.id === 'string' ? query.id : '';
  const value = raw.trim();
  return DMP_SHARE_OG_TRACK_ID_RE.test(value) ? value : '';
}

/** 자켓 URL — HTTPS(`https://`) 이고 공백·제어문자·따옴표가 없는 URL 만 허용(아니면 '' → 기본 og-image). */
function sanitizeDmpShareOgJacketUrl(raw) {
  if (typeof raw !== 'string') return '';
  const value = raw.trim();
  if (!value || value.length > DMP_SHARE_OG_JACKET_URL_MAX) return '';
  if (!value.startsWith('https://')) return '';
  if (/[\s\u0000-\u001f\u007f"'<>\\]/.test(value)) return '';
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:') return '';
    return value;
  } catch (err) {
    return '';
  }
}

/**
 * 트랙 문서 → 공개 OG 표시 모델. visibility === 'public' + 비어 있지 않은 title 일 때만 객체를 돌려주고 아니면 null.
 * 비공개 · 잘못된 문서에서는 제목 · 아티스트 · 구절 · 자켓 어느 것도 꺼내지 않는다.
 */
function resolveDmpShareOgTrack(data) {
  if (!data || typeof data !== 'object' || data.visibility !== 'public') return null;
  const title = bridgeSafeString(data.title, COUSIN_TITLE_MAX);
  if (!title) return null;
  const artist = bridgeSafeString(data.artist, COUSIN_ARTIST_MAX);
  const verseRef = bridgeSafeString(bridgeExtractVerseRef(data), COUSIN_VERSE_REF_MAX);
  const jacketUrl = sanitizeDmpShareOgJacketUrl(data.jacketUrl);
  return { title, artist, verseRef, jacketUrl };
}

/**
 * OG HTML 문서 생성 — track 이 null 이면 앱 기본 OG(og:type website · 폴백 이미지 1200×630 · 앱 홈으로 이동).
 * track 이 있으면 music.song OG(제목 · 아티스트 · 구절 · 자켓) + `DailyMusicPlayer/?track={trackId}` 로 이동.
 */
function buildDmpShareOgHtml(options) {
  const opts = options || {};
  const lang = normalizeDmpShareOgLang(opts.lang);
  const text = DMP_SHARE_OG_TEXT[lang];
  const track = opts.track && typeof opts.track === 'object' && opts.track.title ? opts.track : null;
  const rawTrackId = typeof opts.trackId === 'string' ? opts.trackId.trim() : '';
  const trackId = DMP_SHARE_OG_TRACK_ID_RE.test(rawTrackId) ? rawTrackId : '';
  const isSong = !!track;
  const ogType = isSong ? 'music.song' : 'website';
  const title = isSong ? `${track.title} — ${DMP_SHARE_OG_SITE_NAME}` : text.appTitle;
  const descriptionParts = [];
  if (isSong) {
    if (track.artist) descriptionParts.push(track.artist);
    if (track.verseRef) descriptionParts.push(track.verseRef);
    descriptionParts.push(text.songDescription);
  } else {
    descriptionParts.push(text.appDescription);
  }
  const description = descriptionParts.join(' · ');
  const usesJacket = isSong && !!track.jacketUrl;
  const image = usesJacket ? track.jacketUrl : DMP_SHARE_OG_FALLBACK_IMAGE;
  const ogUrl = isSong && trackId ? `${DMP_SHARE_OG_ENDPOINT}?track=${encodeURIComponent(trackId)}` : DMP_SHARE_OG_ENDPOINT;
  const appTarget =
    isSong && trackId ? `${DAILY_MUSIC_PLAYER_URL}?track=${encodeURIComponent(trackId)}` : DAILY_MUSIC_PLAYER_URL;
  const e = escapeOgHtml;
  const lines = [
    '<!doctype html>',
    `<html lang="${e(lang)}">`,
    '<head>',
    '<meta charset="utf-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    `<title>${e(title)}</title>`,
    `<meta name="description" content="${e(description)}" />`,
    `<meta property="og:type" content="${e(ogType)}" />`,
    `<meta property="og:site_name" content="${e(DMP_SHARE_OG_SITE_NAME)}" />`,
    `<meta property="og:locale" content="${e(DMP_SHARE_OG_LOCALE_BY_LANG[lang])}" />`,
    `<meta property="og:title" content="${e(title)}" />`,
    `<meta property="og:description" content="${e(description)}" />`,
    `<meta property="og:image" content="${e(image)}" />`,
  ];
  if (!usesJacket) {
    lines.push(`<meta property="og:image:width" content="${DMP_SHARE_OG_FALLBACK_IMAGE_WIDTH}" />`);
    lines.push(`<meta property="og:image:height" content="${DMP_SHARE_OG_FALLBACK_IMAGE_HEIGHT}" />`);
  }
  lines.push(
    `<meta property="og:image:alt" content="${e(isSong ? `${track.title} — ${DMP_SHARE_OG_SITE_NAME}` : DMP_SHARE_OG_SITE_NAME)}" />`,
    `<meta property="og:url" content="${e(ogUrl)}" />`,
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:title" content="${e(title)}" />`,
    `<meta name="twitter:description" content="${e(description)}" />`,
    `<meta name="twitter:image" content="${e(image)}" />`,
    `<meta http-equiv="refresh" content="0;url=${e(appTarget)}" />`,
    '</head>',
    '<body>',
    `<p><a href="${e(appTarget)}">${e(text.openApp)}</a></p>`,
    `<script>location.replace(${escapeOgJsString(appTarget)});</script>`,
    '</body>',
    '</html>',
    '',
  );
  return lines.join('\n');
}

/** tracks/{trackId} 문서 읽기 — 없으면 null(호출부에서 기본 OG 폴백). */
async function loadDmpShareOgTrack(trackId) {
  const db = getFirestore();
  const snap = await db.doc(`tracks/${trackId}`).get();
  if (!snap || snap.exists !== true) return null;
  return typeof snap.data === 'function' ? snap.data() : null;
}

/** OG HTML 응답 — 항상 HTTP 200 · text/html; charset=utf-8 · Cache-Control 명시. */
function sendDmpShareOgHtml(res, html, cacheControl) {
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', cacheControl || DMP_SHARE_OG_CACHE_FALLBACK);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(html);
}

/**
 * dmpShareOg 핸들러 — GET/HEAD ?track=|id={trackId}&lang=ko|en|ja.
 * 형식 검증 → 공개 곡이면 Firestore tracks/{trackId} 조회(visibility === 'public' 만 사용) → OG HTML 응답.
 * 미지정 · 형식 불일치 · 미존재 · 비공개 · 조회 오류는 모두 같은 앱 기본 OG 폴백(비공개 정보 0건 노출 · HTTP 200).
 * deps.loadTrack 은 로컬 단위 테스트용 선택 주입이며 프로덕션 호출(onRequest)에서는 쓰이지 않는다.
 */
async function handleDmpShareOg(req, res, deps) {
  const method = String((req && req.method) || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    res.statusCode = 405;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.end('Method Not Allowed');
    return;
  }
  const query = (req && req.query) || {};
  const lang = normalizeDmpShareOgLang(query.lang);
  const trackId = resolveDmpShareOgTrackId(query);
  let track = null;
  if (trackId) {
    const loadTrack = deps && typeof deps.loadTrack === 'function' ? deps.loadTrack : loadDmpShareOgTrack;
    try {
      const data = await loadTrack(trackId);
      track = resolveDmpShareOgTrack(data);
    } catch (err) {
      console.error('dmpShareOg track lookup failed:', err && err.message ? err.message : err);
      track = null;
    }
  }
  const html = buildDmpShareOgHtml({ lang, trackId, track });
  sendDmpShareOgHtml(res, html, track ? DMP_SHARE_OG_CACHE_PUBLIC : DMP_SHARE_OG_CACHE_FALLBACK);
}

// 공개 OG 카드 엔드포인트 — 누구나 여는 공유 페이지라 cors: true(자격 증명 없음 · 공개 곡 메타만).
const dmpShareOg = onRequest(
  { region: REGION, cors: true, memory: '256MiB', timeoutSeconds: 30 },
  handleDmpShareOg,
);

/* ------------------------------------------------------------------ *
 * 관리자 전용 사용자 관리 — listUsersByAdmin · deleteUserAccountByAdmin (2026-12-29)
 *  · 권한 이중 검증(requireAdminWithProfile): requireAdmin(Custom Claim admin === true · email_verified)
 *    + Firestore user_profile/{callerUid}.roles 에 'admin' 포함.
 *  · 보호 가드: ① 관리자 본인(caller.uid) 삭제 금지 ② 대상이 admin(Custom Claim 또는 user_profile.roles)이면 삭제 금지
 *  · 완전 삭제 순서: Storage(essays/{uid}/ · music/{uid}/) → Firestore(essays·tracks(+comments) → 타인 콘텐츠 comments(인덱스 없으면 부모 순회 폴백)
 *    → pbsc/{uid}(templates·containers·objectives·reviews) → user_profile/{uid}) → Firebase Auth(auth.deleteUser)
 *  · RTDB: joshua-24f46 RTDB 루트에는 공개 읽기 전용 `/i18n` 만 있고 사용자별(`users/{uid}` 등) 노드가 없다 → 삭제 대상 0건(해당 없음)
 *  · 기존 트리거(onEssayDeleted · onTrackDeleted · onTrackWritten)와 멱등하게 공존한다.
 * ------------------------------------------------------------------ */

const USER_PROFILE_COLLECTION = 'user_profile';
const PBSC_COLLECTION = 'pbsc';
const ADMIN_LIST_PAGE_SIZE = 1000;
const ADMIN_LIST_MAX_PAGES = 50;
const ADMIN_DELETE_BATCH_SIZE = 400;
const ADMIN_DELETE_UID_RE = /^[A-Za-z0-9_-]{1,128}$/;
const ADMIN_USER_STORAGE_ROOTS = Object.freeze(['essays', 'music']);
const ADMIN_SYNC_MATCHED = 'matched';
const ADMIN_SYNC_AUTH_ONLY = 'auth_only';
const ADMIN_SYNC_PROFILE_ONLY = 'profile_only';

/** 이메일 정규화 — 소문자 · 앞뒤 공백 제거 */
function normalizeAdminEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

/** roles 배열에 'admin' 이 포함되는지 */
function rolesIncludeAdmin(roles) {
  return Array.isArray(roles) && roles.some((role) => String(role) === 'admin');
}

/** roles 배열을 문자열 배열로 복사 */
function rolesFromClaimList(rawRoles) {
  return Array.isArray(rawRoles) ? rawRoles.map(String) : [];
}

/** Auth 사용자 레코드의 customAttributes(JSON 문자열) → 객체 */
function parseAuthCustomClaims(record) {
  const raw = record && record.customAttributes;
  if (typeof raw !== 'string' || !raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (err) {
    return {};
  }
}

/**
 * 관리자 권한 이중 검증 — requireAdmin(Custom Claim) + user_profile/{uid}.roles 에 'admin'.
 * user_profile 문서가 없거나 roles 에 'admin' 이 없으면 HttpsError('permission-denied').
 */
async function requireAdminWithProfile(request, options = {}) {
  const db = options.db || getFirestore();
  const admin = requireAdmin(request);
  const snap = await db.collection(USER_PROFILE_COLLECTION).doc(admin.uid).get();
  const profile =
    snap && snap.exists && typeof snap.data === 'function' ? snap.data() || {} : null;
  if (!profile) {
    throw new HttpsError('permission-denied', 'Admin 권한이 필요합니다. (프로필 없음)', {
      reason: 'admin_required',
    });
  }
  const profileRoles = rolesFromClaimList(profile.roles);
  if (!profileRoles.includes('admin')) {
    throw new HttpsError('permission-denied', 'Admin 권한이 필요합니다. (프로필 관리자 역할 없음)', {
      reason: 'admin_required',
    });
  }
  return Object.assign({}, admin, { profileRoles });
}

/** Firebase Auth 전체 사용자 — listUsers(1000) 페이지 루프(최대 50페이지 = 50,000명 안전 상한) */
async function listAllAuthUsers(auth) {
  const users = [];
  let pageToken;
  for (let page = 0; page < ADMIN_LIST_MAX_PAGES; page += 1) {
    const result = await auth.listUsers(ADMIN_LIST_PAGE_SIZE, pageToken);
    const batch = result && Array.isArray(result.users) ? result.users : [];
    for (const user of batch) users.push(user);
    pageToken = result && result.pageToken;
    if (!pageToken) break;
  }
  return users;
}

function adminDateRank(value) {
  if (typeof value !== 'string' || !value) return 0;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : 0;
}

/** 정렬: 본인 → 관리자 → 최근 로그인/가입 최신순 → 이메일 오름차순 */
function sortAdminUsers(users) {
  return users.sort((a, b) => {
    if (a.isSelf !== b.isSelf) return a.isSelf ? -1 : 1;
    if (a.isAdmin !== b.isAdmin) return a.isAdmin ? -1 : 1;
    const aRank = adminDateRank(a.latestLoginDt || a.lastSignInTime || a.createdAt);
    const bRank = adminDateRank(b.latestLoginDt || b.lastSignInTime || b.createdAt);
    if (aRank !== bRank) return bRank - aRank;
    return String(a.email || a.uid).localeCompare(String(b.email || b.uid));
  });
}

/**
 * listUsersByAdmin 핸들러 — Firebase Auth 전체 사용자 + Firestore user_profile 전체 문서 병합.
 * 반환: { summary: { authCount, profileCount, matchedCount, authOnlyCount, profileOnlyCount, adminCount }, users }
 */
async function handleListUsersByAdmin(request, deps = {}) {
  const db = deps.db || getFirestore();
  const auth = deps.auth || getAuth();
  const caller = await requireAdminWithProfile(request, { db });

  const [authUsers, profileSnap] = await Promise.all([
    listAllAuthUsers(auth),
    db.collection(USER_PROFILE_COLLECTION).get(),
  ]);
  const profileDocs = profileSnap && Array.isArray(profileSnap.docs) ? profileSnap.docs : [];

  const merged = new Map();
  for (const record of authUsers) {
    const uid = record && typeof record.uid === 'string' ? record.uid : '';
    if (!uid) continue;
    const claims = parseAuthCustomClaims(record);
    const metadata = (record && record.metadata) || {};
    const createdAt = bridgeIsoTimestamp(metadata.creationTime);
    merged.set(uid, {
      uid,
      email: normalizeAdminEmail(record.email),
      displayName: typeof record.displayName === 'string' ? record.displayName : '',
      disabled: record.disabled === true,
      emailVerified: record.emailVerified === true,
      roles: rolesFromClaimList(claims.roles),
      claimAdmin: claims.admin === true,
      hasAuth: true,
      hasProfile: false,
      profileRoles: [],
      profileEmail: '',
      profileEmailVerified: false,
      joinedDt: createdAt,
      latestLoginDt: bridgeIsoTimestamp(metadata.lastSignInTime),
      createdAt,
      lastSignInTime: bridgeIsoTimestamp(metadata.lastSignInTime),
    });
  }
  for (const doc of profileDocs) {
    const uid = doc && typeof doc.id === 'string' ? doc.id : '';
    if (!uid) continue;
    const data = typeof doc.data === 'function' ? doc.data() || {} : {};
    const profileRoles = rolesFromClaimList(data.roles);
    const profileEmail = normalizeAdminEmail(data.email);
    let entry = merged.get(uid);
    if (!entry) {
      const joined = bridgeIsoTimestamp(data.joinedDt);
      entry = {
        uid,
        email: profileEmail,
        displayName: '',
        disabled: false,
        emailVerified: data.isEmailVerified === true,
        roles: [],
        claimAdmin: false,
        hasAuth: false,
        hasProfile: true,
        profileRoles: [],
        profileEmail: '',
        profileEmailVerified: false,
        joinedDt: joined,
        latestLoginDt: bridgeIsoTimestamp(data.latestLoginDt),
        createdAt: bridgeIsoTimestamp(data.createdAt) || joined,
        lastSignInTime: null,
      };
      merged.set(uid, entry);
    }
    entry.hasProfile = true;
    entry.profileRoles = profileRoles;
    entry.profileEmail = profileEmail;
    entry.profileEmailVerified = data.isEmailVerified === true;
    // Auth 기준값 우선 — joinedDt 는 Auth.creationTime 이 있을 때만 유지하고(없을 때만 profile 사용),
    // latestLoginDt 는 Auth.lastSignInTime 과 profile.latestLoginDt 중 더 최신 시각을 채택한다.
    // (user_profile.latestLoginDt 는 옛 날짜로 남아 있을 수 있어 무조건 덮어쓰면 최신 로그인이 가려진다.)
    const profileJoined = bridgeIsoTimestamp(data.joinedDt);
    if (profileJoined && !entry.joinedDt) entry.joinedDt = profileJoined;
    const profileLatest = bridgeIsoTimestamp(data.latestLoginDt);
    if (profileLatest && adminDateRank(profileLatest) > adminDateRank(entry.latestLoginDt)) {
      entry.latestLoginDt = profileLatest;
    }
  }

  const users = [];
  const summary = {
    authCount: authUsers.length,
    profileCount: profileDocs.length,
    matchedCount: 0,
    authOnlyCount: 0,
    profileOnlyCount: 0,
    adminCount: 0,
  };
  for (const entry of merged.values()) {
    const syncStatus =
      entry.hasAuth && entry.hasProfile
        ? ADMIN_SYNC_MATCHED
        : entry.hasAuth
          ? ADMIN_SYNC_AUTH_ONLY
          : ADMIN_SYNC_PROFILE_ONLY;
    if (syncStatus === ADMIN_SYNC_MATCHED) summary.matchedCount += 1;
    else if (syncStatus === ADMIN_SYNC_AUTH_ONLY) summary.authOnlyCount += 1;
    else summary.profileOnlyCount += 1;

    const isAdmin = entry.claimAdmin === true || rolesIncludeAdmin(entry.profileRoles);
    if (isAdmin) summary.adminCount += 1;
    users.push({
      uid: entry.uid,
      email: entry.email || entry.profileEmail || '',
      displayName: entry.displayName,
      disabled: entry.disabled,
      emailVerified: entry.hasAuth ? entry.emailVerified : entry.profileEmailVerified,
      roles: entry.hasProfile ? entry.profileRoles : entry.roles,
      hasAuth: entry.hasAuth,
      hasProfile: entry.hasProfile,
      isAdmin,
      isSelf: entry.uid === caller.uid,
      syncStatus,
      joinedDt: entry.joinedDt || null,
      latestLoginDt: entry.latestLoginDt || null,
      createdAt: entry.createdAt || null,
      lastSignInTime: entry.lastSignInTime || null,
    });
  }

  return { summary, users: sortAdminUsers(users) };
}

/** Storage 접두사(essays/{uid}/ · music/{uid}/) 파일 수 사전 집계 후 deleteFiles({ prefix, force: true }) */
async function deleteStoragePrefixAndCount(bucket, prefix) {
  const listed = await bucket.getFiles({ prefix });
  const files = Array.isArray(listed) ? listed[0] : [];
  const count = Array.isArray(files) ? files.length : 0;
  await bucket.deleteFiles({ prefix, force: true });
  return count;
}

/** 내가 쓴 글/곡 문서 — 문서마다 recursiveDelete 로 서브컬렉션(comments)까지 함께 삭제 */
async function deleteOwnedContentWithComments(db, collectionName, uid) {
  const snap = await db.collection(collectionName).where('authorUid', '==', uid).get();
  const docs = snap && Array.isArray(snap.docs) ? snap.docs : [];
  for (const doc of docs) {
    await db.recursiveDelete(doc.ref);
  }
  return docs.length;
}

/** 컬렉션 그룹 인덱스(comments.authorUid · COLLECTION_GROUP) 부재 오류인지 판별 */
function isMissingCollectionGroupIndexError(err) {
  const code = err && err.code !== undefined ? String(err.code) : '';
  const message = String((err && err.message) || err || '');
  return (
    code === '9' ||
    code.includes('FAILED_PRECONDITION') ||
    message.includes('FAILED_PRECONDITION') ||
    /requires (an? )?(COLLECTION_GROUP\w* )?index/i.test(message) ||
    message.includes('COLLECTION_GROUP')
  );
}

/** 타인 글/곡에 남긴 내 댓글 — 댓글 서브컬렉션 보유 부모(essays · tracks)를 순회해 authorUid == uid 댓글 수집 */
async function collectAuthoredCommentsViaParentScan(db, uid) {
  const found = [];
  for (const parent of ['essays', 'tracks']) {
    const parentSnap = await db.collection(parent).get();
    const parents = parentSnap && Array.isArray(parentSnap.docs) ? parentSnap.docs : [];
    for (const parentDoc of parents) {
      const commentSnap = await parentDoc.ref.collection('comments').where('authorUid', '==', uid).get();
      const docs = commentSnap && Array.isArray(commentSnap.docs) ? commentSnap.docs : [];
      for (const doc of docs) found.push(doc);
    }
  }
  return found;
}

/** 댓글 문서 목록을 400개 단위 배치로 나눠 삭제한 수를 반환 */
async function deleteCommentDocsInChunks(db, docs) {
  let deleted = 0;
  for (let i = 0; i < docs.length; i += ADMIN_DELETE_BATCH_SIZE) {
    const chunk = docs.slice(i, i + ADMIN_DELETE_BATCH_SIZE);
    const batch = db.batch();
    for (const doc of chunk) batch.delete(doc.ref);
    await batch.commit();
    deleted += chunk.length;
  }
  return deleted;
}

/**
 * 타인 글/곡에 남긴 내 댓글 삭제 — 400개 청크 배치.
 *  · 우선 collectionGroup('comments').where('authorUid','==',uid) 로 한 번에 조회한다.
 *  · comments.authorUid COLLECTION_GROUP 인덱스가 아직 없어 FAILED_PRECONDITION 이 나면
 *    부모(essays · tracks) 순회 + 하위 comments where(authorUid == uid)(COLLECTION 단일 필드 인덱스) 로 같은 결과를 얻는다.
 */
async function deleteAuthoredCommentsInChunks(db, uid) {
  let docs = null;
  if (typeof db.collectionGroup === 'function') {
    try {
      const snap = await db.collectionGroup('comments').where('authorUid', '==', uid).get();
      docs = snap && Array.isArray(snap.docs) ? snap.docs : [];
    } catch (err) {
      if (!isMissingCollectionGroupIndexError(err)) throw err;
      docs = null;
    }
  }
  if (docs === null) {
    docs = await collectAuthoredCommentsViaParentScan(db, uid);
  }
  return deleteCommentDocsInChunks(db, docs);
}

/** pbsc/{uid} 하위 트리(templates · containers · containers/{periodKey}/objectives · reviews) + 루트 문서 수 집계 */
async function countPbscTree(db, uid) {
  const rootRef = db.collection(PBSC_COLLECTION).doc(uid);
  const listDocs = async (ref) => {
    const snap = await ref.get();
    return snap && Array.isArray(snap.docs) ? snap.docs : [];
  };
  let count = 0;
  const rootSnap = await rootRef.get();
  if (rootSnap && rootSnap.exists) count += 1;
  const [templates, containers, reviews] = await Promise.all([
    listDocs(rootRef.collection('templates')),
    listDocs(rootRef.collection('containers')),
    listDocs(rootRef.collection('reviews')),
  ]);
  count += templates.length + containers.length + reviews.length;
  for (const container of containers) {
    const objectives = await listDocs(container.ref.collection('objectives'));
    count += objectives.length;
  }
  return count;
}

/**
 * deleteUserAccountByAdmin 핸들러 — 대상 사용자의 Storage · Firestore · Auth 데이터 완전 삭제.
 * 입력: { uid: string, confirmEmail?: string }
 * 반환: { success: true, deletedUid, deletedEmail, counts: { storageEssays, storageMusic, essays, tracks, comments, pbscDeleted, profileDeleted, authDeleted } }
 */
async function handleDeleteUserAccountByAdmin(request, deps = {}) {
  const db = deps.db || getFirestore();
  const auth = deps.auth || getAuth();
  const bucket = deps.bucket || getStorage().bucket();
  const log = deps.logger || {
    info: (...args) => console.log(...args),
    warn: (...args) => console.warn(...args),
    error: (...args) => console.error(...args),
  };
  const caller = await requireAdminWithProfile(request, { db });

  const data = (request && request.data) || {};
  if (typeof data.uid !== 'string' || !data.uid.trim()) {
    throw new HttpsError('invalid-argument', '삭제할 대상 사용자 uid 가 필요합니다.', {
      reason: 'invalid_uid',
    });
  }
  const uid = data.uid.trim();
  if (!ADMIN_DELETE_UID_RE.test(uid)) {
    throw new HttpsError('invalid-argument', 'uid 형식이 올바르지 않습니다.', {
      reason: 'invalid_uid',
    });
  }
  if (uid === caller.uid) {
    throw new HttpsError('failed-precondition', '관리자 본인 계정은 삭제할 수 없습니다.', {
      reason: 'self_delete',
    });
  }
  let confirmEmail;
  if (
    Object.prototype.hasOwnProperty.call(data, 'confirmEmail') &&
    data.confirmEmail !== undefined &&
    data.confirmEmail !== null
  ) {
    if (typeof data.confirmEmail !== 'string') {
      throw new HttpsError('invalid-argument', '확인 이메일 형식이 올바르지 않습니다.', {
        reason: 'invalid_confirm_email',
      });
    }
    confirmEmail = normalizeAdminEmail(data.confirmEmail);
  }

  let authUser = null;
  try {
    authUser = await auth.getUser(uid);
  } catch (err) {
    if (!err || err.code !== 'auth/user-not-found') throw err;
  }
  const profileSnap = await db.collection(USER_PROFILE_COLLECTION).doc(uid).get();
  const profileExists = Boolean(profileSnap && profileSnap.exists);
  const profile =
    profileExists && typeof profileSnap.data === 'function' ? profileSnap.data() || {} : null;
  if (!authUser && !profileExists) {
    throw new HttpsError('not-found', '대상 사용자를 찾을 수 없습니다.', {
      reason: 'target_not_found',
    });
  }
  const claims = (authUser && authUser.customClaims) || {};
  if (claims.admin === true || rolesIncludeAdmin(profile && profile.roles)) {
    throw new HttpsError('permission-denied', '관리자 계정은 강제 탈퇴/삭제할 수 없습니다.', {
      reason: 'admin_target',
    });
  }
  const targetEmail =
    normalizeAdminEmail(authUser && authUser.email) || normalizeAdminEmail(profile && profile.email);
  if (confirmEmail !== undefined) {
    if (!targetEmail || confirmEmail !== targetEmail) {
      throw new HttpsError('invalid-argument', '확인 이메일이 일치하지 않습니다.', {
        reason: 'email_mismatch',
      });
    }
  }

  // 감사 로그 — 누가 · 누구를 · 어떤 이메일로 요청했는지만 남긴다(토큰·시크릿 금지).
  log.info(
    `[ADMIN AUDIT] admin ${caller.email || ''} (${caller.uid}) deleting user ${targetEmail || '(no email)'} (${uid})`,
  );

  const counts = {
    storageEssays: 0,
    storageMusic: 0,
    essays: 0,
    tracks: 0,
    comments: 0,
    pbscDeleted: 0,
    profileDeleted: 0,
    authDeleted: 0,
  };
  try {
    // 1) Firebase Storage — essays/{uid}/ · music/{uid}/
    counts.storageEssays = await deleteStoragePrefixAndCount(
      bucket,
      `${ADMIN_USER_STORAGE_ROOTS[0]}/${uid}/`,
    );
    counts.storageMusic = await deleteStoragePrefixAndCount(
      bucket,
      `${ADMIN_USER_STORAGE_ROOTS[1]}/${uid}/`,
    );

    // 2) Firestore — 내 글/곡(문서 + comments 서브컬렉션) → 타인 콘텐츠에 남긴 내 댓글 → pbsc/{uid} → user_profile/{uid}
    counts.essays = await deleteOwnedContentWithComments(db, 'essays', uid);
    counts.tracks = await deleteOwnedContentWithComments(db, 'tracks', uid);
    counts.comments = await deleteAuthoredCommentsInChunks(db, uid);
    const pbscTotal = await countPbscTree(db, uid);
    if (pbscTotal > 0) {
      await db.recursiveDelete(db.collection(PBSC_COLLECTION).doc(uid));
    }
    counts.pbscDeleted = pbscTotal;
    if (profileExists) {
      await db.collection(USER_PROFILE_COLLECTION).doc(uid).delete();
      counts.profileDeleted = 1;
    }

    // 3) Realtime Database — joshua-24f46 RTDB 에는 사용자별 노드가 없다(공개 읽기 전용 /i18n 뿐) → 해당 없음(0건)

    // 4) Firebase Auth — auth.deleteUser(uid) · auth/user-not-found 는 안전 통과
    try {
      await auth.deleteUser(uid);
      counts.authDeleted = 1;
    } catch (err) {
      if (!err || err.code !== 'auth/user-not-found') throw err;
    }
  } catch (err) {
    log.error(
      `[ADMIN AUDIT] deletion failed for ${uid}: ${err && err.message ? err.message : err}`,
    );
    if (err instanceof HttpsError) throw err;
    throw new HttpsError('internal', '사용자 계정 삭제 처리 중 오류가 발생했습니다.', {
      reason: 'internal_error',
    });
  }

  log.info(
    `[ADMIN AUDIT] deleted user ${targetEmail || '(no email)'} (${uid}) counts=${JSON.stringify(counts)}`,
  );
  return { success: true, deletedUid: uid, deletedEmail: targetEmail, counts };
}

/* ------------------------------------------------------------------ *
 * 관리자 전용 트랙(곡) · 관련 데이터 삭제 — deleteSongAndEtcByAdmin (2026-12-29)
 *  · requireAdminWithProfile 이중 검증(Custom Claim admin + user_profile.roles admin) · 입력 { trackId }
 *  · Storage music/{authorUid}/{trackId}/ 전체(파일 수 사전 집계) → tracks/{trackId}/comments 수 집계
 *    → db.recursiveDelete(tracks/{trackId}) (문서 + comments 서브컬렉션)
 *  · 문서에 music/{authorUid}/{trackId}/ 밖의 storagePaths 가 섞여 있어도 절대 지우지 않는다(프리픽스 안전 가드).
 *  · 기존 트리거와 멱등하게 공존한다 — onTrackDeleted(댓글·고아 파일 정리 반복은 no-op) ·
 *    onTrackWritten(meta/publicTracks.version 자동 증가는 의도된 동작).
 * ------------------------------------------------------------------ */

/** tracks/{trackId}.storagePaths 값 중 music/{authorUid}/{trackId}/ 프리픽스에 정확히 속하는 경로만 모은다(안전 가드) */
function collectTrackStoragePathsInPrefix(data, authorUid, trackId) {
  const out = [];
  const paths = data && data.storagePaths;
  if (!paths || typeof paths !== 'object' || Array.isArray(paths)) return out;
  const prefix = `${TRACK_MEDIA_ROOT}/${authorUid}/${trackId}/`;
  for (const value of Object.values(paths)) {
    if (typeof value !== 'string') continue;
    const path = value.trim();
    if (!path || path.includes('..')) continue;
    if (path.startsWith(prefix) && COUSIN_TRACK_MEDIA_PATH_RE.test(path) && !out.includes(path)) {
      out.push(path);
    }
  }
  return out;
}

/**
 * deleteSongAndEtcByAdmin 핸들러 — 관리자가 트랙 1곡과 그 미디어·댓글을 완전 삭제한다.
 * 입력: { trackId: string }
 * 반환: { success: true, deletedTrackId, authorUid, title, counts: { storageFiles, comments, trackDeleted } }
 */
async function handleDeleteSongAndEtcByAdmin(request, deps = {}) {
  const db = deps.db || getFirestore();
  const bucket = deps.bucket || getStorage().bucket();
  const log = deps.logger || {
    info: (...args) => console.log(...args),
    warn: (...args) => console.warn(...args),
    error: (...args) => console.error(...args),
  };
  const caller = await requireAdminWithProfile(request, { db });

  const data = (request && request.data) || {};
  if (typeof data.trackId !== 'string' || !data.trackId.trim()) {
    throw new HttpsError('invalid-argument', '삭제할 트랙 trackId 가 필요합니다.', {
      reason: 'invalid_track_id',
    });
  }
  const trackId = data.trackId.trim();
  if (trackId.includes('/') || trackId.includes('..') || !TRACK_ID_RE.test(trackId)) {
    throw new HttpsError('invalid-argument', 'trackId 형식이 올바르지 않습니다.', {
      reason: 'invalid_track_id',
    });
  }

  const trackRef = db.collection('tracks').doc(trackId);
  const trackSnap = await trackRef.get();
  if (!trackSnap || !trackSnap.exists) {
    throw new HttpsError('not-found', '트랙을 찾을 수 없습니다.', { reason: 'track_not_found' });
  }
  const track = typeof trackSnap.data === 'function' ? trackSnap.data() || {} : {};
  const rawAuthorUid = typeof track.authorUid === 'string' ? track.authorUid.trim() : '';
  const authorUid = rawAuthorUid && TRACK_PATH_SEGMENT_RE.test(rawAuthorUid) ? rawAuthorUid : '';
  const title = typeof track.title === 'string' ? track.title : '';

  // 감사 로그 — 누가 · 어떤 트랙을 · 누구 소유인지(토큰·시크릿 금지).
  log.info(
    `[ADMIN AUDIT] admin ${caller.email || ''} (${caller.uid}) deleting track ${trackId} (author ${authorUid || 'unknown'} · title ${title})`,
  );

  const counts = { storageFiles: 0, comments: 0, trackDeleted: 0 };
  try {
    // 1) Storage — music/{authorUid}/{trackId}/ 프리픽스만 삭제(문서의 다른 경로는 절대 건드리지 않는다)
    if (authorUid) {
      const safePaths = collectTrackStoragePathsInPrefix(track, authorUid, trackId);
      const declared = track.storagePaths && typeof track.storagePaths === 'object' && !Array.isArray(track.storagePaths)
        ? Object.values(track.storagePaths).filter((v) => typeof v === 'string' && v.trim())
        : [];
      const ignoredCount = declared.filter((v) => !safePaths.includes(v.trim())).length;
      if (ignoredCount > 0) {
        log.warn(`[ADMIN AUDIT] track ${trackId}: ${ignoredCount} storagePaths outside music/${authorUid}/${trackId}/ ignored`);
      }
      counts.storageFiles = await deleteStoragePrefixAndCount(
        bucket,
        `${TRACK_MEDIA_ROOT}/${authorUid}/${trackId}/`,
      );
    }

    // 2) 댓글 수 사전 집계 → 3) tracks/{trackId} 문서 + comments 서브컬렉션 recursiveDelete
    const commentsSnap = await trackRef.collection('comments').get();
    counts.comments =
      commentsSnap && Array.isArray(commentsSnap.docs)
        ? commentsSnap.docs.length
        : commentsSnap && typeof commentsSnap.size === 'number'
          ? commentsSnap.size
          : 0;
    await db.recursiveDelete(trackRef);
    counts.trackDeleted = 1;
  } catch (err) {
    log.error(
      `[ADMIN AUDIT] track deletion failed for ${trackId}: ${err && err.message ? err.message : err}`,
    );
    if (err instanceof HttpsError) throw err;
    throw new HttpsError('internal', '트랙 삭제 처리 중 오류가 발생했습니다.', {
      reason: 'internal_error',
    });
  }

  log.info(`[ADMIN AUDIT] deleted track ${trackId} counts=${JSON.stringify(counts)}`);
  return {
    success: true,
    deletedTrackId: trackId,
    authorUid: rawAuthorUid,
    title,
    counts,
  };
}

const deleteSongAndEtcByAdmin = onCall(
  { region: REGION, cors: CORS_ORIGINS },
  handleDeleteSongAndEtcByAdmin,
);

const listUsersByAdmin = onCall({ region: REGION, cors: CORS_ORIGINS }, handleListUsersByAdmin);
const deleteUserAccountByAdmin = onCall(
  { region: REGION, cors: CORS_ORIGINS },
  handleDeleteUserAccountByAdmin,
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
exports.updateTrackMeta = updateTrackMeta;
exports.onTrackDeleted = onTrackDeleted;
exports.onTrackWritten = onTrackWritten;
exports.getCousinPublicTracks = getCousinPublicTracks;
exports.getCousinTrackMedia = getCousinTrackMedia;
exports.dmpShareOg = dmpShareOg;
exports.listUsersByAdmin = listUsersByAdmin;
exports.deleteUserAccountByAdmin = deleteUserAccountByAdmin;
exports.deleteSongAndEtcByAdmin = deleteSongAndEtcByAdmin;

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
    validateTrackMetaTitle,
    normalizeTrackMetaOptionalText,
    normalizeTrackMetaVerseKey,
    handleUpdateTrackMeta,
    updateTrackMeta,
    TRACK_META_TITLE_MAX,
    TRACK_META_ARTIST_MAX,
    TRACK_META_VERSE_REF_MAX,
    TRACK_META_PACK_MAX,
    TRACK_META_MEMO_MAX,
    TRACK_META_VERSE_KEY_RE,
    TRACK_IMMUTABLE_CACHE_CONTROL,
    TRACK_REPLACEABLE_CACHE_CONTROL,
    trackUploadCacheControl,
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
    onTrackWritten,
    handleTrackWritten,
    countPublicTracks,
    // 공개 곡 발행 텔레그램 알림 (2027-01-01)
    resolveTrackPublishKind,
    shouldNotifyTrackPublished,
    escapeTelegramHtml,
    formatTrackPublishedMessage,
    sendTelegramMessage,
    readPublicTracksVersionAfterWrite,
    TELEGRAM_NOTIFY_TIMEOUT_MS,
    DAILY_MUSIC_PLAYER_URL,
    // 사촌 앱 브리지
    bridgeSafeString,
    bridgeIsoTimestamp,
    bridgeStoragePathOf,
    bridgeExtOf,
    bridgeMimeTypeForTrack,
    bridgeExtractVerseRef,
    bridgeExtractPack,
    bridgeNormalizeSearchText,
    parseCousinVerseKey,
    extractCousinVerseKeyFromText,
    bridgeExtractVerseKey,
    readBridgeJsonBody,
    normalizeCousinQuery,
    readCousinQuery,
    filterCousinTracksByQuery,
    bridgeNormalizeTracksVersion,
    bridgeFallbackTracksVersion,
    readCousinPublicTracksVersion,
    projectPublicTrack,
    getBridgeSecretValue,
    readBridgeKeyHeader,
    isBridgeKeyValid,
    isAuthorizedBridgeRequest,
    sendBridgeJson,
    buildPublicStorageUrl,
    readStorageBucketFromEnv,
    resolveCousinMediaObjectPath,
    handleGetCousinPublicTracks,
    handleGetCousinTrackMedia,
    getCousinPublicTracks,
    getCousinTrackMedia,
    // 《DailyMusicPlayer》 곡별 동적 OG 카드 — dmpShareOg (2027-01-02)
    escapeOgHtml,
    escapeOgJsString,
    normalizeDmpShareOgLang,
    resolveDmpShareOgTrackId,
    sanitizeDmpShareOgJacketUrl,
    resolveDmpShareOgTrack,
    buildDmpShareOgHtml,
    loadDmpShareOgTrack,
    sendDmpShareOgHtml,
    handleDmpShareOg,
    dmpShareOg,
    DMP_SHARE_OG_ENDPOINT,
    DMP_SHARE_OG_FALLBACK_IMAGE,
    DMP_SHARE_OG_TRACK_ID_RE,
    DMP_SHARE_OG_LANGS,
    DMP_SHARE_OG_LOCALE_BY_LANG,
    DMP_SHARE_OG_CACHE_PUBLIC,
    DMP_SHARE_OG_CACHE_FALLBACK,
    DMP_SHARE_OG_TEXT,
    // 관리자 전용 사용자 관리 (2026-12-29) — listUsersByAdmin · deleteUserAccountByAdmin
    requireAdminWithProfile,
    normalizeAdminEmail,
    rolesIncludeAdmin,
    parseAuthCustomClaims,
    listAllAuthUsers,
    sortAdminUsers,
    deleteStoragePrefixAndCount,
    deleteOwnedContentWithComments,
    deleteAuthoredCommentsInChunks,
    isMissingCollectionGroupIndexError,
    collectAuthoredCommentsViaParentScan,
    deleteCommentDocsInChunks,
    countPbscTree,
    handleListUsersByAdmin,
    handleDeleteUserAccountByAdmin,
    listUsersByAdmin,
    deleteUserAccountByAdmin,
    // 관리자 전용 트랙 삭제 (2026-12-29) — deleteSongAndEtcByAdmin
    collectTrackStoragePathsInPrefix,
    handleDeleteSongAndEtcByAdmin,
    deleteSongAndEtcByAdmin,
    USER_PROFILE_COLLECTION,
    PBSC_COLLECTION,
    ADMIN_DELETE_BATCH_SIZE,
    ADMIN_DELETE_UID_RE,
    ADMIN_USER_STORAGE_ROOTS,
    COUSIN_PUBLIC_TRACKS_LIMIT,
    COUSIN_QUERY_MAX,
    COUSIN_VERSE_KEY_MAX,
    COUSIN_PUBLIC_TRACKS_META_PATH,
    COUSIN_TRACKS_JSON_CACHE_CONTROL,
    COUSIN_BOOK_ALIASES,
    COUSIN_TRACK_ID_RE,
    COUSIN_MEDIA_KINDS,
    COUSIN_MEDIA_KIND_TO_PATH_KEY,
    COUSIN_TRACK_MEDIA_PATH_RE,
    COUSIN_MEDIA_MIME_BY_EXT,
    COUSIN_JSON_CACHE_CONTROL,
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
