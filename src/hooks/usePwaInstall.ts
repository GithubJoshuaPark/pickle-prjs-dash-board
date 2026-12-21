import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * usePwaInstall — 📲 앱 설치(홈 화면 추가) 안내 시트 상태 + 전역 `beforeinstallprompt` 캡처 (PR #25)
 *
 *  세 줄 일기 PR #19 의 `AppContext` 구현을 이 대시보드의 훅 구조에 맞춰 그대로 옮긴 것:
 *   - `isPwaInstallOpen` / `openPwaInstall` / `closePwaInstall` — 더보기 `📲 앱 설치 안내` 행에서 연다
 *   - `canNativeInstall` — Chromium 계열이 원클릭 설치를 제안하면(`beforeinstallprompt`) true
 *   - `promptNativeInstall()` — 캡처해 둔 이벤트를 한 번 실행 → 'accepted' | 'dismissed' | 'unavailable'
 *     (`beforeinstallprompt` 는 한 번만 prompt() 할 수 있어 사용한 뒤 비운다 · `appinstalled` 시에도 비움)
 */

/** `beforeinstallprompt` 이벤트 — 표준 TS DOM 타입에 없어 직접 정의한다 (PR #19). */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice?: Promise<{ outcome: 'accepted' | 'dismissed'; platform?: string }>;
}

/** 원클릭 설치(`promptNativeInstall`) 결과. */
export type PwaInstallOutcome = 'accepted' | 'dismissed' | 'unavailable';

export interface UsePwaInstallResult {
  isPwaInstallOpen: boolean;
  openPwaInstall: () => void;
  closePwaInstall: () => void;
  /** beforeinstallprompt 캡처됨 — 브라우저 원클릭 설치가 가능한 상태 */
  canNativeInstall: boolean;
  /** 캡처한 beforeinstallprompt 를 실행 — 'accepted' | 'dismissed' | 'unavailable' */
  promptNativeInstall: () => Promise<PwaInstallOutcome>;
}

export function usePwaInstall(): UsePwaInstallResult {
  const [isPwaInstallOpen, setIsPwaInstallOpen] = useState(false);
  const [canNativeInstall, setCanNativeInstall] = useState(false);
  const deferredPromptRef = useRef<BeforeInstallPromptEvent | null>(null);

  // 📲 앱 설치 안내 시트 열기/닫기
  const openPwaInstall = useCallback(() => setIsPwaInstallOpen(true), []);
  const closePwaInstall = useCallback(() => setIsPwaInstallOpen(false), []);

  // 전역 beforeinstallprompt 캡처 — Chromium 계열이 원클릭 설치를 제안하면 저장해 둔다
  useEffect(() => {
    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      const bip = event as BeforeInstallPromptEvent;
      deferredPromptRef.current = bip;
      setCanNativeInstall(true);
    };
    const onAppInstalled = () => {
      deferredPromptRef.current = null;
      setCanNativeInstall(false);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const promptNativeInstall = useCallback(async (): Promise<PwaInstallOutcome> => {
    const ev = deferredPromptRef.current;
    if (!ev || typeof ev.prompt !== 'function') return 'unavailable';
    try {
      await ev.prompt();
      const choice = ev.userChoice ? await ev.userChoice : null;
      // beforeinstallprompt 이벤트는 한 번만 prompt() 할 수 있다 — 사용한 뒤 비운다.
      deferredPromptRef.current = null;
      setCanNativeInstall(false);
      return choice && choice.outcome === 'accepted' ? 'accepted' : 'dismissed';
    } catch {
      return 'unavailable';
    }
  }, []);

  return {
    isPwaInstallOpen,
    openPwaInstall,
    closePwaInstall,
    canNativeInstall,
    promptNativeInstall,
  };
}
