import { useEffect } from 'react';
import type { RefObject } from 'react';
import type { LangCode } from '../types/dashboard';
import { copyTextSafe, ensureStyleElement } from './shared';

/**
 * 인앱 브라우저(KakaoTalk · NAVER · Instagram · Facebook · LINE · Android WebView) 감지 ·
 * 외부 브라우저 우회 안내 배너 — 라이브 `assets/inapp-browser-guard.js`(window.InAppBrowserGuard)를
 * React 컴포넌트로 옮긴 것. DOM(.inapp-guard…)과 스타일시트(버튼 행 가운데 정렬 포함)를 그대로 유지한다.
 */

export type InAppOs = 'ios' | 'android' | 'other';

export interface InAppDetection {
  isInApp: boolean;
  app: string | null;
  os: InAppOs;
  ua: string;
}

export const COPY_OK_MSG = '링크를 복사했어요 — Safari·Chrome에 붙여넣어 열어 주세요';
export const COPY_FAIL_MSG = '복사에 실패했어요 — 주소를 길게 눌러 복사해 주세요';

export function detectInAppBrowser(userAgent?: string): InAppDetection {
  const ua = userAgent != null ? String(userAgent) : String((typeof navigator !== 'undefined' && navigator.userAgent) || '');
  const ios =
    /iPhone|iPad|iPod/i.test(ua) ||
    (/Macintosh/i.test(ua) && typeof document !== 'undefined' && 'ontouchend' in document);
  const android = /Android/i.test(ua);
  let app: string | null = null;
  if (/KAKAOTALK/i.test(ua)) app = 'KAKAOTALK';
  else if (/NAVER\s*\(in-app\)/i.test(ua) || (/NAVER/i.test(ua) && /; wv\)/i.test(ua))) app = 'NAVER';
  else if (/Instagram/i.test(ua)) app = 'Instagram';
  else if (/FBAN|FBAV|FB_IAB|FBIOS/i.test(ua)) app = 'Facebook';
  else if (/\bLine\/\d/i.test(ua)) app = 'Line';
  else if (
    /; wv\)/i.test(ua) ||
    (/Version\/[\d.]+.*Mobile.*Safari/i.test(ua) && /Android/i.test(ua) && !/Chrome\/\d+.*Mobile Safari/i.test(ua))
  )
    app = 'WebView';
  const os: InAppOs = ios ? 'ios' : android ? 'android' : 'other';
  const isInApp = !!app || (ios && !/Safari\//i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua));
  return { isInApp, app: app || (isInApp ? 'WebView' : null), os, ua };
}

export function isInAppBrowser(userAgent?: string): boolean {
  return detectInAppBrowser(userAgent).isInApp;
}

export function resolveAbsUrl(url?: string): string {
  let h = url;
  if (!h) {
    try {
      h = typeof window !== 'undefined' ? window.location.href : '';
    } catch {
      h = '';
    }
  }
  try {
    const base = typeof window !== 'undefined' ? window.location.href : undefined;
    return new URL(String(h), base).href;
  } catch {
    return String(h || '');
  }
}

function intentUrl(url: string): string {
  let u: URL;
  try {
    u = new URL(resolveAbsUrl(url));
  } catch {
    return '';
  }
  const scheme = (u.protocol || 'https:').replace(':', '');
  return `intent://${u.host}${u.pathname}${u.search}${u.hash}#Intent;scheme=${scheme};package=com.android.chrome;end`;
}

/** Android: KakaoTalk 은 kakaotalk://web/openExternal?url=…, 그 밖에는 intent:// … Chrome. iOS·기타는 '' */
export function buildExternalUrl(url: string, userAgent?: string): string {
  const d = detectInAppBrowser(userAgent);
  if (d.os !== 'android') return '';
  if (d.app === 'KAKAOTALK') return `kakaotalk://web/openExternal?url=${encodeURIComponent(resolveAbsUrl(url))}`;
  return intentUrl(url);
}

const STYLE_ID = 'inapp-browser-guard-css';

const GUARD_CSS = `
.inapp-guard {
  margin: 0 0 12px; padding: 12px 14px; border-radius: 16px;
  border: 1px solid var(--accent, #0b8f7a);
  background: var(--press, rgba(11, 143, 122, .10));
  color: var(--ink, #161a22); font-family: inherit; text-align: left; overflow-wrap: anywhere;
  box-sizing: border-box; max-width: 100%;
}
.inapp-guard-title { margin: 0 0 4px; font-size: 13.5px; font-weight: 800; line-height: 1.4; color: var(--ink, #161a22); }
.inapp-guard-desc { margin: 0 0 9px; font-size: 12.5px; font-weight: 600; line-height: 1.5; color: var(--muted, var(--soft, #5c6575)); word-break: keep-all; }
.inapp-guard-actions { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
.inapp-guard-btn {
  appearance: none; -webkit-appearance: none; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  min-height: 40px; padding: 0 14px; border-radius: 999px;
  border: 1px solid var(--line, rgba(22, 26, 34, .12));
  background: var(--btn-bg, var(--surface, rgba(255, 255, 255, .88)));
  color: var(--ink, #161a22); font-family: inherit; font-size: 12.5px; font-weight: 800; line-height: 1.2;
  text-decoration: none; white-space: nowrap; cursor: pointer; touch-action: manipulation;
}
.inapp-guard-btn.is-primary { border-color: var(--accent, #0b8f7a); color: var(--accent, #0b8f7a); }
.inapp-guard-hint { margin: 8px 0 0; font-size: 12px; font-weight: 600; line-height: 1.45; color: var(--muted, var(--soft, #5c6575)); }
html[data-theme="dark"] .inapp-guard { background: rgba(20, 184, 156, .14); }
html[data-theme="dark"] .inapp-guard-title { color: var(--ink, #eef1f6); }
html[data-theme="dark"] .inapp-guard-desc, html[data-theme="dark"] .inapp-guard-hint { color: var(--muted, var(--soft, #9aa3b2)); }
html[data-theme="dark"] .inapp-guard-btn { background: rgba(255, 255, 255, .08); border-color: rgba(255, 255, 255, .18); color: var(--ink, #eef1f6); }
html[data-theme="dark"] .inapp-guard-btn.is-primary { border-color: var(--accent, #3ec9ae); color: var(--accent, #3ec9ae); }
`;

export interface InAppGuardBannerProps {
  url: string;
  lang: LangCode;
  bannerRef?: RefObject<HTMLDivElement | null>;
  onToast?: (ok: boolean, url: string) => void;
}

/**
 * 인앱 브라우저일 때만 인증 시트(`.auth-sheet`)의 `.sheet-head` 바로 뒤에 들어가는 안내 배너.
 * 일반 브라우저에서는 null 을 반환해 아무것도 그리지 않는다.
 */
export function InAppGuardBanner({ url, lang, bannerRef, onToast }: InAppGuardBannerProps) {
  useEffect(() => {
    ensureStyleElement(STYLE_ID, GUARD_CSS);
  }, []);

  const d = detectInAppBrowser();
  if (!d.isInApp) return null;

  const target = resolveAbsUrl(url);

  let title = '📱 인앱 브라우저에서 열려 있어요';
  let desc = 'Google 로그인이 막힐 수 있어요. 외부 브라우저로 열거나 링크를 복사해 주세요.';
  let hint = '';
  if (lang === 'en') {
    title = '📱 Opened in an in-app browser';
    desc = 'Google sign-in only works in an external browser. Email/password sign-in works right here.';
    hint = 'Tap ··· at the bottom right → Open in browser';
  } else if (d.os === 'ios') {
    desc = 'Google 로그인은 외부 브라우저(Safari)에서만 돼요. 이메일/비밀번호 로그인은 여기서 바로 가능해요.';
    hint = '아이폰: 우측 하단 ··· → Safari로 열기';
  } else if (d.os === 'android') {
    desc = 'Google 로그인은 외부 브라우저(Chrome)에서만 돼요. 이메일/비밀번호 로그인은 여기서 바로 가능해요.';
    hint = d.app === 'KAKAOTALK' ? '버튼이 안 열리면 우측 하단 ··· → 기본 브라우저로 열기' : '';
  }

  const openUrl = d.os === 'android' ? buildExternalUrl(target, d.ua) : '';

  const handleCopy = async () => {
    const ok = await copyTextSafe(target);
    if (onToast) onToast(ok, target);
  };

  return (
    <div className="inapp-guard" role="note" ref={bannerRef}>
      <p className="inapp-guard-title">{title}</p>
      <p className="inapp-guard-desc">{desc}</p>
      <div className="inapp-guard-actions">
        {openUrl && (
          <a
            className="inapp-guard-btn is-primary inapp-guard-open"
            href={openUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              /* 일부 WebView 는 target=_blank 딥링크를 막는다 — 열 수 있으면 openExternal 로도 시도 */
              try {
                window.location.href = openUrl;
              } catch {
                /* 무시 */
              }
            }}
          >
            🌐 외부 브라우저로 열기
          </a>
        )}
        <button type="button" className="inapp-guard-btn inapp-guard-copy" onClick={() => void handleCopy()}>
          🔗 링크 복사
        </button>
      </div>
      {hint && <p className="inapp-guard-hint">{hint}</p>}
    </div>
  );
}
