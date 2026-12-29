import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdminUsersView,
  AuthModal,
  CalendarChart,
  DetailSheet,
  ExtraLists,
  FontSelectModal,
  FontSizeBadge,
  HIDDEN_TOAST,
  Header,
  HeroKpis,
  KeyCopyToast,
  MoreSheet,
  ProjectsSection,
  PwaInstallSheet,
  PwaSplash,
  SHARE_URL,
  TimelineSection,
  animatePop,
  calcDaysTogether,
  copyTextSafe,
  playChime,
} from './components';
import type { ActiveTab, LiveCommit, ToastOptions, ToastState } from './components';
import {
  DATA_CACHE_KEY,
  SNAPSHOT_KEY,
  authErrorKey,
  useAuth,
  useDashboardData,
  useFontSelect,
  useFontSize,
  useKeyCopy,
  usePrjBtnStyle,
  usePwaInstall,
  useRtdbI18n,
  useTheme,
} from './hooks';
import type { AuthUser, PickleKeyType, ProjectItem } from './types/dashboard';

const GH_CACHE_KEY = 'pickle-dash:gh-live-v1';
const GH_TTL_MS = 10 * 60 * 1000;
const LIKES_PRJ_KEY = 'pickle-dash:likes:projects';
const LIKES_TL_KEY = 'pickle-dash:likes:timeline';
const TOAST_DEFAULT_MS = 2600;

function readLikes(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return new Set(parsed.filter((v): v is string => typeof v === 'string'));
      }
    }
  } catch {
    /* 손상된 저장값 → 빈 좋아요 */
  }
  return new Set<string>();
}

/**
 * Pickle Projects Dashboard — Step 3: 전체 UI 컴포넌트 분할 이관 · Step 4: 공통 스크립트·PWA 이관 (2026-12-20)
 *
 *  라이브 바닐라 앱(index.html · js/dashboard-app.js)의 DOM 구조·클래스·id·접근성을
 *  `src/components/` 의 컴포넌트들로 그대로 옮기고, Step 2의 5종 훅
 *  (useTheme · useRtdbI18n · useAuth · useDashboardData · useKeyCopy)과 연결한 실제 대시보드 앱이다.
 *  Step 4에서 라이브 공통 스크립트 3종(FontSelect · PickleFontSize · PrjBtnStyle)과
 *  #pwaSplash 스플래시를 훅/컴포넌트(useFontSelect · useFontSize · usePrjBtnStyle · PwaSplash)로,
 *  정적 자산은 `public/` 으로 옮겼다. 라이브 파일(index.html · css/ · js/ · assets/ · data/)은
 *  Step 5까지 그대로 보존한다.
 */
export default function App() {
  const i18n = useRtdbI18n();
  const { lang, t, pick, setLang } = i18n;
  const theme = useTheme();
  const dashboard = useDashboardData();
  const auth = useAuth();
  const { copyKey, hideToast: hideKeyToast, toast: keyToast, toastKey: keyToastKey } = useKeyCopy();
  // Step 4 — 라이브 공통 스크립트 3종 이관: 글씨체 시트 · 글자 크기 4단계 · 유리 버튼(PrjBtnStyle)
  const fontSelect = useFontSelect();
  const fontSize = useFontSize({ lang });
  usePrjBtnStyle();
  // PR #25 — 📲 앱 설치 안내(PwaInstallSheet) · beforeinstallprompt 원클릭 설치
  const pwaInstall = usePwaInstall();

  const data = dashboard.data;

  const [activeTab, setActiveTab] = useState<ActiveTab>('summary');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [summaryFilter, setSummaryFilter] = useState<'all' | 'liked'>('all');
  const [likedPrjSet, setLikedPrjSet] = useState<Set<string>>(() => readLikes(LIKES_PRJ_KEY));
  const [likedTlSet, setLikedTlSet] = useState<Set<string>>(() => readLikes(LIKES_TL_KEY));
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [extraOpen, setExtraOpen] = useState(false);
  const [liveCommits, setLiveCommits] = useState<LiveCommit[]>([]);
  const [detailProject, setDetailProject] = useState<ProjectItem | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  // 2026-12-29 HQ PR — 관리자 전용 사용자 관리 뷰(Claim admin + user_profile.roles admin 이중 확인 시에만 열림)
  const [adminUsersOpen, setAdminUsersOpen] = useState(false);
  const [uiToast, setUiToast] = useState<ToastState>(HIDDEN_TOAST);
  const toastTimerRef = useRef<number | null>(null);

  /* ───────────────────────── 토스트 (PickleToast 싱글턴) ───────────────────────── */

  const showToast = useCallback(
    (message: string, opts?: ToastOptions) => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      hideKeyToast(); // 일반 토스트가 뜨면 키 복사 토스트와 겹치지 않게 정리
      const duration =
        typeof opts?.duration === 'number' && opts.duration > 0 ? opts.duration : TOAST_DEFAULT_MS;
      setUiToast((prev) => ({
        visible: true,
        message,
        type: opts?.type ?? 'info',
        nonce: prev.nonce + 1,
      }));
      toastTimerRef.current = window.setTimeout(() => {
        toastTimerRef.current = null;
        setUiToast((prev) => ({ ...prev, visible: false }));
      }, duration);
    },
    [hideKeyToast],
  );

  useEffect(
    () => () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    },
    [],
  );

  /* ───────────────────────── 인식표 키 복사 ───────────────────────── */

  const handleCopyKey = useCallback(
    async (type: PickleKeyType, id: string, title: string) => {
      const ok = await copyKey(type, id, title);
      if (ok) {
        // 라이브 copyPickleKey — 성공 시 차임 + 키 복사 토스트
        if (toastTimerRef.current !== null) {
          window.clearTimeout(toastTimerRef.current);
          toastTimerRef.current = null;
        }
        setUiToast((prev) => ({ ...prev, visible: false }));
        playChime();
      }
    },
    [copyKey],
  );

  /* ───────────────────────── 좋아요 (localStorage 유지) ───────────────────────── */

  const saveLikes = useCallback((prj: Set<string>, tl: Set<string>) => {
    try {
      localStorage.setItem(LIKES_PRJ_KEY, JSON.stringify(Array.from(prj)));
      localStorage.setItem(LIKES_TL_KEY, JSON.stringify(Array.from(tl)));
    } catch {
      /* 저장소 사용 불가 → 현재 세션만 유지 */
    }
  }, []);

  const togglePrjLike = useCallback(
    (id: string) => {
      const willLike = !likedPrjSet.has(id);
      const next = new Set(likedPrjSet);
      if (willLike) next.add(id);
      else next.delete(id);
      setLikedPrjSet(next);
      saveLikes(next, likedTlSet);
      playChime();
      showToast(
        lang === 'en'
          ? willLike
            ? 'Added to Favorites ❤️'
            : 'Removed from Favorites'
          : willLike
            ? '좋아요에 추가했어요 ❤️'
            : '좋아요를 해제했어요',
      );
    },
    [lang, likedPrjSet, likedTlSet, saveLikes, showToast],
  );

  const toggleTlLike = useCallback(
    (id: string) => {
      const willLike = !likedTlSet.has(id);
      const next = new Set(likedTlSet);
      if (willLike) next.add(id);
      else next.delete(id);
      setLikedTlSet(next);
      saveLikes(likedPrjSet, next);
      playChime();
      showToast(
        lang === 'en'
          ? willLike
            ? 'Added to Favorites ❤️'
            : 'Removed from Favorites'
          : willLike
            ? '좋아요에 추가했어요 ❤️'
            : '좋아요를 해제했어요',
      );
    },
    [lang, likedPrjSet, likedTlSet, saveLikes, showToast],
  );

  const toggleLikedFilter = () => {
    setSummaryFilter((prev) => (prev === 'liked' ? 'all' : 'liked'));
    playChime();
  };

  /* ───────────────────────── GitHub 실시간 커밋 (10분 TTL 캐시) ───────────────────────── */

  const syncingRef = useRef(false);

  const syncGitHubLive = useCallback(
    async (force = false) => {
      try {
        if (!force) {
          try {
            const raw = localStorage.getItem(GH_CACHE_KEY);
            if (raw) {
              const cached = JSON.parse(raw) as { ts?: number; commits?: LiveCommit[] };
              if (
                cached &&
                typeof cached.ts === 'number' &&
                Date.now() - cached.ts < GH_TTL_MS &&
                Array.isArray(cached.commits)
              ) {
                setLiveCommits(cached.commits);
                return;
              }
            }
          } catch {
            /* 손상된 캐시 → 새로 요청 */
          }
        }
        if (syncingRef.current) return;
        syncingRef.current = true;
        try {
          const user = data?.meta.githubUser || 'GithubJoshuaPark';
          const reposResp = await fetch(`https://api.github.com/users/${user}/repos?sort=pushed&per_page=6`);
          if (!reposResp.ok) throw new Error('rate');
          const repos = (await reposResp.json()) as Array<{ name: string; size?: number; html_url?: string }>;
          const collected: LiveCommit[] = [];
          for (const r of repos.slice(0, 5)) {
            if (!r.size) continue;
            const cResp = await fetch(`https://api.github.com/repos/${user}/${r.name}/commits?per_page=2`);
            if (!cResp.ok) continue;
            const commits = (await cResp.json()) as Array<{
              sha?: string;
              html_url?: string;
              commit?: { message?: string; author?: { date?: string } };
            }>;
            commits.forEach((c) => {
              const iso = (c.commit && c.commit.author && c.commit.author.date) || '';
              const dateStr = iso ? iso.slice(0, 10) : '';
              collected.push({
                repo: r.name,
                sha: c.sha || '',
                date: dateStr,
                message: c.commit && c.commit.message ? c.commit.message.split('\n')[0] : '',
                url: c.html_url || r.html_url || '',
              });
            });
          }
          if (collected.length) {
            setLiveCommits(collected);
            try {
              localStorage.setItem(GH_CACHE_KEY, JSON.stringify({ ts: Date.now(), commits: collected }));
            } catch {
              /* 저장소 사용 불가 → 메모리만 유지 */
            }
            if (force) {
              playChime();
              showToast(t('syncLive'));
            }
          }
        } finally {
          syncingRef.current = false;
        }
      } catch {
        /* 실패 → 캐시 데이터 유지 (라이브 syncMode syncCached 와 동일) */
      }
    },
    [data, showToast, t],
  );

  const hasSyncedLiveRef = useRef(false);
  useEffect(() => {
    if (!data || hasSyncedLiveRef.current) return;
    hasSyncedLiveRef.current = true;
    void syncGitHubLive(false);
  }, [data, syncGitHubLive]);

  /* ───────────────────────── 탭 · 검색 ───────────────────────── */

  const firstTabRenderRef = useRef(true);
  useEffect(() => {
    if (firstTabRenderRef.current) {
      firstTabRenderRef.current = false;
      return;
    }
    animatePop(document.getElementById(activeTab === 'summary' ? 'viewSummary' : 'viewTimeline'));
  }, [activeTab]);

  const handleToggleSearch = () => {
    if (!searchOpen) {
      setSearchOpen(true);
      requestAnimationFrame(() => searchInputRef.current?.focus());
    } else {
      setSearchOpen(false);
      if (searchQuery) setSearchQuery('');
    }
  };

  const handleSearchChange = (value: string) => setSearchQuery(value);

  const handleClearSearch = () => {
    setSearchQuery('');
    searchInputRef.current?.focus();
  };

  /* ───────────────────────── 상세 시트 ───────────────────────── */

  const openProject = (project: ProjectItem) => setDetailProject(project);
  const closeDetail = () => setDetailProject(null);
  const detailLiked = detailProject ? likedPrjSet.has(detailProject.id) : false;
  const handleDetailLike = () => {
    if (detailProject) togglePrjLike(detailProject.id);
  };

  /* ───────────────────────── 공유 · 더보기 메뉴 ───────────────────────── */

  const handleShareButton = useCallback(async () => {
    const isKo = lang !== 'en';
    const ok = await copyTextSafe(SHARE_URL);
    if (ok) {
      playChime();
      showToast(isKo ? '대시보드 링크를 복사했어요! 🔗' : 'Dashboard link copied! 🔗');
    } else {
      showToast(isKo ? '복사에 실패했어요. 주소를 직접 복사해 주세요.' : 'Copy failed. Please copy the URL.');
    }
  }, [lang, showToast]);

  const handleMenuShare = useCallback(async () => {
    setMoreOpen(false);
    const isKo = lang !== 'en';
    const inviteText = isKo
      ? `나의 지식 증강과 프로젝트 여정을 한눈에 모아 둔 개인 대시보드예요 ✨\n매일의 학습과 프로젝트 고도화 기록이 차곡차곡 쌓이는 흐름을 같이 구경해 보세요!\n\n${SHARE_URL}`
      : `Here's my personal Pickle Dashboard tracking knowledge growth, projects, and daily momentum ✨\n\n${SHARE_URL}`;
    const ok = await copyTextSafe(inviteText);
    if (ok) {
      playChime();
      showToast(isKo ? '대시보드 초대 문구와 링크를 복사했어요! 💚' : 'Copied dashboard invite & link! 💚');
    } else {
      showToast(isKo ? '복사에 실패했어요. 주소를 직접 복사해 주세요.' : 'Copy failed. Please copy the URL.');
    }
  }, [lang, showToast]);

  const handleMenuRefresh = () => {
    setMoreOpen(false);
    void syncGitHubLive(true);
  };

  const handleMenuExport = () => {
    setMoreOpen(false);
    if (!data) return;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pickle-dashboard-snapshot.json';
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleMenuClearCache = () => {
    try {
      localStorage.removeItem(SNAPSHOT_KEY);
      localStorage.removeItem(DATA_CACHE_KEY);
      localStorage.removeItem(GH_CACHE_KEY);
    } catch {
      /* 무시 */
    }
    setMoreOpen(false);
    // Service Worker 캐시 정리 — 이 앱의 `dashboard-sw-*` 캐시만 지운다(같은 github.io 오리진의
    // `tld-*` · `daily-express-sw-*` 등 다른 앱 캐시는 절대 건드리지 않는다).
    // 이 앱 스코프(BASE_URL)의 SW 등록만 해제한 뒤 `?_cb=` 로 캐시를 우회해 새로고침한다.
    void (async () => {
      try {
        if (typeof caches !== 'undefined' && typeof caches.keys === 'function') {
          const keys = await caches.keys();
          await Promise.all(
            keys.filter((k) => k.startsWith('dashboard-sw-')).map((k) => caches.delete(k)),
          );
        }
      } catch {
        /* Cache API 불가 무시 */
      }
      try {
        if ('serviceWorker' in navigator && navigator.serviceWorker.getRegistrations) {
          const basePath = new URL(import.meta.env.BASE_URL, window.location.origin).pathname;
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(
            regs
              .filter((reg) => {
                try {
                  return new URL(reg.scope).pathname.startsWith(basePath);
                } catch {
                  return false;
                }
              })
              .map((reg) => reg.unregister()),
          );
        }
      } catch {
        /* SW 불가 무시 */
      }
      let nextUrl = window.location.href;
      try {
        const u = new URL(window.location.href);
        u.searchParams.set('_cb', String(Date.now()));
        nextUrl = u.toString();
      } catch {
        /* URL 파싱 불가 무시 */
      }
      window.location.replace(nextUrl);
    })();
  };

  const handleMenuTheme = () => {
    theme.toggleTheme();
    setMoreOpen(false);
  };

  const handleFontSelect = () => {
    // 라이브 FontSelect 피커: 더보기 시트를 닫고 글씨체 선택 시트(.fs-backdrop.open)를 연다
    setMoreOpen(false);
    fontSelect.openPicker();
  };

  const handlePwaInstall = () => {
    // PR #25 — 더보기 시트를 닫고 📲 앱 설치 안내(PwaInstallSheet · #pwaInstallBackdrop.open)를 연다
    setMoreOpen(false);
    pwaInstall.openPwaInstall();
  };

  const handleOpenAuth = () => {
    setMoreOpen(false);
    setAuthOpen(true);
  };

  const handleOpenAdminUsers = () => {
    setMoreOpen(false);
    setAdminUsersOpen(true);
  };

  const handleLogout = useCallback(async () => {
    const r = await auth.signOut();
    if (r && r.ok) {
      playChime();
      showToast(t('toastLoggedOut'), { type: 'info' });
    } else {
      showToast(t(authErrorKey(r && r.code)), { type: 'error' });
    }
  }, [auth, showToast, t]);

  /* ───────────────────────── 로그인 완료 감지 (웰컴 토스트) ───────────────────────── */

  const prevUserRef = useRef<AuthUser | null>(null);
  const authOpenRef = useRef(authOpen);
  authOpenRef.current = authOpen;
  useEffect(() => {
    const prev = prevUserRef.current;
    const cur = auth.user;
    prevUserRef.current = cur;
    if (!prev && cur) {
      // 로그인 완료(이메일·Google·리디렉트·늦게 끝난 팝업 포함) — 시트를 닫고 한 번만 환영 토스트
      if (authOpenRef.current) setAuthOpen(false);
      playChime();
      showToast(t('toastWelcome'), { type: 'success' });
    }
  }, [auth.user, showToast, t]);

  /* ───────────────────────── 파생 값 ───────────────────────── */

  const joinedDays = useMemo(() => calcDaysTogether(data?.meta.joinedAt), [data?.meta.joinedAt]);
  const projectsCount = data ? data.projects.length : 0;
  const commitsCount = useMemo(
    () => (data ? data.projects.reduce((acc, p) => acc + (p.commitsCount || 0), 0) : 0),
    [data],
  );

  const keyToastVisible = keyToast.visible && keyToast.ok;
  const activeToast: ToastState = uiToast.visible
    ? uiToast
    : keyToastVisible
      ? { visible: true, message: t(keyToastKey), type: 'info', nonce: keyToast.updatedAt ?? 0 }
      : HIDDEN_TOAST;

  const acctEmail = auth.user?.email || auth.user?.displayName || '';
  const showAdminBadge = Array.isArray(auth.user?.roles) && auth.user.roles.includes('admin');
  // 관리자 전용 사용자 관리 진입 — 로그인 + Custom Claim isAdmin + user_profile.roles 에 'admin' 포함(이중 확인)
  const profileRoles = Array.isArray(auth.profile?.roles) ? auth.profile.roles : [];
  const showAdminUsers = auth.isSignedIn && auth.isAdmin && profileRoles.includes('admin');
  const iconSrc = `${import.meta.env.BASE_URL}icon-192.png`;

  return (
    <>
      <PwaSplash />
      <div className="app-shell">
        <Header
          lang={lang}
          t={t}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          searchOpen={searchOpen}
          searchQuery={searchQuery}
          searchInputRef={searchInputRef}
          onToggleSearch={handleToggleSearch}
          onSearchChange={handleSearchChange}
          onClearSearch={handleClearSearch}
          onShare={() => void handleShareButton()}
          onOpenMore={() => setMoreOpen(true)}
          iconSrc={iconSrc}
        />

        {/* Summary View */}
        <main id="viewSummary" className={activeTab === 'summary' ? undefined : 'hidden'}>
          <HeroKpis
            t={t}
            hasData={Boolean(data)}
            joinedAt={data?.meta.joinedAt}
            projectsCount={projectsCount}
            commitsCount={commitsCount}
            joinedDays={joinedDays}
          />
          <ProjectsSection
            t={t}
            lang={lang}
            pick={pick}
            hasData={Boolean(data)}
            projects={data?.projects ?? []}
            searchQuery={searchQuery}
            summaryFilter={summaryFilter}
            likedIds={likedPrjSet}
            onToggleLikedFilter={toggleLikedFilter}
            onOpenProject={openProject}
            onCopyKey={(type, id, title) => void handleCopyKey(type, id, title)}
          />
          <CalendarChart
            t={t}
            lang={lang}
            pick={pick}
            hasData={Boolean(data)}
            open={insightsOpen}
            onToggle={() => setInsightsOpen((v) => !v)}
            events={data?.calendarEvents ?? []}
            calendarSyncedAt={data?.meta.calendarSyncedAt}
            weeklyLearning={data?.weeklyLearning ?? []}
          />
          <ExtraLists
            t={t}
            lang={lang}
            pick={pick}
            hasData={Boolean(data)}
            learning={data?.learning ?? []}
            tasks={data?.tasks ?? []}
            open={extraOpen}
            onToggle={() => setExtraOpen((v) => !v)}
            searchQuery={searchQuery}
            onCopyKey={(type, id, title) => void handleCopyKey(type, id, title)}
          />
        </main>

        {/* Timeline View */}
        <main id="viewTimeline" className={activeTab === 'timeline' ? undefined : 'hidden'}>
          <TimelineSection
            t={t}
            lang={lang}
            pick={pick}
            data={data}
            liveCommits={liveCommits}
            searchQuery={searchQuery}
            likedIds={likedTlSet}
            onToggleLike={toggleTlLike}
            onCopyKey={(type, id, title) => void handleCopyKey(type, id, title)}
          />
        </main>
      </div>

      <DetailSheet
        t={t}
        lang={lang}
        pick={pick}
        project={detailProject}
        githubUser={data?.meta.githubUser || 'GithubJoshuaPark'}
        liked={detailLiked}
        onClose={closeDetail}
        onToggleLike={handleDetailLike}
        onCopyKey={(type, id, title) => void handleCopyKey(type, id, title)}
      />

      <MoreSheet
        t={t}
        lang={lang}
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        isDark={theme.isDark}
        onToggleTheme={handleMenuTheme}
        onSetLang={setLang}
        onShare={() => void handleMenuShare()}
        onRefresh={handleMenuRefresh}
        onExport={handleMenuExport}
        onClearCache={handleMenuClearCache}
        onFontSelect={handleFontSelect}
        onPwaInstall={handlePwaInstall}
        onOpenAuth={handleOpenAuth}
        onLogout={() => void handleLogout()}
        isSignedIn={auth.isSignedIn}
        email={acctEmail}
        showAdminBadge={showAdminBadge}
        showAdminUsers={showAdminUsers}
        onAdminUsers={handleOpenAdminUsers}
        fontName={fontSelect.currentFont.name}
        fontSizeStep={fontSize.step}
        fontSizeLabel={fontSize.label}
        onFontSizeCycle={fontSize.cycle}
      />

      <AuthModal
        t={t}
        lang={lang}
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        signInWithGoogle={auth.signInWithGoogle}
        signInWithEmail={auth.signInWithEmail}
        signUpWithEmail={auth.signUpWithEmail}
        resendVerification={auth.resendVerification}
        sendPasswordReset={auth.sendPasswordReset}
        onToast={showToast}
      />

      <FontSelectModal
        open={fontSelect.open}
        fonts={fontSelect.fonts}
        currentId={fontSelect.fontId}
        onSelect={fontSelect.applyFont}
        onClose={fontSelect.closePicker}
      />

      {/* PR #25 — 📲 앱 설치 안내(홈 화면에 추가): 공용 PwaInstallSheet (iOS·Android · beforeinstallprompt 원클릭 설치) */}
      <PwaInstallSheet
        open={pwaInstall.isPwaInstallOpen}
        onClose={pwaInstall.closePwaInstall}
        t={(key) => t(key)}
        lang={lang}
        canNativeInstall={pwaInstall.canNativeInstall}
        onNativeInstall={async () => {
          const outcome = await pwaInstall.promptNativeInstall();
          if (outcome === 'accepted') {
            showToast(t('pwaNativeInstallAccepted'), { type: 'success' });
          }
          return outcome;
        }}
        onToast={(text, type) => showToast(text, { type })}
      />

      {/* 2026-12-29 HQ PR — 관리자 전용 사용자 관리(완전 삭제 · admin/본인 보호 · 2단계 이메일 확인) */}
      <AdminUsersView
        t={t}
        lang={lang}
        open={adminUsersOpen && showAdminUsers}
        onClose={() => setAdminUsersOpen(false)}
        onToast={showToast}
      />

      <KeyCopyToast toast={activeToast} />
      <FontSizeBadge badge={fontSize.badge} />
    </>
  );
}
