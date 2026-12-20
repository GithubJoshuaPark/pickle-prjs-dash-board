import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { authErrorKey } from '../hooks';
import type { AuthResult, LangCode } from '../types/dashboard';
import { COPY_FAIL_MSG, COPY_OK_MSG, InAppGuardBanner, isInAppBrowser } from './InAppGuard';
import { animatePop, type TFn, type ToastOptions } from './shared';

export interface AuthModalProps {
  t: TFn;
  lang: LangCode;
  open: boolean;
  onClose: () => void;
  signInWithGoogle: () => Promise<AuthResult>;
  signInWithEmail: (email: string, password: string) => Promise<AuthResult>;
  signUpWithEmail: (email: string, password: string) => Promise<AuthResult>;
  resendVerification: (email: string, password: string) => Promise<AuthResult>;
  sendPasswordReset: (email: string) => Promise<AuthResult>;
  onToast: (message: string, opts?: ToastOptions) => void;
}

type AuthMode = 'login' | 'signup' | 'reset';

function isValidEmail(v: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
}

/**
 * Auth 바텀시트(#authOverlay) — Google 로그인 · 이메일 로그인/회원가입 · 비밀번호 재설정.
 * 라이브 js/dashboard-app.js 의 openAuthSheet · renderAuthStatic · handle* 함수들을 그대로 옮겼다.
 * 인앱 브라우저에서는 시트 상단에 외부 브라우저 안내 배너(InAppGuardBanner)가 붙는다.
 */
export function AuthModal({
  t,
  lang,
  open,
  onClose,
  signInWithGoogle,
  signInWithEmail,
  signUpWithEmail,
  resendVerification,
  sendPasswordReset,
  onToast,
}: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [busy, setBusy] = useState(false);
  const [needsResend, setNeedsResend] = useState(false);
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [resetEmail, setResetEmail] = useState('');
  const [msg, setMsg] = useState('');
  const [resetMsg, setResetMsg] = useState('');

  const sheetRef = useRef<HTMLDivElement>(null);
  const bannerRef = useRef<HTMLDivElement>(null);

  // openAuthSheet — 열릴 때마다 입력·모드를 초기화하고 시트 팝 모션
  useEffect(() => {
    if (!open) return;
    setMode('login');
    setEmail('');
    setPw('');
    setResetEmail('');
    setNeedsResend(false);
    setBusy(false);
    setMsg('');
    setResetMsg('');
    const raf = requestAnimationFrame(() => animatePop(sheetRef.current));
    return () => cancelAnimationFrame(raf);
  }, [open]);

  const isReset = mode === 'reset';
  const isSignup = mode === 'signup';
  const isKo = lang !== 'en';

  const errText = (code: string | null | undefined) => t(authErrorKey(code));

  const setAuthMode = (next: AuthMode) => {
    setMode(next);
    if (next !== 'login') setNeedsResend(false);
    setMsg('');
    setResetMsg('');
    if (next === 'reset' && !resetEmail && email) setResetEmail(email);
  };

  const close = () => {
    onClose();
    setPw('');
    setNeedsResend(false);
    setMsg('');
    setResetMsg('');
    setBusy(false);
  };

  const handleAuthFormSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const trimmedEmail = email.trim();
    setMsg('');
    if (!isValidEmail(trimmedEmail)) {
      setMsg(t('authErrInvalidEmail'));
      return;
    }
    if (mode === 'signup') {
      if (pw.length < 6) {
        setMsg(t('authErrWeakPw'));
        return;
      }
    } else if (!pw) {
      setMsg(t('authErrPwRequired'));
      return;
    }
    setBusy(true);
    try {
      if (mode === 'signup') {
        const r = await signUpWithEmail(trimmedEmail, pw);
        if (r && r.ok && r.status === 'signed_up') {
          setNeedsResend(false);
          setMode('login');
          setEmail(trimmedEmail);
          setPw('');
          onToast(t('toastSignupEmailSent'), { type: 'success', duration: 3200 });
        } else if (r && r.status === 'mail_failed') {
          setMode('login');
          setNeedsResend(true);
          setEmail(trimmedEmail);
          setPw(pw);
          setMsg(t('authErrMailFailed'));
        } else {
          setMsg(errText(r && r.code));
        }
      } else {
        const r = await signInWithEmail(trimmedEmail, pw);
        if (r && r.ok && r.status === 'signed_in') {
          close();
        } else if (r && r.status === 'unverified') {
          setNeedsResend(true);
          onToast(t('toastEmailVerifyNeeded'), { type: 'warning', duration: 3200 });
        } else {
          setMsg(errText(r && r.code));
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleAuth = async () => {
    if (busy) return;
    setMsg('');
    /* 인앱 브라우저에서는 Google OAuth 가 403 disallowed_useragent 로 막힌다 — 403 대신 가드 안내 */
    if (isInAppBrowser()) {
      const banner = bannerRef.current;
      if (banner && typeof banner.scrollIntoView === 'function') {
        try {
          banner.scrollIntoView({ block: 'nearest' });
        } catch {
          /* 무시 */
        }
      }
      onToast(
        isKo
          ? '인앱 브라우저에서는 Google 로그인이 막혀요 — 외부 브라우저로 열거나 이메일·비밀번호로 로그인해 주세요'
          : 'Google sign-in is blocked in in-app browsers — open in an external browser or use email/password',
        { type: 'warning', duration: 3600 },
      );
      return;
    }
    setBusy(true);
    try {
      const r = await signInWithGoogle();
      if (r && r.ok && r.status === 'signed_in') {
        // Google 로그인은 성공 즉시 로그인 완료(로그인·회원가입 탭 모두) — 시트를 닫는다
        close();
      } else if (r && r.ok && r.status === 'redirecting') {
        onToast(t('toastRedirecting'), { type: 'info', duration: 3200 });
      } else if (r && r.status === 'cancelled') {
        onToast(t('toastAuthCancelled'), { type: 'info' });
      } else {
        setMsg(errText(r && r.code));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (busy) return;
    const trimmedEmail = email.trim();
    setMsg('');
    if (!isValidEmail(trimmedEmail)) {
      setMsg(t('authErrInvalidEmail'));
      return;
    }
    if (!pw) {
      setMsg(t('authErrPwRequired'));
      return;
    }
    setBusy(true);
    try {
      const r = await resendVerification(trimmedEmail, pw);
      if (r && r.ok && r.status === 'resent') {
        onToast(t('toastResendSent'), { type: 'success', duration: 3200 });
      } else if (r && r.ok && r.status === 'signed_in') {
        close();
      } else {
        setMsg(errText(r && r.code));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResetSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const trimmedEmail = resetEmail.trim();
    setResetMsg('');
    if (!isValidEmail(trimmedEmail)) {
      setResetMsg(t('authErrInvalidEmail'));
      return;
    }
    setBusy(true);
    try {
      const r = await sendPasswordReset(trimmedEmail);
      if (r && r.ok) {
        setEmail(trimmedEmail);
        setMode('login');
        onToast(t('toastResetSent'), { type: 'success', duration: 3200 });
      } else {
        setResetMsg(errText(r && r.code));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleBannerToast = (ok: boolean) => {
    onToast(ok ? COPY_OK_MSG : COPY_FAIL_MSG, { type: ok ? 'success' : 'warning', duration: 3400 });
  };

  const title = isReset ? t('authTitleReset') : isSignup ? t('authTitleSignup') : t('authTitleLogin');

  return (
    <div
      className={`overlay${open ? ' open' : ''}`}
      id="authOverlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        className={`sheet auth-sheet${busy ? ' is-busy' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="authTitle"
        ref={sheetRef}
      >
        <div className="sheet-head">
          <div className="sheet-title" id="authTitle">
            {title}
          </div>
          <button type="button" className="btn-close" id="btnAuthClose" onClick={close}>
            ✕
          </button>
        </div>

        {open && (
          <InAppGuardBanner
            url={typeof window !== 'undefined' ? window.location.href : ''}
            lang={lang}
            bannerRef={bannerRef}
            onToast={handleBannerToast}
          />
        )}

        <div className={`auth-seg${isReset ? ' hidden' : ''}`} id="authSeg" role="tablist">
          <button
            type="button"
            className={`auth-seg-btn${!isSignup ? ' active' : ''}`}
            id="authTabLogin"
            role="tab"
            aria-selected={!isSignup}
            disabled={busy}
            onClick={() => {
              if (!busy) setAuthMode('login');
            }}
          >
            {t('authTabLogin')}
          </button>
          <button
            type="button"
            className={`auth-seg-btn${isSignup ? ' active' : ''}`}
            id="authTabSignup"
            role="tab"
            aria-selected={isSignup}
            disabled={busy}
            onClick={() => {
              if (!busy) setAuthMode('signup');
            }}
          >
            {t('authTabSignup')}
          </button>
        </div>

        <div className={`auth-body${isReset ? ' hidden' : ''}`} id="authMainView">
          <button type="button" className="auth-google-btn" id="authGoogleBtn" disabled={busy} onClick={() => void handleGoogleAuth()}>
            <svg className="auth-google-g" viewBox="0 0 48 48" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
              />
              <path
                fill="#4285F4"
                d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
              />
              <path
                fill="#FBBC05"
                d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
              />
              <path
                fill="#34A853"
                d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
              />
            </svg>
            <span id="authGoogleLabel">{isSignup ? t('authGoogleSignup') : t('authGoogleLogin')}</span>
          </button>
          <div className="auth-divider">
            <span id="authOrLabel">{t('authOr')}</span>
          </div>
          <form id="authForm" noValidate onSubmit={(e) => void handleAuthFormSubmit(e)}>
            <label className="auth-field">
              <span className="auth-label" id="authEmailLabel">
                {t('authEmailLabel')}
              </span>
              <input
                type="email"
                id="authEmail"
                className="auth-input"
                autoComplete="email"
                inputMode="email"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label className="auth-field">
              <span className="auth-label" id="authPwLabel">
                {t('authPwLabel')}
              </span>
              <input
                type="password"
                id="authPw"
                className="auth-input"
                autoComplete={isSignup ? 'new-password' : 'current-password'}
                placeholder={isSignup ? t('authPwHintSignup') : '••••••••'}
                value={pw}
                onChange={(e) => setPw(e.target.value)}
              />
            </label>
            <div className={`auth-msg${msg ? '' : ' hidden'}`} id="authMsg" role="alert">
              {msg}
            </div>
            <button type="submit" className="btn-primary auth-submit" id="authSubmitBtn" disabled={busy}>
              {isSignup ? t('authSubmitSignup') : t('authSubmitLogin')}
            </button>
          </form>
          <button
            type="button"
            className={`auth-link${isSignup || isReset ? ' hidden' : ''}`}
            id="authForgotBtn"
            disabled={busy}
            onClick={() => {
              if (!busy) setAuthMode('reset');
            }}
          >
            {t('authForgot')}
          </button>
          <button
            type="button"
            className={`auth-link${needsResend && !isSignup && !isReset ? '' : ' hidden'}`}
            id="authResendBtn"
            disabled={busy}
            onClick={() => void handleResendVerification()}
          >
            {t('authResend')}
          </button>
        </div>

        <div className={`auth-body${isReset ? '' : ' hidden'}`} id="authResetView">
          <p className="auth-desc" id="authResetDesc">
            {t('authResetDesc')}
          </p>
          <form id="authResetForm" noValidate onSubmit={(e) => void handleResetSubmit(e)}>
            <label className="auth-field">
              <span className="auth-label" id="authResetEmailLabel">
                {t('authEmailLabel')}
              </span>
              <input
                type="email"
                id="authResetEmail"
                className="auth-input"
                autoComplete="email"
                inputMode="email"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                placeholder="name@example.com"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
              />
            </label>
            <div className={`auth-msg${resetMsg ? '' : ' hidden'}`} id="authResetMsg" role="alert">
              {resetMsg}
            </div>
            <button type="submit" className="btn-primary auth-submit" id="authResetSubmitBtn" disabled={busy}>
              {t('authResetSubmit')}
            </button>
          </form>
          <button
            type="button"
            className="auth-link"
            id="authBackLoginBtn"
            disabled={busy}
            onClick={() => {
              if (!busy) setAuthMode('login');
            }}
          >
            {t('authBackLogin')}
          </button>
        </div>
      </div>
    </div>
  );
}
