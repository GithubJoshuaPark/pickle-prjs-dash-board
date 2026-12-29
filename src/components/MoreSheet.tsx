import type { LangCode } from '../types/dashboard';
import { FONT_SIZE_STEPS } from '../hooks/useFontSize';
import { FontSizeToggle } from './FontSizeToggle';
import type { TFn } from './shared';

export interface MoreSheetProps {
  t: TFn;
  lang: LangCode;
  open: boolean;
  onClose: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  onSetLang: (lang: LangCode) => void;
  onShare: () => void;
  onRefresh: () => void;
  onExport: () => void;
  onClearCache: () => void;
  onFontSelect: () => void;
  /** 📲 앱 설치 안내(PwaInstallSheet) 열기 — PR #25 */
  onPwaInstall: () => void;
  onOpenAuth: () => void;
  onLogout: () => void;
  isSignedIn: boolean;
  email: string;
  showAdminBadge: boolean;
  /** 🛡️ 관리자 전용 사용자 관리 버튼 노출 — 로그인 + Custom Claim admin + user_profile.roles 'admin' 이중 확인 */
  showAdminUsers: boolean;
  onAdminUsers: () => void;
  /** 현재 글씨체 이름 (#menuFontCurrent) — useFontSelect */
  fontName: string;
  /** 글자 크기 단계 · aria-label — useFontSize */
  fontSizeStep: number;
  fontSizeLabel: string;
  onFontSizeCycle: () => void;
}

/**
 * 더보기 바텀시트(#moreOverlay) — 한/En 언어 순환 · 글씨체/글자 크기 자리 · 테마 전환 ·
 * 공유 링크 복사 · 📲 앱 설치 안내(PwaInstallSheet · PR #25) · GitHub 실시간 커밋 새로고침 ·
 * JSON 내려받기 · 로컬 캐시 초기화, 그리고 시트 맨 아래 계정/로그인/로그아웃 블록(#acctBlock).
 * 라이브 index.html 의 DOM 구조·클래스·id 를 그대로 유지한다.
 */
export function MoreSheet({
  t,
  lang,
  open,
  onClose,
  isDark,
  onToggleTheme,
  onSetLang,
  onShare,
  onRefresh,
  onExport,
  onClearCache,
  onFontSelect,
  onPwaInstall,
  onOpenAuth,
  onLogout,
  isSignedIn,
  email,
  showAdminBadge,
  showAdminUsers,
  onAdminUsers,
  fontName,
  fontSizeStep,
  fontSizeLabel,
  onFontSizeCycle,
}: MoreSheetProps) {
  const isKo = lang !== 'en';
  const ctrlLabel = isKo ? '언어 · 글자 크기' : 'Language · Font Size';
  const fontSizeDelta = FONT_SIZE_STEPS[fontSizeStep] ?? 0;
  const themeLabel = isDark
    ? isKo
      ? '☀️ 라이트 모드로 전환'
      : '☀️ Switch to Light Mode'
    : isKo
      ? '🌙 다크 모드로 전환'
      : '🌙 Switch to Dark Mode';

  return (
    <div
      className={`overlay${open ? ' open' : ''}`}
      id="moreOverlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet" role="dialog" aria-modal="true">
        <div className="sheet-head">
          <div className="sheet-title" id="moreTitle">
            {t('moreTitle')}
          </div>
          <button type="button" className="btn-close" id="btnMoreClose" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="more-controls-row">
          <span className="more-ctrl-label" id="moreCtrlLabel">
            <span className="more-ctrl-label-text">{ctrlLabel}</span>
            <strong className="more-fs-value" id="moreFsValue" style={{ color: 'var(--accent)' }}>
              {` · +${fontSizeDelta}`}
            </strong>
          </span>
          <div className="more-ctrl-actions">
            {/* 글자 크기 순환토글 — 라이브 PickleFontSize 가 .more-font-slot 에 마운트하던 자리 */}
            <div className="more-font-slot">
              <FontSizeToggle step={fontSizeStep} label={fontSizeLabel} onCycle={onFontSizeCycle} />
            </div>
            <div className="lang-pill" role="group" aria-label="Language">
              <button type="button" id="btnKo" className={lang === 'ko' ? 'active' : undefined} onClick={() => onSetLang('ko')}>
                한
              </button>
              <button type="button" id="btnEn" className={lang === 'en' ? 'active' : undefined} onClick={() => onSetLang('en')}>
                En
              </button>
            </div>
          </div>
        </div>

        <button type="button" className="menu-btn" id="menuFontSelect" onClick={onFontSelect}>
          ✍️ <span id="menuFontLabel">글씨체 변경</span> ·{' '}
          <strong id="menuFontCurrent" style={{ color: 'var(--accent)' }}>
            {fontName}
          </strong>
        </button>
        <button type="button" className="menu-btn" id="menuTheme" onClick={onToggleTheme}>
          {themeLabel}
        </button>
        <button type="button" className="menu-btn" id="menuShare" onClick={onShare}>
          {t('menuShare')}
        </button>
        {/* PR #25 — 📲 앱 설치 안내(홈 화면에 바로가기 아이콘 추가): iOS·Android 브라우저별 안내 시트 */}
        <button
          type="button"
          className="menu-btn"
          id="menuPwaInstall"
          data-testid="more-pwa-install"
          onClick={onPwaInstall}
        >
          {t('morePwaInstall')}
        </button>
        <button type="button" className="menu-btn" id="menuRefresh" onClick={onRefresh}>
          {t('menuRefresh')}
        </button>
        <button type="button" className="menu-btn" id="menuExport" onClick={onExport}>
          {t('menuExport')}
        </button>
        <button type="button" className="menu-btn" id="menuClearCache" onClick={onClearCache}>
          {t('menuClear')}
        </button>
        {/* 2026-12-29 HQ PR — 관리자(Claim admin + user_profile.roles admin) 전용 사용자 관리 진입점 */}
        {showAdminUsers ? (
          <button
            type="button"
            className="menu-btn admin-menu-btn"
            id="menuAdminUsers"
            data-testid="more-admin-users"
            onClick={onAdminUsers}
          >
            {t('adminMenuButton')}
          </button>
        ) : null}

        {/* 실수로 로그아웃이 눌리지 않도록 계정 블록은 시트 맨 아래 */}
        <div className="acct-block" id="acctBlock">
          <button
            type="button"
            className={`menu-btn acct-login-btn${isSignedIn ? ' hidden' : ''}`}
            id="acctLoginBtn"
            onClick={onOpenAuth}
          >
            {t('acctLogin')}
          </button>
          <div className={`acct-user-row${isSignedIn ? '' : ' hidden'}`} id="acctUserRow">
            <div className="acct-id">
              <span className="acct-email" id="acctEmail" title={email}>
                {isSignedIn ? email : ''}
              </span>
              <span className={`acct-badge${showAdminBadge ? '' : ' hidden'}`} id="acctAdminBadge">
                admin
              </span>
            </div>
            <button type="button" className="acct-logout-btn" id="acctLogoutBtn" onClick={onLogout}>
              {t('acctLogout')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
