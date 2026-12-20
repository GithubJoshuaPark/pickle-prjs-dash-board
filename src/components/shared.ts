import type { LangCode, LocalizedField, LocalizedList } from '../types/dashboard';

/** 컴포넌트 공용 타입·헬퍼 — 라이브 js/dashboard-app.js 의 공용 함수를 그대로 옮긴 것 */

export type PickFn = (value: LocalizedField | null | undefined) => string;
export type TFn = (key: string, vars?: Record<string, string | number>) => string;

export type ToastType = 'info' | 'success' | 'warning' | 'error';

export interface ToastOptions {
  type?: ToastType;
  duration?: number;
}

export interface ToastState {
  visible: boolean;
  message: string;
  type: ToastType;
  nonce: number;
}

export const HIDDEN_TOAST: ToastState = { visible: false, message: '', type: 'info', nonce: 0 };

export const SHARE_URL = 'https://githubjoshuapark.github.io/pickle-prjs-dash-board/';

/** GitHub REST 로 받아온 실시간 커밋 (localStorage `pickle-dash:gh-live-v1` 캐시 항목) */
export interface LiveCommit {
  repo: string;
  sha: string;
  date: string;
  message: string;
  url: string;
}

/** 라이브 pick(highlights) 처럼 `{ ko: string[], en: string[] }` 에서 현재 언어 배열을 꺼낸다. */
export function localizedList(list: LocalizedList | null | undefined, lang: LangCode): string[] {
  if (!list || typeof list !== 'object') return [];
  const record = list as unknown as Record<string, unknown>;
  const value = record[lang] ?? list.ko ?? list.en;
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

/** 라이브 matchesQuery — 검색어를 공백 토큰으로 나눠 모든 토큰이 포함돼야 통과 */
export function matchesQuery(query: string, parts: Array<string | null | undefined>): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const hay = parts.filter(Boolean).join(' ').toLowerCase();
  return q.split(/\s+/).every((tok) => hay.includes(tok));
}

/** 라이브 calcDaysTogether — joinedAt(YYYY-MM-DD, +09:00 기준)부터 오늘까지의 일수 */
export function calcDaysTogether(joinedStr: string | undefined): number {
  try {
    const start = new Date(`${joinedStr ?? ''}T00:00:00+09:00`).getTime();
    if (Number.isNaN(start)) return 1;
    return Math.max(1, Math.floor((Date.now() - start) / 86400000) + 1);
  } catch {
    return 1;
  }
}

/** 라이브 animatePop — 시트/탭 전환 시 220ms 팝 모션 */
export function animatePop(el: Element | null): void {
  if (!el || typeof (el as HTMLElement).animate !== 'function') return;
  (el as HTMLElement).animate(
    [
      { transform: 'translate3d(0, 6px, 0)', opacity: 0.7 },
      { transform: 'translate3d(0, 0, 0)', opacity: 1 },
    ],
    { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
  );
}

let audioCtx: AudioContext | null = null;

/** 라이브 playChime — iOS Safari AudioContext unlock & 짧은 사인 차임 */
export function playChime(): void {
  try {
    const AudioCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    if (!audioCtx) audioCtx = new AudioCtor();
    const ctx = audioCtx;
    const tryPlay = () => {
      if (ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.12);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.24);
    };
    const state = ctx.state as string;
    if (state === 'suspended' || state === 'interrupted') {
      void ctx
        .resume()
        .then(tryPlay)
        .catch(() => {});
    } else {
      tryPlay();
    }
  } catch {
    /* 오디오 미지원 → 조용히 무시 */
  }
}

/** 라이브 copyTextSafe — clipboard API → textarea + execCommand 폴백 */
export async function copyTextSafe(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      /* 권한 거부·비보안 컨텍스트 → 폴백 */
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

/** 공통 모듈이 주입하던 스타일을 React 쪽에서는 <style> 한 번만 넣어 동일하게 맞춘다. */
export function ensureStyleElement(id: string, css: string): void {
  if (typeof document === 'undefined' || document.getElementById(id)) return;
  const style = document.createElement('style');
  style.id = id;
  style.textContent = css;
  document.head.appendChild(style);
}
