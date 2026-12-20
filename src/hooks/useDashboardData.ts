import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FIREBASE_CONFIG, FIRESTORE_REST_BASE } from '../config/firebase';
import type {
  DashboardCacheEnvelope,
  DashboardCounts,
  DashboardData,
  DashboardMeta,
} from '../types/dashboard';

/**
 * 대시보드 데이터 로더 (Step 2)
 *
 *   우선순위 (라이브 `js/dashboard-app.js` init() · `assets/firebase-data-cache.js` 와 동일)
 *     1) localStorage `pickle-dash:data-cache-v1` 봉투 (없으면 레거시 `pickle-dash:snapshot-v1`)
 *          → 첫 렌더 전에 동기 로드(캐시가 있으면 즉시 표시)
 *     2) Firestore `dashboard/current` — REST `GET …/documents/dashboard/current` 로 읽는다
 *          · 문서의 metaKey(version|updatedAt|contentHash) 가 캐시와 같으면 캐시 유지
 *          · 다르면 문서의 `json` 문자열을 파싱해 교체하고 캐시 갱신
 *     3) 실패·미적재 시 정적 `data/dashboard.json` 폴백 → 캐시 갱신
 *
 *   반환: data · loading · refreshing · source('cache' | 'firestore' | 'static') · error · refresh()
 */

export const DASHBOARD_DATA_URL = `${import.meta.env.BASE_URL}data/dashboard.json`;
export const DATA_CACHE_KEY = 'pickle-dash:data-cache-v1';
export const SNAPSHOT_KEY = 'pickle-dash:snapshot-v1';

const FIRESTORE_DASHBOARD_URL = `${FIRESTORE_REST_BASE}/dashboard/current?key=${FIREBASE_CONFIG.apiKey}`;
const FIRESTORE_TIMEOUT_MS = 9000;
const STATIC_TIMEOUT_MS = 8000;

export type DashboardDataSource = 'cache' | 'firestore' | 'static';

export interface UseDashboardDataResult {
  data: DashboardData | null;
  meta: DashboardMeta | null;
  counts: DashboardCounts;
  loading: boolean;
  refreshing: boolean;
  source: DashboardDataSource | null;
  updatedAt: string | null;
  error: string | null;
  refresh: () => Promise<void>;
}

/* ───────────────────────────── 정규화 ───────────────────────────── */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function normalizeDashboardData(raw: unknown): DashboardData | null {
  if (!isRecord(raw) || !Array.isArray(raw.projects)) return null;
  const metaRaw: Record<string, unknown> = isRecord(raw.meta) ? raw.meta : {};
  const missionRaw = isRecord(metaRaw.mission) ? metaRaw.mission : {};
  const meta: DashboardMeta = {
    owner: typeof metaRaw.owner === 'string' ? metaRaw.owner : '',
    githubUser: typeof metaRaw.githubUser === 'string' ? metaRaw.githubUser : '',
    joinedAt: typeof metaRaw.joinedAt === 'string' ? metaRaw.joinedAt : '',
    updatedAt: typeof metaRaw.updatedAt === 'string' ? metaRaw.updatedAt : '',
    mission: {
      ko: typeof missionRaw.ko === 'string' ? missionRaw.ko : '',
      en: typeof missionRaw.en === 'string' ? missionRaw.en : '',
    },
  };
  if (typeof metaRaw.calendarSyncedAt === 'string') meta.calendarSyncedAt = metaRaw.calendarSyncedAt;

  const list = <T,>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);
  return {
    version: typeof raw.version === 'number' ? raw.version : 1,
    meta,
    projects: raw.projects as DashboardData['projects'],
    learning: list<DashboardData['learning'][number]>(raw.learning),
    tasks: list<DashboardData['tasks'][number]>(raw.tasks),
    timeline: list<DashboardData['timeline'][number]>(raw.timeline),
    calendarEvents: list<DashboardData['calendarEvents'][number]>(raw.calendarEvents),
    weeklyLearning: list<DashboardData['weeklyLearning'][number]>(raw.weeklyLearning),
  };
}

/* ───────────────────────────── localStorage 캐시 ───────────────────────────── */

interface CachedDashboard {
  data: DashboardData;
  metaKey: string | null;
}

function readDataCache(): CachedDashboard | null {
  try {
    const raw = localStorage.getItem(DATA_CACHE_KEY);
    if (raw) {
      const env: unknown = JSON.parse(raw);
      if (isRecord(env)) {
        const data = normalizeDashboardData(env.data);
        if (data) {
          return { data, metaKey: typeof env.metaKey === 'string' ? env.metaKey : null };
        }
      }
    }
  } catch {
    /* 손상된 캐시 → 다음 폴백 */
  }
  try {
    const snapshotRaw = localStorage.getItem(SNAPSHOT_KEY);
    if (snapshotRaw) {
      const data = normalizeDashboardData(JSON.parse(snapshotRaw) as unknown);
      if (data) return { data, metaKey: null };
    }
  } catch {
    /* 손상된 스냅샷 무시 */
  }
  return null;
}

function writeDataCache(
  data: DashboardData,
  meta: { metaKey: string | null; contentHash?: string | null; updatedAt?: string | null },
  source: 'firestore' | 'static',
): void {
  try {
    const env: DashboardCacheEnvelope = {
      version: data.version || 1,
      updatedAt: data.meta.updatedAt || meta.updatedAt || null,
      contentHash: meta.contentHash ?? null,
      metaKey: meta.metaKey,
      source,
      syncedAt: Date.now(),
      data,
    };
    localStorage.setItem(DATA_CACHE_KEY, JSON.stringify(env));
    localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(data));
  } catch {
    /* 저장소 사용 불가 → 메모리 상태만 유지 */
  }
}

/* ───────────────────────────── Firestore REST ───────────────────────────── */

interface FirestoreRestValue {
  stringValue?: string;
  integerValue?: string;
  timestampValue?: string;
  mapValue?: { fields?: Record<string, FirestoreRestValue> };
}

interface FirestoreDashboardDoc {
  version: number;
  updatedAt: string | null;
  contentHash: string | null;
  syncedAt: string | null;
  json: string;
  metaKey: string;
}

/** `dashboard/current {version, updatedAt, contentHash, syncedAt, itemCount, json}` */
export function parseFirestoreDashboardDoc(payload: unknown): FirestoreDashboardDoc | null {
  if (!isRecord(payload) || !isRecord(payload.fields)) return null;
  const fields = payload.fields as Record<string, FirestoreRestValue>;
  const json = typeof fields.json?.stringValue === 'string' ? fields.json.stringValue : '';
  if (!json) return null;
  const version = Number(fields.version?.integerValue ?? 0) || 1;
  const updatedAt = fields.updatedAt?.stringValue ?? fields.updatedAt?.timestampValue ?? null;
  const contentHash = fields.contentHash?.stringValue ?? null;
  const syncedAt = fields.syncedAt?.stringValue ?? fields.syncedAt?.timestampValue ?? null;
  return {
    version,
    updatedAt,
    contentHash,
    syncedAt,
    json,
    metaKey: [version, updatedAt ?? '', contentHash ?? ''].join('|'),
  };
}

async function fetchWithTimeout(url: string, signal: AbortSignal, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  if (signal.aborted) controller.abort();
  else signal.addEventListener('abort', onAbort, { once: true });
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { cache: 'no-store', signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
    signal.removeEventListener('abort', onAbort);
  }
}

/* ───────────────────────────── 훅 ───────────────────────────── */

interface DashboardState {
  data: DashboardData | null;
  source: DashboardDataSource | null;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  metaKey: string | null;
}

function createInitialState(): DashboardState {
  const cached = readDataCache();
  if (cached) {
    return {
      data: cached.data,
      source: 'cache',
      loading: false,
      refreshing: true,
      error: null,
      metaKey: cached.metaKey,
    };
  }
  return { data: null, source: null, loading: true, refreshing: true, error: null, metaKey: null };
}

const EMPTY_COUNTS: DashboardCounts = {
  projects: 0,
  learning: 0,
  tasks: 0,
  timeline: 0,
  calendarEvents: 0,
  weeklyLearning: 0,
};

export function useDashboardData(): UseDashboardDataResult {
  const [state, setState] = useState<DashboardState>(createInitialState);
  const stateRef = useRef(state);
  stateRef.current = state;
  const abortRef = useRef<AbortController | null>(null);
  const inflightRef = useRef<Promise<void> | null>(null);

  const load = useCallback(async (signal: AbortSignal): Promise<void> => {
    setState((prev) => ({ ...prev, loading: prev.data === null, refreshing: true, error: null }));
    const { metaKey: cachedMetaKey, data: cachedData } = stateRef.current;

    // 1) Firestore dashboard/current (공개 읽기)
    try {
      const res = await fetchWithTimeout(FIRESTORE_DASHBOARD_URL, signal, FIRESTORE_TIMEOUT_MS);
      if (res.ok) {
        const doc = parseFirestoreDashboardDoc((await res.json()) as unknown);
        if (doc) {
          if (cachedData && cachedMetaKey && cachedMetaKey === doc.metaKey) {
            // Firestore 최신 확인 완료 — 캐시 데이터를 그대로 표시한다.
            setState((prev) => ({
              ...prev,
              source: 'cache',
              loading: false,
              refreshing: false,
              error: null,
              metaKey: doc.metaKey,
            }));
            return;
          }
          let parsedJson: unknown = null;
          try {
            parsedJson = JSON.parse(doc.json) as unknown;
          } catch {
            parsedJson = null;
          }
          const fresh = normalizeDashboardData(parsedJson);
          if (fresh) {
            writeDataCache(
              fresh,
              { metaKey: doc.metaKey, contentHash: doc.contentHash, updatedAt: doc.updatedAt },
              'firestore',
            );
            setState({
              data: fresh,
              source: 'firestore',
              loading: false,
              refreshing: false,
              error: null,
              metaKey: doc.metaKey,
            });
            return;
          }
        }
      }
    } catch {
      if (signal.aborted) return;
      /* Firestore 실패 → 정적 폴백 */
    }
    if (signal.aborted) return;

    // 2) 정적 data/dashboard.json 폴백
    try {
      const res = await fetchWithTimeout(DASHBOARD_DATA_URL, signal, STATIC_TIMEOUT_MS);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const fresh = normalizeDashboardData((await res.json()) as unknown);
      if (!fresh) throw new Error('invalid dashboard.json');
      writeDataCache(fresh, { metaKey: null, contentHash: null, updatedAt: fresh.meta.updatedAt }, 'static');
      setState({
        data: fresh,
        source: 'static',
        loading: false,
        refreshing: false,
        error: null,
        metaKey: null,
      });
    } catch (error) {
      if (signal.aborted) return;
      const message = error instanceof Error ? error.message : String(error);
      setState((prev) => ({
        ...prev,
        loading: false,
        refreshing: false,
        error: prev.data ? null : message, // 캐시가 있으면 그대로 유지
      }));
    }
  }, []);

  const refresh = useCallback((): Promise<void> => {
    if (inflightRef.current) return inflightRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    let run: Promise<void> | null = null;
    run = load(controller.signal).finally(() => {
      if (run && inflightRef.current === run) inflightRef.current = null;
      if (abortRef.current === controller) abortRef.current = null;
    });
    inflightRef.current = run;
    return run;
  }, [load]);

  useEffect(() => {
    void refresh();
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
      inflightRef.current = null;
    };
  }, [refresh]);

  const counts = useMemo<DashboardCounts>(() => {
    const data = state.data;
    if (!data) return EMPTY_COUNTS;
    return {
      projects: data.projects.length,
      learning: data.learning.length,
      tasks: data.tasks.length,
      timeline: data.timeline.length,
      calendarEvents: data.calendarEvents.length,
      weeklyLearning: data.weeklyLearning.length,
    };
  }, [state.data]);

  return {
    data: state.data,
    meta: state.data?.meta ?? null,
    counts,
    loading: state.loading,
    refreshing: state.refreshing,
    source: state.source,
    updatedAt: state.data?.meta.updatedAt ?? null,
    error: state.error,
    refresh,
  };
}
