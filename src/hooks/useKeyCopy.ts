import { useCallback, useEffect, useRef, useState } from 'react';
import type { PickleKeyType } from '../types/dashboard';

/**
 * 인식표 키 복사 훅 (Step 2)
 *
 *   라이브 `js/dashboard-app.js` 의 copyPickleKey · copyTextSafe 와 같은 형식·폴백을 쓴다.
 *     형식: `[PKL:{PRJ|LRN|TSK|TL|CMT}:{id}] {제목}`
 *     복사: navigator.clipboard.writeText → (실패 시) textarea + document.execCommand('copy')
 *     토스트: 복사 성공/실패 상태를 노출하고 일정 시간 뒤 자동으로 숨긴다.
 *             문구는 i18n 키 `keyCopiedToast` 를 사용한다(`t('keyCopiedToast')`).
 */

export const PICKLE_KEY_TYPES: readonly PickleKeyType[] = ['PRJ', 'LRN', 'TSK', 'TL', 'CMT'] as const;
export const KEY_COPY_TOAST_KEY = 'keyCopiedToast';
export const KEY_COPY_TOAST_MS = 2400;

export interface KeyCopyToastState {
  visible: boolean;
  ok: boolean;
  key: string | null;
  updatedAt: number | null;
}

export function formatPickleKey(type: PickleKeyType, id: string, title?: string): string {
  const base = `[PKL:${type}:${id}]`;
  const cleanTitle = (title ?? '').trim();
  return cleanTitle ? `${base} ${cleanTitle}` : base;
}

export function isValidPickleKeyType(value: string): value is PickleKeyType {
  return (PICKLE_KEY_TYPES as readonly string[]).includes(value);
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      /* 권한 거부·비보안 컨텍스트 → textarea 폴백 */
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '0';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export interface UseKeyCopyResult {
  /** 마지막으로 복사에 성공한 전체 문자열(키 + 제목) */
  copiedKey: string | null;
  toast: KeyCopyToastState;
  toastVisible: boolean;
  /** `t('keyCopiedToast')` 로 표시할 i18n 키 */
  toastKey: string;
  copyKey: (type: PickleKeyType, id: string, title?: string) => Promise<boolean>;
  copyText: (text: string) => Promise<boolean>;
  hideToast: () => void;
}

const HIDDEN_TOAST: KeyCopyToastState = { visible: false, ok: false, key: null, updatedAt: null };

export function useKeyCopy(): UseKeyCopyResult {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [toast, setToast] = useState<KeyCopyToastState>(HIDDEN_TOAST);
  const timerRef = useRef<number | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  const hideToast = useCallback(() => {
    clearTimer();
    setToast((prev) => ({ ...prev, visible: false }));
  }, [clearTimer]);

  const copyText = useCallback(
    async (text: string): Promise<boolean> => {
      const ok = await copyTextToClipboard(text);
      clearTimer();
      if (ok) setCopiedKey(text);
      setToast({ visible: ok, ok, key: ok ? text : null, updatedAt: Date.now() });
      if (ok) {
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null;
          setToast((prev) => ({ ...prev, visible: false }));
        }, KEY_COPY_TOAST_MS);
      }
      return ok;
    },
    [clearTimer],
  );

  const copyKey = useCallback(
    (type: PickleKeyType, id: string, title?: string): Promise<boolean> =>
      copyText(formatPickleKey(type, id, title)),
    [copyText],
  );

  return {
    copiedKey,
    toast,
    toastVisible: toast.visible,
    toastKey: KEY_COPY_TOAST_KEY,
    copyKey,
    copyText,
    hideToast,
  };
}
