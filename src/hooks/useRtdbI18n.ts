import { useCallback, useEffect, useRef, useState } from 'react';
import bundledI18n from '../../data/pickle-prjs-dash-board_i18n.json';
import { DASHBOARD_I18N_RTDB_BASE, DASHBOARD_PROJECT_ID } from '../config/firebase';
import type {
  I18nPayload,
  I18nSource,
  I18nStrings,
  I18nVars,
  LangCode,
  LocalizedField,
} from '../types/dashboard';

/**
 * UI i18n 로더 — 라이브 `assets/rtdb-i18n.js` 와 같은 우선순위·캐시 키를 쓴다.
 *
 *   1) localStorage `pickle-prjs-dash-board_i18n_v1` (첫 렌더 전 동기 로드 → 0ms 깜빡임 없음)
 *   2) Firebase RTDB `/i18n/pickle-prjs-dash-board`
 *        `/version.json` 로 version 비교 → 다르면 `/.json` 전체를 받아 캐시 갱신
 *   3) RTDB 오프라인·오류·미적재 시 정적 `data/pickle-prjs-dash-board_i18n.json` fetch
 *   4) 마지막 폴백: 같은 JSON 의 빌드 번들 사본 (라이브의 내장 I18N_BUILTIN 자리)
 */

export const I18N_CACHE_KEY = `${DASHBOARD_PROJECT_ID}_i18n_v1`;
export const LANG_STORAGE_KEY = 'pickle-dash:lang-v1';
export const I18N_LANGS: readonly LangCode[] = ['ko', 'en'] as const;

const I18N_STATIC_URL = `${import.meta.env.BASE_URL}data/${DASHBOARD_PROJECT_ID}_i18n.json`;
const I18N_FETCH_TIMEOUT_MS = 3500;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringsTable(value: unknown): value is I18nStrings {
  return isRecord(value) && Object.values(value).every((v) => typeof v === 'string');
}

/** RTDB·정적 JSON·캐시·번들 어느 쪽이든 같은 정규화된 페이로드로 만든다. */
export function normalizeI18nPayload(raw: unknown): I18nPayload | null {
  if (!isRecord(raw) || !isRecord(raw.strings)) return null;
  const strings: Record<string, I18nStrings> = {};
  for (const [code, table] of Object.entries(raw.strings)) {
    if (isStringsTable(table)) strings[code] = table;
  }
  if (Object.keys(strings).length === 0) return null;

  const langList = (Array.isArray(raw.langs) ? raw.langs : Object.keys(strings)).filter(
    (value): value is string => typeof value === 'string',
  );
  const defaultLang: LangCode = raw.defaultLang === 'en' ? 'en' : 'ko';
  const payload: I18nPayload = {
    projectId: typeof raw.projectId === 'string' ? raw.projectId : DASHBOARD_PROJECT_ID,
    version: Number(raw.version) || 0,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : null,
    defaultLang,
    langs: langList.length > 0 ? (langList as LangCode[]) : [defaultLang],
    strings,
  };
  if (typeof raw._source === 'string') payload._source = raw._source;
  if (typeof raw._syncedAt === 'string') payload._syncedAt = raw._syncedAt;
  return payload;
}

const BUNDLED_PAYLOAD: I18nPayload | null = normalizeI18nPayload(bundledI18n);

function readI18nCache(): I18nPayload | null {
  try {
    const raw = localStorage.getItem(I18N_CACHE_KEY);
    if (!raw) return null;
    return normalizeI18nPayload(JSON.parse(raw));
  } catch {
    return null;
  }
}

function writeI18nCache(payload: I18nPayload, source: I18nSource): void {
  try {
    const copy: I18nPayload = { ...payload, _source: source, _syncedAt: new Date().toISOString() };
    localStorage.setItem(I18N_CACHE_KEY, JSON.stringify(copy));
  } catch {
    /* 저장소 사용 불가 → 메모리 상태만 유지 */
  }
}

function readInitialI18nState(): { payload: I18nPayload | null; source: I18nSource } {
  const cached = readI18nCache();
  if (cached) {
    const origin: I18nSource =
      cached._source === 'rtdb' || cached._source === 'static' ? cached._source : 'cache';
    return { payload: cached, source: origin };
  }
  if (BUNDLED_PAYLOAD) return { payload: BUNDLED_PAYLOAD, source: 'bundled' };
  return { payload: null, source: 'none' };
}

/** `?lang=` → 저장값(`pickle-dash:lang-v1`) → 브라우저 언어 → ko (라이브 앱과 동일) */
export function resolveInitialLang(): LangCode {
  try {
    const q = new URLSearchParams(window.location.search).get('lang');
    if (q === 'ko' || q === 'en') return q;
  } catch {
    /* URL 접근 불가 */
  }
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'ko' || saved === 'en') return saved;
  } catch {
    /* 저장소 접근 불가 */
  }
  try {
    return (navigator.language || '').toLowerCase().startsWith('en') ? 'en' : 'ko';
  } catch {
    return 'ko';
  }
}

async function fetchJsonWithTimeout(url: string, signal: AbortSignal, timeoutMs: number): Promise<unknown> {
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  if (signal.aborted) controller.abort();
  else signal.addEventListener('abort', onAbort, { once: true });
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as unknown;
  } finally {
    window.clearTimeout(timer);
    signal.removeEventListener('abort', onAbort);
  }
}

/**
 * RTDB → 정적 JSON 순서로 최신 페이로드를 찾는다.
 * 현재 페이로드와 같은 version 이거나 실패하면 null(변경 없음).
 */
async function fetchLatestI18n(
  current: I18nPayload | null,
  currentSource: I18nSource,
  signal: AbortSignal,
): Promise<{ payload: I18nPayload; source: I18nSource } | null> {
  let needStaticFallback = false;
  try {
    const remoteVersionRaw = await fetchJsonWithTimeout(
      `${DASHBOARD_I18N_RTDB_BASE}/version.json`,
      signal,
      I18N_FETCH_TIMEOUT_MS,
    );
    if (remoteVersionRaw === null || remoteVersionRaw === undefined) {
      needStaticFallback = true; // RTDB 에 아직 i18n 이 없음
    } else {
      const remoteVersion = Number(remoteVersionRaw) || 0;
      // 캐시·RTDB 에서 이미 같은 version 을 들고 있으면 전체를 다시 받지 않는다.
      // 번들 사본(내장 폴백)만 있는 경우엔 한 번 받아 캐시를 채운다(라이브 rtdb-i18n.js 와 동일).
      const primed = current !== null && (currentSource === 'cache' || currentSource === 'rtdb' || currentSource === 'static');
      if (primed && Number(current.version) === remoteVersion) return null;
      const full = normalizeI18nPayload(
        await fetchJsonWithTimeout(`${DASHBOARD_I18N_RTDB_BASE}.json`, signal, I18N_FETCH_TIMEOUT_MS),
      );
      if (full) return { payload: full, source: 'rtdb' };
      needStaticFallback = true; // RTDB 응답이 잘못됨
    }
  } catch {
    if (signal.aborted) return null;
    needStaticFallback = true; // RTDB 오프라인·오류 → 정적 폴백
  }

  if (needStaticFallback) {
    try {
      const stat = normalizeI18nPayload(
        await fetchJsonWithTimeout(I18N_STATIC_URL, signal, I18N_FETCH_TIMEOUT_MS),
      );
      if (stat) return { payload: stat, source: 'static' };
    } catch {
      /* 정적 JSON 도 실패 → 번들 사본 유지 */
    }
  }
  return null;
}

function interpolate(template: string, vars?: I18nVars): string {
  let out = template;
  if (!vars) return out;
  out = out.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, name: string) => {
    const value = vars[name];
    return value !== undefined && value !== null ? String(value) : match;
  });
  out = out.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = vars[name];
    return value !== undefined && value !== null ? String(value) : match;
  });
  return out;
}

export interface UseRtdbI18nResult {
  lang: LangCode;
  setLang: (next: LangCode) => void;
  toggleLang: () => void;
  t: (key: string, vars?: I18nVars) => string;
  pick: (value: LocalizedField | null | undefined) => string;
  payload: I18nPayload | null;
  ready: boolean;
  version: number;
  source: I18nSource;
  langs: readonly LangCode[];
}

export function useRtdbI18n(): UseRtdbI18nResult {
  const [initial] = useState(readInitialI18nState);
  const [payload, setPayload] = useState<I18nPayload | null>(initial.payload);
  const [source, setSource] = useState<I18nSource>(initial.source);
  const [lang, setLangState] = useState<LangCode>(resolveInitialLang);
  const payloadRef = useRef<I18nPayload | null>(initial.payload);
  payloadRef.current = payload;

  const setLang = useCallback((next: LangCode) => {
    const normalized: LangCode = next === 'en' ? 'en' : 'ko';
    setLangState(normalized);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, normalized);
    } catch {
      /* 저장소 사용 불가 → 현재 세션만 적용 */
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === 'en' ? 'ko' : 'en');
  }, [lang, setLang]);

  // 백그라운드 최신화: RTDB → 정적 JSON. (StrictMode 2회 실행은 AbortController 로 정리)
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    fetchLatestI18n(payloadRef.current, initial.source, controller.signal)
      .then((result) => {
        if (cancelled || !result) return;
        setPayload(result.payload);
        setSource(result.source);
        if (result.source === 'rtdb' || result.source === 'static') {
          writeI18nCache(result.payload, result.source);
        }
      })
      .catch(() => {
        /* 실패는 조용히 무시 — 초기 캐시·번들 사본 유지 */
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const t = useCallback(
    (key: string, vars?: I18nVars): string => {
      const table = payload?.strings[lang] ?? {};
      const fallback = payload ? (payload.strings[payload.defaultLang] ?? {}) : {};
      const raw = table[key] ?? fallback[key];
      if (raw === undefined) return key;
      return interpolate(raw, vars);
    },
    [lang, payload],
  );

  const pick = useCallback(
    (value: LocalizedField | null | undefined): string => {
      if (!value) return '';
      if (typeof value === 'string') return value;
      return value[lang] || value.ko || value.en || '';
    },
    [lang],
  );

  return {
    lang,
    setLang,
    toggleLang,
    t,
    pick,
    payload,
    ready: payload !== null,
    version: payload?.version ?? 0,
    source,
    langs: I18N_LANGS,
  };
}
