import { useEffect, useState } from 'react';
import { ensureStyleElement, type ToastState, type ToastType } from './shared';

/**
 * 공통 유리 토스트(#pickleToast) — 라이브 `assets/pickle-toast.js`(window.PickleToast)의
 * DOM(.pk-toast · .pk-toast-ico · .pk-toast-msg)과 스타일시트를 그대로 옮긴 표현 컴포넌트.
 * 키 복사 토스트를 비롯해 공유·로그인 안내 등 모든 토스트가 이 하나의 엘리먼트를 쓴다.
 */

const STYLE_ID = 'pickle-toast-css';

const TOAST_CSS = `
.pk-toast {
  position: fixed;
  left: 50%;
  bottom: calc(24px + env(safe-area-inset-bottom, 0px));
  transform: translate3d(-50%, 16px, 0) scale(0.96);
  display: flex;
  align-items: center;
  gap: 9px;
  max-width: calc(100vw - 32px);
  padding: 11px 16px 11px 12px;
  border-radius: 18px;
  border: 1px solid rgba(255, 255, 255, 0.82);
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.74) 0%, rgba(255, 255, 255, 0.44) 50%, rgba(255, 255, 255, 0.60) 100%);
  -webkit-backdrop-filter: blur(18px) saturate(185%);
  backdrop-filter: blur(18px) saturate(185%);
  box-shadow:
    inset 0 1.5px 1px rgba(255, 255, 255, 0.92),
    inset 0 -1px 1px rgba(15, 23, 42, 0.06),
    0 12px 32px rgba(15, 23, 42, 0.20);
  color: #16221f;
  font-family: inherit;
  font-size: 13.5px;
  font-weight: 700;
  line-height: 1.4;
  letter-spacing: -0.01em;
  text-align: left;
  opacity: 0;
  pointer-events: none;
  z-index: 10020;
  transition: opacity 0.2s ease, transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}
.pk-toast.show {
  opacity: 1;
  transform: translate3d(-50%, 0, 0) scale(1);
}
html[data-theme="dark"] .pk-toast {
  background: linear-gradient(135deg, rgba(44, 64, 58, 0.86) 0%, rgba(24, 36, 32, 0.74) 50%, rgba(32, 48, 43, 0.82) 100%);
  border-color: rgba(255, 255, 255, 0.18);
  color: #eef5f2;
  box-shadow:
    inset 0 1.5px 1px rgba(255, 255, 255, 0.26),
    inset 0 -1px 1px rgba(0, 0, 0, 0.34),
    0 12px 32px rgba(0, 0, 0, 0.50);
}
html[data-theme="dark"] .pk-toast-warning .pk-toast-ico { color: #fbbf24; }
html[data-theme="dark"] .pk-toast-success .pk-toast-ico { color: #4ade80; }
html[data-theme="dark"] .pk-toast-info .pk-toast-ico { color: #4de0c6; }
html[data-theme="dark"] .pk-toast-error .pk-toast-ico { color: #f87171; }
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) .pk-toast {
    background: linear-gradient(135deg, rgba(44, 64, 58, 0.86) 0%, rgba(24, 36, 32, 0.74) 50%, rgba(32, 48, 43, 0.82) 100%);
    border-color: rgba(255, 255, 255, 0.18);
    color: #eef5f2;
    box-shadow:
      inset 0 1.5px 1px rgba(255, 255, 255, 0.26),
      inset 0 -1px 1px rgba(0, 0, 0, 0.34),
      0 12px 32px rgba(0, 0, 0, 0.50);
  }
  :root:not([data-theme="light"]) .pk-toast-warning .pk-toast-ico { color: #fbbf24; }
  :root:not([data-theme="light"]) .pk-toast-success .pk-toast-ico { color: #4ade80; }
  :root:not([data-theme="light"]) .pk-toast-info .pk-toast-ico { color: #4de0c6; }
  :root:not([data-theme="light"]) .pk-toast-error .pk-toast-ico { color: #f87171; }
}
.pk-toast-ico {
  width: 22px;
  height: 22px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  background: rgba(255, 255, 255, 0.55);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.8), 0 1px 3px rgba(15, 23, 42, 0.10);
}
.pk-toast-ico svg { width: 15px; height: 15px; display: block; }
.pk-toast-msg {
  min-width: 0;
  overflow-wrap: anywhere;
  word-break: keep-all;
}
.pk-toast-warning .pk-toast-ico { color: #d97706; background: rgba(251, 191, 36, 0.20); }
.pk-toast-warning { border-color: rgba(245, 158, 11, 0.42); }
.pk-toast-success .pk-toast-ico { color: #16a34a; background: rgba(74, 222, 128, 0.18); }
.pk-toast-success { border-color: rgba(34, 197, 94, 0.38); }
.pk-toast-info .pk-toast-ico { color: #0b8f7a; background: rgba(20, 184, 156, 0.16); }
.pk-toast-error .pk-toast-ico { color: #dc2626; background: rgba(248, 113, 113, 0.16); }
.pk-toast-error { border-color: rgba(239, 68, 68, 0.42); }
html[data-theme="dark"] .pk-toast-ico { background: rgba(255, 255, 255, 0.10); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.18), 0 1px 3px rgba(0, 0, 0, 0.30); }
html[data-theme="dark"] .pk-toast-warning .pk-toast-ico { background: rgba(251, 191, 36, 0.16); }
html[data-theme="dark"] .pk-toast-success .pk-toast-ico { background: rgba(74, 222, 128, 0.14); }
html[data-theme="dark"] .pk-toast-info .pk-toast-ico { background: rgba(77, 224, 198, 0.14); }
html[data-theme="dark"] .pk-toast-error .pk-toast-ico { background: rgba(248, 113, 113, 0.16); }
@media (prefers-reduced-motion: reduce) { .pk-toast { transition-duration: 0.01ms; } }
`;

const ICONS: Record<ToastType, string> = {
  warning:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.3 3.9 1.8 18.4a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><line x1="12" y1="9.2" x2="12" y2="13.8"/><circle cx="12" cy="17.4" r="0.8" fill="currentColor" stroke="none"/></svg>',
  success:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.2"/><path d="m8 12.4 2.8 2.8 5.6-5.8"/></svg>',
  info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.2"/><line x1="12" y1="11" x2="12" y2="16.4"/><circle cx="12" cy="7.7" r="0.8" fill="currentColor" stroke="none"/></svg>',
  error:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.2"/><path d="m8.8 8.8 6.4 6.4M15.2 8.8l-6.4 6.4"/></svg>',
};

export interface KeyCopyToastProps {
  toast: ToastState;
}

export function KeyCopyToast({ toast }: KeyCopyToastProps) {
  const [shown, setShown] = useState(false);

  useEffect(() => {
    ensureStyleElement(STYLE_ID, TOAST_CSS);
  }, []);

  // 라이브 PickleToast.show 와 같이 매번 reflow 후 .show 를 붙여 진입 모션이 다시 보이게 한다.
  useEffect(() => {
    if (!toast.visible) {
      setShown(false);
      return;
    }
    setShown(false);
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setShown(true));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [toast.visible, toast.nonce]);

  return (
    <div
      id="pickleToast"
      className={`pk-toast pk-toast-${toast.type}${shown ? ' show' : ''}`}
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-pickle-toast="1"
      data-type={toast.type}
    >
      <span className="pk-toast-ico" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONS[toast.type] }} />
      <span className="pk-toast-msg">{toast.message}</span>
    </div>
  );
}
