import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { adminErrorKey, deleteAdminUser, useAdminUsers } from '../hooks/useAdminUsers';
import type { AdminUser, LangCode } from '../types/dashboard';
import { animatePop, matchesQuery, playChime } from './shared';
import type { TFn, ToastOptions } from './shared';

export interface AdminUsersViewProps {
  t: TFn;
  lang: LangCode;
  open: boolean;
  onClose: () => void;
  onToast: (message: string, opts?: ToastOptions) => void;
}

const SYNC_BADGE_KEY: Record<AdminUser['syncStatus'], string> = {
  matched: 'adminBadgeMatched',
  auth_only: 'adminBadgeAuthOnly',
  profile_only: 'adminBadgeProfileOnly',
};

/** YYYY.MM.DD (기기 로캘과 무관한 짧은 표기 · 390px 폭 절약) */
function formatAdminDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
}

/** UID 축약 — 앞 6자 … 뒤 4자 */
function shortUid(uid: string): string {
  if (uid.length <= 12) return uid;
  return `${uid.slice(0, 6)}…${uid.slice(-4)}`;
}

function isProtectedUser(user: AdminUser): boolean {
  return user.isAdmin || user.isSelf;
}

/** 2단계 삭제 확인에 입력해야 하는 값 — 이메일이 없으면 UID */
function confirmExpectedValue(user: AdminUser): string {
  const email = (user.email || '').trim();
  return email || user.uid;
}

/**
 * 관리자 전용 사용자 관리 뷰(#adminUsersOverlay · 2026-12-29 HQ PR)
 *
 *  · 더보기 시트의 `🛡️ 사용자 관리` 는 Custom Claim admin + user_profile.roles 에 admin 이 모두 있을 때만 열린다.
 *  · 상단 KPI(Auth · user_profile · 정상 매칭 · 불일치/고아) + 새로고침 + 검색(이메일/UID)
 *  · 사용자 카드: 이메일 · 축약 UID · 역할 배지 · 동기화 배지(일치/Auth만/프로필만) · 최근 로그인/가입일
 *  · 관리자·본인 계정은 삭제 버튼 대신 `보호됨` 배지, 일반 사용자는 2단계 이메일 확인 모달 후 완전 삭제.
 */
export function AdminUsersView({ t, lang, open, onClose, onToast }: AdminUsersViewProps) {
  const { data, loading, errorKey, reload } = useAdminUsers(open);
  const [query, setQuery] = useState('');
  const [confirmTarget, setConfirmTarget] = useState<AdminUser | null>(null);
  const [confirmInput, setConfirmInput] = useState('');
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);
  const confirmSheetRef = useRef<HTMLDivElement>(null);

  const closeConfirm = useCallback(() => {
    if (busy) return;
    setConfirmTarget(null);
    setConfirmInput('');
    setConfirmError(null);
  }, [busy]);

  // 열릴 때마다 검색·확인 모달 상태 초기화 + 시트 팝 모션
  useEffect(() => {
    if (!open) {
      setConfirmTarget(null);
      setConfirmInput('');
      setConfirmError(null);
      setBusy(false);
      return;
    }
    setQuery('');
    const raf = requestAnimationFrame(() => animatePop(sheetRef.current));
    return () => cancelAnimationFrame(raf);
  }, [open]);

  useEffect(() => {
    if (!confirmTarget) return;
    const raf = requestAnimationFrame(() => animatePop(confirmSheetRef.current));
    return () => cancelAnimationFrame(raf);
  }, [confirmTarget]);

  const users = data?.users ?? [];
  const summary = data?.summary ?? null;
  const filtered = useMemo(
    () => users.filter((u) => matchesQuery(query, [u.email, u.uid, u.displayName])),
    [users, query],
  );
  const mismatchCount = summary ? summary.authOnlyCount + summary.profileOnlyCount : 0;

  const openConfirm = (user: AdminUser) => {
    if (isProtectedUser(user) || busy) return;
    setConfirmTarget(user);
    setConfirmInput('');
    setConfirmError(null);
    playChime();
  };

  const expectedValue = confirmTarget ? confirmExpectedValue(confirmTarget) : '';
  const canConfirm =
    Boolean(confirmTarget) &&
    expectedValue.trim() !== '' &&
    confirmInput.trim().toLowerCase() === expectedValue.trim().toLowerCase();

  const handleDelete = async () => {
    if (!confirmTarget || !canConfirm || busy) return;
    const target = confirmTarget;
    setBusy(true);
    setConfirmError(null);
    try {
      const res = await deleteAdminUser(target.uid, confirmInput.trim());
      const c = res.counts;
      const storageDeleted = (c.storageEssays || 0) + (c.storageMusic || 0);
      const firestoreDeleted =
        (c.essays || 0) + (c.tracks || 0) + (c.comments || 0) + (c.pbscDeleted || 0) + (c.profileDeleted || 0);
      playChime();
      onToast(
        t('adminDeletedToast', { storage: storageDeleted, firestore: firestoreDeleted, auth: c.authDeleted || 0 }),
        { type: 'success', duration: 4200 },
      );
      setConfirmTarget(null);
      setConfirmInput('');
      setBusy(false);
      await reload();
    } catch (err) {
      setBusy(false);
      setConfirmError(adminErrorKey(err));
    }
  };

  return (
    <>
      <div
        className={`overlay${open ? ' open' : ''}`}
        id="adminUsersOverlay"
        onClick={(e) => {
          if (e.target === e.currentTarget && !busy) onClose();
        }}
      >
        <div
          className="sheet admin-sheet"
          role="dialog"
          aria-modal="true"
          aria-labelledby="adminUsersTitle"
          lang={lang === 'en' ? 'en' : 'ko'}
          ref={sheetRef}
        >
          <div className="sheet-head">
            <div className="sheet-title" id="adminUsersTitle">
              {t('adminUsersTitle')}
            </div>
            <button
              type="button"
              className="btn-close"
              id="btnAdminUsersClose"
              aria-label={t('close')}
              onClick={onClose}
            >
              ✕
            </button>
          </div>

          <div className="admin-kpi-row" id="adminKpiRow">
            <div className="admin-kpi">
              <span className="admin-kpi-val" id="adminKpiAuth">
                {summary ? summary.authCount : '-'}
              </span>
              <span className="admin-kpi-label">{t('adminKpiAuth')}</span>
            </div>
            <div className="admin-kpi">
              <span className="admin-kpi-val" id="adminKpiProfile">
                {summary ? summary.profileCount : '-'}
              </span>
              <span className="admin-kpi-label">{t('adminKpiProfile')}</span>
            </div>
            <div className="admin-kpi">
              <span className="admin-kpi-val" id="adminKpiMatched">
                {summary ? summary.matchedCount : '-'}
              </span>
              <span className="admin-kpi-label">{t('adminKpiMatched')}</span>
            </div>
            <div className={`admin-kpi${mismatchCount > 0 ? ' is-warn' : ''}`}>
              <span className="admin-kpi-val" id="adminKpiMismatch">
                {summary ? mismatchCount : '-'}
              </span>
              <span className="admin-kpi-label">{t('adminKpiMismatch')}</span>
            </div>
          </div>

          <div className="admin-toolbar">
            <input
              id="adminSearchInput"
              className="admin-search-input"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('adminSearchPlaceholder')}
              aria-label={t('adminSearchPlaceholder')}
              autoComplete="off"
              spellCheck={false}
            />
            <button
              type="button"
              className="btn-key-pill admin-refresh-btn"
              id="adminRefreshBtn"
              onClick={() => void reload()}
              disabled={loading}
            >
              {loading ? t('adminRefreshing') : t('adminRefresh')}
            </button>
          </div>

          {errorKey ? (
            <div className="admin-notice is-error" id="adminError" role="alert">
              {t(errorKey)}
            </div>
          ) : null}

          {loading && !data ? (
            <div className="admin-notice" id="adminLoading">
              {t('adminLoading')}
            </div>
          ) : null}

          {data && filtered.length === 0 ? (
            <div className="admin-notice" id="adminEmpty">
              {t('adminEmpty')}
            </div>
          ) : null}

          <div className="admin-user-list" id="adminUserList">
            {filtered.map((user) => {
              const protectedUser = isProtectedUser(user);
              const roles = user.roles && user.roles.length > 0 ? user.roles : ['user'];
              const joined = formatAdminDate(user.joinedDt || user.createdAt) || t('adminNever');
              const lastLogin = formatAdminDate(user.latestLoginDt || user.lastSignInTime) || t('adminNever');
              return (
                <div
                  key={user.uid}
                  className={`admin-user-card${protectedUser ? ' is-protected' : ''}`}
                  data-uid={user.uid}
                  data-sync={user.syncStatus}
                  data-protected={protectedUser ? 'true' : 'false'}
                  data-testid="admin-user-card"
                >
                  <div className="admin-user-top">
                    <span className="admin-user-email" title={user.email || user.uid}>
                      {user.email || t('adminNoEmail')}
                    </span>
                    <span className={`admin-sync-badge is-${user.syncStatus}`}>
                      {t(SYNC_BADGE_KEY[user.syncStatus])}
                    </span>
                  </div>
                  <div className="admin-user-uid" title={user.uid}>
                    <span className="admin-user-uid-label">{t('adminUidLabel')}</span> {shortUid(user.uid)}
                  </div>
                  <div className="admin-user-badges">
                    {roles.map((role) => (
                      <span
                        key={role}
                        className={`admin-badge admin-badge-role${role === 'admin' ? ' is-admin' : ''}`}
                      >
                        {role}
                      </span>
                    ))}
                    {user.isSelf ? <span className="admin-badge admin-badge-self">{t('adminBadgeSelf')}</span> : null}
                    {protectedUser ? (
                      <span className="admin-badge admin-badge-protected" data-testid="admin-protected-badge">
                        🔒 {t('adminBadgeProtected')}
                      </span>
                    ) : null}
                  </div>
                  <div className="admin-user-dates">
                    <span>
                      {t('adminJoinedLabel')} {joined}
                    </span>
                    <span className="admin-dot">·</span>
                    <span>
                      {t('adminLastLoginLabel')} {lastLogin}
                    </span>
                  </div>
                  {protectedUser ? null : (
                    <div className="admin-user-actions">
                      <button
                        type="button"
                        className="admin-delete-btn"
                        data-testid="admin-delete-btn"
                        onClick={() => openConfirm(user)}
                      >
                        {t('adminDelete')}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {summary && summary.adminCount > 0 ? (
            <div className="admin-foot-note">{`${t('adminProtectedHint')} · admin ${summary.adminCount}`}</div>
          ) : null}
        </div>
      </div>

      {confirmTarget ? (
        <div
          className="overlay open admin-confirm-overlay"
          id="adminConfirmOverlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeConfirm();
          }}
        >
          <div
            className="sheet admin-confirm-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="adminConfirmTitle"
            ref={confirmSheetRef}
          >
            <div className="sheet-head">
              <div className="sheet-title" id="adminConfirmTitle">
                {t('adminConfirmTitle')}
              </div>
              <button
                type="button"
                className="btn-close"
                id="btnAdminConfirmClose"
                aria-label={t('close')}
                onClick={closeConfirm}
                disabled={busy}
              >
                ✕
              </button>
            </div>
            <p className="admin-confirm-desc">{t('adminConfirmDesc')}</p>
            <div className="admin-confirm-target">
              <span className="admin-confirm-label">{t('adminConfirmTarget')}</span>
              <strong id="adminConfirmTargetValue">{confirmTarget.email || confirmTarget.uid}</strong>
              <span className="admin-confirm-uid">UID {confirmTarget.uid}</span>
            </div>
            <ul className="sheet-ul admin-confirm-list">
              <li>{t('adminConfirmItemStorage', { uid: confirmTarget.uid })}</li>
              <li>{t('adminConfirmItemFirestore')}</li>
              <li>{t('adminConfirmItemAuth')}</li>
            </ul>
            <label className="auth-field admin-confirm-field">
              <span className="auth-label">{t('adminConfirmEmailPrompt')}</span>
              <input
                className="auth-input"
                id="adminConfirmInput"
                type="text"
                value={confirmInput}
                onChange={(e) => setConfirmInput(e.target.value)}
                placeholder={t('adminConfirmEmailPlaceholder')}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                disabled={busy}
              />
            </label>
            {confirmError ? (
              <div className="admin-confirm-error" id="adminConfirmError" role="alert">
                {t(confirmError)}
              </div>
            ) : null}
            <div className="admin-confirm-actions">
              <button
                type="button"
                className="btn-key-pill"
                id="adminConfirmCancel"
                onClick={closeConfirm}
                disabled={busy}
              >
                {t('adminConfirmCancel')}
              </button>
              <button
                type="button"
                className="btn-primary admin-confirm-delete"
                id="adminConfirmDelete"
                onClick={() => void handleDelete()}
                disabled={!canConfirm || busy}
              >
                {busy ? t('adminConfirmBusy') : t('adminConfirmDelete')}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
