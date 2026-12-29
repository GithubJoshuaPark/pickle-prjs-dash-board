/**
 * Pickle Projects Dashboard — 공용 데이터 타입 (Step 2 · 2026-12-20)
 *
 *  실제 구조와 1:1로 맞춘 정본 타입:
 *    - `data/dashboard.json`                                  → DashboardData 이하
 *    - `data/pickle-prjs-dash-board_i18n.json` · RTDB /i18n  → I18nPayload
 *    - `assets/firebase-auth.js` (window.DashFirebaseAuth)   → AuthApi · AuthState · AuthUser · UserProfile
 *    - `assets/firebase-data-cache.js` (window.DashFirebaseData) → DashboardFirebaseDataApi
 *
 *  필드 이름·중첩 구조·선택적 필드는 라이브 데이터 전체를 확인해서 옮겼다.
 *  (예: timeline 항목은 생성 시기별로 category/detail 이 문자열 또는 { ko, en } 이고,
 *   일부 구형 항목은 project · summary · details · key · link 를 쓴다. goalProgress 는 null 일 수 있다.)
 */

/** UI 언어 — `data/pickle-prjs-dash-board_i18n.json` 의 langs 와 일치 */
export type LangCode = 'ko' | 'en';

/** 테마 — `pickle-dash:theme-v1` · `html[data-theme]` 값 */
export type ThemeMode = 'light' | 'dark';

/** `{ ko, en }` 이중 언어 문자열 (title · summary · mission · category · detail 등) */
export interface LocalizedText {
  ko: string;
  en: string;
}

/** `{ ko: string[], en: string[] }` 이중 언어 목록 (highlights · nextUpgrades · timeline.details) */
export interface LocalizedList {
  ko: string[];
  en: string[];
}

/** 타임라인처럼 언어별 객체 또는 단일 문자열이 모두 올 수 있는 필드 */
export type LocalizedField = string | LocalizedText;

/** 인식표 키 종류 — `[PKL:{PRJ|LRN|TSK|TL|CMT}:{id}] {제목}` */
export type PickleKeyType = 'PRJ' | 'LRN' | 'TSK' | 'TL' | 'CMT';

/* ────────────────────────────── data/dashboard.json ────────────────────────────── */

export interface DashboardMeta {
  owner: string;
  githubUser: string;
  joinedAt: string; // YYYY-MM-DD
  updatedAt: string; // YYYY-MM-DD
  mission: LocalizedText;
  calendarSyncedAt?: string; // ISO-8601 (+09:00)
}

export interface CommitSeriesPoint {
  date: string; // MM-DD
  count: number;
}

export interface GoalProgress {
  label: LocalizedText;
  current: number;
  target: number;
  unit: LocalizedText;
}

export type ProjectStatus = 'active' | 'stable' | (string & {});
export type ProjectVisibility = 'public' | 'private';

export interface ProjectItem {
  id: string;
  repo: string;
  liveUrl: string;
  status: ProjectStatus;
  visibility: ProjectVisibility;
  createdAt: string;
  updatedAt: string;
  commitsCount: number;
  title: LocalizedText;
  summary: LocalizedText;
  highlights: LocalizedList;
  nextUpgrades: LocalizedList;
  lastUpdated: string;
  tags: string[];
  commitSeries: CommitSeriesPoint[];
  /** 세 줄 일기(three-lines-diary)처럼 아직 목표가 없으면 null / 생략 */
  goalProgress?: GoalProgress | null;
}

export type LearningCategoryKey = 'bible' | 'lang' | (string & {});

export interface LearningItem {
  id: string;
  date: string;
  categoryKey: LearningCategoryKey;
  category: LocalizedText;
  title: LocalizedText;
  tags: string[];
  detail: LocalizedText;
}

export type TaskStatus = 'done' | 'in_progress' | 'pending' | (string & {});

export interface TaskItem {
  id: string;
  status: TaskStatus;
  title: LocalizedText;
}

export type TimelineCategoryKey = 'project' | 'learning' | 'commit' | 'liked' | (string & {});
export type TimelineKind = 'project' | 'learning' | 'ui' | 'upgrade' | 'content' | (string & {});

/** 시계열 항목 — 실제 111건의 합집합 구조(일부 필드는 과거 항목에만 존재) */
export interface TimelineItem {
  id: string;
  date: string;
  category?: LocalizedField | null; // 'project' | 'learning' | { ko, en }
  projectId?: string;
  title: LocalizedField;
  detail?: LocalizedField | null;
  url?: string;
  /** 구형 항목 (tl-1218-three-lines-diary) */
  project?: string;
  summary?: LocalizedText;
  details?: LocalizedList;
  type?: TimelineKind;
  tags?: string[];
  /** PKL:TL:... (권장 키 형식) */
  key?: string;
  /** 구형 항목의 바로가기 링크 필드 */
  link?: string;
}

export interface CalendarEvent {
  id: string;
  date: string;
  allDay: boolean;
  time: LocalizedText;
  title: LocalizedText;
  calendar: string;
}

export interface WeeklyLearningRow {
  date: string; // MM-DD
  day: LocalizedText;
  bible: number;
  expr: number;
}

export interface DashboardData {
  version: number;
  meta: DashboardMeta;
  projects: ProjectItem[];
  learning: LearningItem[];
  tasks: TaskItem[];
  timeline: TimelineItem[];
  calendarEvents: CalendarEvent[];
  weeklyLearning: WeeklyLearningRow[];
}

export interface DashboardCounts {
  projects: number;
  learning: number;
  tasks: number;
  timeline: number;
  calendarEvents: number;
  weeklyLearning: number;
}

/** localStorage `pickle-dash:data-cache-v1` 봉투 (js/dashboard-app.js · firebase-data-cache.js 와 동일) */
export interface DashboardCacheEnvelope {
  version: number;
  updatedAt: string | null;
  contentHash: string | null;
  metaKey: string | null;
  source: 'firestore' | 'static' | 'cache';
  syncedAt: number;
  data: DashboardData;
}

/* ────────────────────────── i18n (RTDB /i18n · 정적 JSON) ────────────────────────── */

export type I18nStrings = Record<string, string>;

export interface I18nPayload {
  projectId: string;
  version: number;
  updatedAt: string | null;
  defaultLang: LangCode;
  langs: LangCode[];
  strings: Record<string, I18nStrings>;
  /** 로컬 캐시에만 기록되는 출처 메타 (assets/rtdb-i18n.js 와 동일) */
  _source?: string;
  _syncedAt?: string;
}

export type I18nSource = 'cache' | 'rtdb' | 'static' | 'bundled' | 'none';

export type I18nVars = Record<string, string | number>;

/* ──────────────────────── Firebase Auth · user_profile/{uid} ──────────────────────── */

export type AuthRole = 'user' | 'admin';

/** assets/firebase-auth.js 가 settled 사용자로 내려 주는 객체 */
export interface AuthUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  emailVerified: boolean;
  roles: string[];
  isAdmin: boolean;
  profileStatus: string;
}

/** Firestore `user_profile/{uid}` 문서 (본인만 읽기 · REST timestampValue 는 ISO 문자열) */
export interface UserProfile {
  uid: string;
  email: string;
  roles: string[];
  isEmailVerified: boolean;
  joinedDt: string | null;
  latestLoginDt: string | null;
  updatedAt: string | null;
  source: 'firestore' | 'auth';
}

export type AuthResultStatus =
  | 'signed_in'
  | 'signed_up'
  | 'signed_out'
  | 'redirecting'
  | 'unverified'
  | 'resent'
  | 'reset_sent'
  | 'cancelled'
  | 'mail_failed'
  | 'error'
  | (string & {});

export interface AuthResult {
  ok: boolean;
  status: AuthResultStatus;
  code?: string;
  provider?: string;
  email?: string;
  profileStatus?: string;
  roles?: string[] | null;
  created?: boolean;
  uid?: string;
  signOutStatus?: string;
}

export interface AuthState {
  ready: boolean;
  status: string; // 'idle' | 'ready' | 'error'
  user: AuthUser | null;
  redirectOutcome: AuthResult | null;
}

export interface AuthSummary {
  status: string;
  ready: boolean;
  lastCode: string;
  profileStatus: string;
  signedIn: boolean;
  email: string | null;
  roles: string[] | null;
}

/** `assets/firebase-auth.js` → `window.DashFirebaseAuth` 전체 공개 API */
export interface AuthApi {
  PROFILE_COLLECTION: string;
  SDK_VERSION: string;
  rolesFromClaims(claims: Record<string, unknown> | null | undefined): string[];
  init(opts?: { onAuthChange?: (state: AuthState) => void }): Promise<AuthState>;
  onAuthChange(cb: (state: AuthState) => void): () => void;
  signUpWithEmail(email: string, password: string): Promise<AuthResult>;
  signInWithEmail(email: string, password: string): Promise<AuthResult>;
  resendVerification(email: string, password: string): Promise<AuthResult>;
  signInWithGoogle(): Promise<AuthResult>;
  sendPasswordReset(email: string): Promise<AuthResult>;
  signOut(): Promise<AuthResult>;
  getCurrentUser(): AuthUser | null;
  summary(): AuthSummary;
}

/* ─────────────────── Firestore dashboard/current (assets/firebase-data-cache.js) ─────────────────── */

export interface DashboardFirebaseMeta {
  status: string;
  metaKey?: string;
  version?: number;
  updatedAt?: string | null;
  contentHash?: string | null;
  syncedAt?: string | null;
  itemCount?: Record<string, number> | null;
  data?: DashboardData;
  reads?: number;
}

export interface DashboardFirebaseDataApi {
  FIREBASE_CONFIG: Record<string, string>;
  COLLECTION: string;
  DOC_ID: string;
  loadDashboard(opts?: { cachedMetaKey?: string }): Promise<DashboardFirebaseMeta>;
  metaKeyOf(meta: Record<string, unknown> | null | undefined): string;
  summary(): { status: string; reads: number };
}

/* ─────────────────── 관리자 전용 사용자 관리 (HQ listUsersByAdmin · deleteUserAccountByAdmin) ─────────────────── */

export type AdminSyncStatus = 'matched' | 'auth_only' | 'profile_only';

export interface AdminUser {
  uid: string;
  email: string;
  displayName: string;
  disabled: boolean;
  emailVerified: boolean;
  roles: string[];
  hasAuth: boolean;
  hasProfile: boolean;
  isAdmin: boolean;
  isSelf: boolean;
  syncStatus: AdminSyncStatus;
  joinedDt: string | null;
  latestLoginDt: string | null;
  createdAt: string | null;
  lastSignInTime: string | null;
}

export interface AdminUserSummary {
  authCount: number;
  profileCount: number;
  matchedCount: number;
  authOnlyCount: number;
  profileOnlyCount: number;
  adminCount: number;
}

export interface AdminListUsersResponse {
  summary: AdminUserSummary;
  users: AdminUser[];
}

export interface AdminDeleteCounts {
  storageEssays: number;
  storageMusic: number;
  essays: number;
  tracks: number;
  comments: number;
  pbscDeleted: number;
  profileDeleted: number;
  authDeleted: number;
}

export interface AdminDeleteUserResponse {
  success: boolean;
  deletedUid: string;
  deletedEmail: string;
  counts: AdminDeleteCounts;
}
