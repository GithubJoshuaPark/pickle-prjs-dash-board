/* Pickle Projects Dashboard — dashboard-app.js
 * index.html의 메인 인라인 스크립트에서 분리한 대시보드 앱 스크립트
 * (전역 상태 · I18N_BUILTIN · 렌더 · 상세/더보기/로그인 시트 · GitHub 라이브 동기화 · init()).
 * 로드 순서: assets/*.js 공통 모듈 → js/dashboard-app.js → js/dashboard-ui-init.js
 */

    const SNAPSHOT_KEY = 'pickle-dash:snapshot-v1';
    const DATA_CACHE_KEY = 'pickle-dash:data-cache-v1';
    const GH_CACHE_KEY = 'pickle-dash:gh-live-v1';
    const LANG_KEY = 'pickle-dash:lang-v1';
    const LIKES_PRJ_KEY = 'pickle-dash:likes:projects';
    const LIKES_TL_KEY = 'pickle-dash:likes:timeline';
    const GH_TTL_MS = 10 * 60 * 1000;

    let lang = 'ko';
    let activeTab = 'summary';
    let summaryFilter = 'all';
    let tlFilter = 'all';
    let likedPrjSet = new Set();
    let likedTlSet = new Set();
    let searchQuery = '';
    let dashData = null;
    let liveCommits = [];
    let audioCtx = null;
    let syncMode = null;

    // UI i18n 사전 — 정본은 data/pickle-prjs-dash-board_i18n.json (아래는 그 내장 기본 사전 사본).
    // 런타임 우선순위(assets/rtdb-i18n.js):
    //   ① localStorage `pickle-prjs-dash-board_i18n_v1` 동기 로드(0ms)
    //   ② Firebase RTDB `/i18n/pickle-prjs-dash-board` version 비교 → 다르면 전체 strings 받아 캐시 갱신 + UI 재렌더
    //   ③ RTDB 오프라인/오류 시 정적 `./data/pickle-prjs-dash-board_i18n.json` fetch
    //   ④ 이 내장 기본 사전(I18N_BUILTIN) 폴백
    const I18N_BUILTIN = {"projectId":"pickle-prjs-dash-board","version":1,"updatedAt":"2026-12-19T18:54:28+09:00","defaultLang":"ko","langs":["ko","en"],"strings":{"ko":{"tabSummary":"요약","tabTimeline":"시계열","eyebrow":"지식 증강 · 프로젝트 · 도파민","daysLabel":"여정 일수","projectsLabel":"프로젝트","privateRepoLabel":"비공개 저장소","commitsLabel":"누적 커밋","syncBtn":"지금 동기화","syncReady":"실시간 동기화 준비됨","syncLive":"GitHub 최신 커밋 반영됨","syncCached":"캐시 데이터 표시 중","secProjects":"프로젝트","secProjectsSub":"눌러서 상세·고도화 보기","secLearning":"지식 · 학습 내역","secTasks":"진행 Task","openHint":"상세 보기 →","commitsUnit":"커밋","fltAll":"전체","fltProject":"프로젝트","fltLearning":"학습·묵상","fltCommit":"실시간 커밋","detailHigh":"핵심 구현","detailNext":"다음 고도화 포인트","detailViz":"커밋 추이 · 목표 진척","calTitle":"📅 Apple 캘린더 일정","weeklyTitle":"📊 주간 학습 통계","detailOpen":"공개 페이지 열기 →","detailCopyKey":"📋 키 복사","keyCopiedToast":"키를 복사했어요! 채팅창에 붙여넣어 이어가세요 💚","moreTitle":"더보기","menuShare":"🔗 대시보드 공유하기 (링크 복사)","menuRefresh":"🔄 GitHub 실시간 커밋 다시 불러오기","menuExport":"📥 대시보드 JSON 내려받기","menuClear":"🧹 로컬 캐시 초기화","statusActive":"고도화 중","statusStable":"안정 운영","taskIconDone":"✅","taskIconInProgress":"🚀","taskIconPending":"⏳","liveCommitBadge":"실시간 커밋","acctLogin":"🔐 로그인 / 회원가입","acctLogout":"로그아웃","authTitleLogin":"로그인","authTitleSignup":"회원가입","authTitleReset":"비밀번호 찾기","authTabLogin":"로그인","authTabSignup":"회원가입","authGoogleLogin":"Google로 계속하기","authGoogleSignup":"Google로 가입하기","authOr":"또는","authEmailLabel":"이메일","authPwLabel":"비밀번호","authPwHintSignup":"6자 이상","authSubmitLogin":"로그인","authSubmitSignup":"가입하기","authForgot":"비밀번호를 잊으셨나요?","authResend":"인증 메일 다시 보내기","authResetDesc":"가입한 이메일로 비밀번호 재설정 메일을 보내 드려요.","authResetSubmit":"재설정 메일 보내기","authBackLogin":"← 로그인으로 돌아가기","toastSignupEmailSent":"인증 메일을 보냈어요. 메일 확인 후 로그인해 주세요","toastEmailVerifyNeeded":"이메일 인증 필요","toastWelcome":"로그인했어요","toastLoggedOut":"로그아웃했어요","toastResendSent":"인증 메일을 다시 보냈어요. 메일함을 확인해 주세요","toastResetSent":"비밀번호 재설정 메일을 보냈어요","toastRedirecting":"팝업이 차단되어 Google 로그인 화면으로 이동합니다","toastAuthCancelled":"로그인이 취소되었어요","authErrInvalidEmail":"이메일 형식을 확인해 주세요","authErrAlreadyInUse":"이미 가입된 이메일이에요. 로그인해 주세요","authErrWeakPw":"비밀번호는 6자 이상이어야 해요","authErrCredential":"이메일 또는 비밀번호가 올바르지 않아요","authErrTooMany":"시도가 너무 많아요. 잠시 후 다시 시도해 주세요","authErrNetwork":"네트워크 연결을 확인해 주세요","authErrNotAllowed":"이 로그인 방법이 아직 사용 설정되지 않았어요","authErrDisabled":"사용이 중지된 계정이에요","authErrPwRequired":"비밀번호를 입력해 주세요","authErrNotReady":"로그인 서비스를 불러오지 못했어요. 연결을 확인해 주세요","authErrMailFailed":"가입은 되었지만 인증 메일 발송에 실패했어요. 잠시 후 다시 보내 주세요","authErrGeneric":"잠시 후 다시 시도해 주세요"},"en":{"tabSummary":"Summary","tabTimeline":"Timeline","eyebrow":"Knowledge · Projects · Momentum","daysLabel":"Days Together","projectsLabel":"Projects","privateRepoLabel":"Private repository","commitsLabel":"Total Commits","syncBtn":"Sync Now","syncReady":"Live sync ready","syncLive":"Synced with GitHub commits","syncCached":"Showing cached snapshot","secProjects":"Projects","secProjectsSub":"Tap for details & upgrades","secLearning":"Knowledge & Learning","secTasks":"Active Tasks","openHint":"Details →","commitsUnit":"commits","fltAll":"All","fltProject":"Projects","fltLearning":"Learning","fltCommit":"Live Commits","detailHigh":"Key Highlights","detailNext":"Next Upgrades","detailViz":"Commit Trend & Goal Progress","calTitle":"📅 Apple Calendar","weeklyTitle":"📊 Weekly Learning","detailOpen":"Open Live Page →","detailCopyKey":"📋 Copy Key","keyCopiedToast":"Copied key! Paste in chat to continue 💚","moreTitle":"More","menuShare":"🔗 Share Dashboard (Copy Link)","menuRefresh":"🔄 Refresh GitHub Live Commits","menuExport":"📥 Export Dashboard JSON","menuClear":"🧹 Reset Local Cache","statusActive":"Active","statusStable":"Stable","taskIconDone":"✅","taskIconInProgress":"🚀","taskIconPending":"⏳","liveCommitBadge":"Live Commit","acctLogin":"🔐 Sign in / Sign up","acctLogout":"Sign out","authTitleLogin":"Sign in","authTitleSignup":"Sign up","authTitleReset":"Reset password","authTabLogin":"Sign in","authTabSignup":"Sign up","authGoogleLogin":"Continue with Google","authGoogleSignup":"Sign up with Google","authOr":"or","authEmailLabel":"Email","authPwLabel":"Password","authPwHintSignup":"At least 6 characters","authSubmitLogin":"Sign in","authSubmitSignup":"Sign up","authForgot":"Forgot password?","authResend":"Resend verification email","authResetDesc":"We'll email you a link to reset your password.","authResetSubmit":"Send reset email","authBackLogin":"← Back to sign in","toastSignupEmailSent":"Verification email sent. Check your inbox, then sign in","toastEmailVerifyNeeded":"Email verification required","toastWelcome":"You're signed in","toastLoggedOut":"Signed out","toastResendSent":"Verification email sent again. Please check your inbox","toastResetSent":"Password reset email sent","toastRedirecting":"Popup blocked — redirecting to Google sign-in","toastAuthCancelled":"Sign-in cancelled","authErrInvalidEmail":"Check your email format","authErrAlreadyInUse":"This email is already registered. Please sign in","authErrWeakPw":"Password must be at least 6 characters","authErrCredential":"Incorrect email or password","authErrTooMany":"Too many attempts. Please try again later","authErrNetwork":"Check your network connection","authErrNotAllowed":"This sign-in method is not enabled yet","authErrDisabled":"This account has been disabled","authErrPwRequired":"Enter your password","authErrNotReady":"Could not load sign-in. Check your connection","authErrMailFailed":"Account created, but the verification email failed. Please resend it shortly","authErrGeneric":"Something went wrong. Please try again"}}};
    let I18N = (I18N_BUILTIN && I18N_BUILTIN.strings) ? I18N_BUILTIN.strings : { ko: {}, en: {} };
    let __dashI18n = null;
    const DASH_I18N_LANGS = ['ko', 'en'];

    function __dashApplyI18nPayload(payload) {
      if (!payload || !payload.strings) return;
      if (!I18N) I18N = { ko: {}, en: {} };
      DASH_I18N_LANGS.forEach((l) => {
        if (payload.strings[l] && typeof payload.strings[l] === 'object') I18N[l] = payload.strings[l];
      });
    }

    (function initRtdbI18n() {
      if (!window.RtdbI18n) return;
      try {
        __dashI18n = window.RtdbI18n.init({
          projectId: 'pickle-prjs-dash-board',
          builtin: I18N_BUILTIN,
          onUpdate: function (payload, meta) {
            __dashApplyI18nPayload(payload);
            if (window.__dashBooted) {
              try { if (dashData) renderAll(); else applyStaticLabels(); } catch (_) {}
            }
          }
        });
        // 1순위: localStorage 캐시(또는 내장 기본 사전)를 첫 렌더 전에 동기 적용 — 0ms 깜빡임 없음
        __dashApplyI18nPayload(__dashI18n && __dashI18n.getData ? __dashI18n.getData() : null);
      } catch (_) {}
    })();

    function t(k) {
      return (I18N[lang] && I18N[lang][k]) || k;
    }

    function pick(obj) {
      if (!obj) return '';
      if (typeof obj === 'string') return obj;
      return obj[lang] || obj.ko || obj.en || '';
    }

    // iOS Safari AudioContext unlock & subtle chime
    function playChime() {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        if (!audioCtx) audioCtx = new AC();
        const tryPlay = () => {
          if (audioCtx.state !== 'running') return;
          const now = audioCtx.currentTime;
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(587.33, now);
          osc.frequency.exponentialRampToValueAtTime(880, now + 0.12);
          gain.gain.setValueAtTime(0.05, now);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start(now);
          osc.stop(now + 0.24);
        };
        if (audioCtx.state === 'suspended' || audioCtx.state === 'interrupted') {
          audioCtx.resume().then(tryPlay).catch(() => {});
        } else {
          tryPlay();
        }
      } catch (_) {}
    }

    function animatePop(el) {
      if (!el || typeof el.animate !== 'function') return;
      el.animate(
        [
          { transform: 'translate3d(0, 6px, 0)', opacity: 0.7 },
          { transform: 'translate3d(0, 0, 0)', opacity: 1 }
        ],
        { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
      );
    }

    function calcDaysTogether(joinedStr) {
      try {
        const start = new Date(joinedStr + 'T00:00:00+09:00').getTime();
        const now = Date.now();
        return Math.max(1, Math.floor((now - start) / 86400000) + 1);
      } catch (_) {
        return 1;
      }
    }

    let insightsOpen = false;
    function updateInsightsToggleLabel() {
      const btn = document.getElementById('btnToggleInsights');
      const lbl = document.getElementById('toggleInsightsLabel');
      const meta = document.getElementById('toggleInsightsMeta');
      const wrap = document.getElementById('insightsWrap');
      if (!btn || !lbl || !wrap) return;
      btn.setAttribute('aria-expanded', String(insightsOpen));
      wrap.classList.toggle('hidden', !insightsOpen);
      const isKo = lang !== 'en';
      lbl.textContent = insightsOpen
        ? (isKo ? '▼ 일정 · 주간 통계 접기' : '▼ Hide Calendar & Stats')
        : (isKo ? '▶ 일정 · 주간 통계 보기' : '▶ Calendar & Weekly Stats');
      if (meta && dashData) {
        const evCount = (dashData.calendarEvents || []).length;
        const days = (dashData.weeklyLearning || []).length;
        meta.textContent = isKo ? `${evCount}건 · ${days}일` : `${evCount} · ${days}d`;
      }
    }

    let extraOpen = false;
    function updateExtraToggleLabel() {
      const btn = document.getElementById('btnToggleExtra');
      const lbl = document.getElementById('toggleExtraLabel');
      const cnt = document.getElementById('toggleExtraCount');
      const wrap = document.getElementById('extraSummaryWrap');
      if (!btn || !lbl || !wrap) return;
      btn.setAttribute('aria-expanded', String(extraOpen));
      wrap.classList.toggle('hidden', !extraOpen);
      const isKo = lang !== 'en';
      lbl.textContent = extraOpen
        ? (isKo ? '▼ 학습 · Task 접기' : '▼ Hide Learning & Tasks')
        : (isKo ? '▶ 학습 · Task 보기' : '▶ Learning & Tasks');
      if (cnt && dashData) {
        const lc = (dashData.learning || []).length;
        const tc = (dashData.tasks || []).length;
        cnt.textContent = `${lc} · ${tc}`;
      }
    }

    function matchesQuery(parts) {
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      const hay = parts.filter(Boolean).join(' ').toLowerCase();
      return q.split(/\s+/).every((tok) => hay.includes(tok));
    }

    function applyStaticLabels() {
      document.documentElement.lang = lang;
      document.getElementById('btnKo').classList.toggle('active', lang === 'ko');
      document.getElementById('btnEn').classList.toggle('active', lang === 'en');
      const sInput = document.getElementById('searchInput');
      if (sInput) sInput.placeholder = lang === 'en' ? 'Search (title, keyword, date)' : '검색 (제목 · 키워드 · 날짜)';
      document.getElementById('tabSummary').textContent = t('tabSummary');
      document.getElementById('tabTimeline').textContent = t('tabTimeline');
      document.getElementById('kpiDaysLabel').textContent = t('daysLabel');
      document.getElementById('kpiProjectsLabel').textContent = t('projectsLabel');
      document.getElementById('kpiCommitsLabel').textContent = t('commitsLabel');
      document.getElementById('secProjectsTitle').textContent = t('secProjects');
      const moreCtrl = document.getElementById('moreCtrlLabel');
      if (moreCtrl) moreCtrl.textContent = lang === 'en' ? 'Language · Font Size' : '언어 · 글자 크기';
      updateInsightsToggleLabel();
      document.getElementById('secLearningTitle').textContent = t('secLearning');
      document.getElementById('secTaskTitle').textContent = t('secTasks');
      const lAll = document.getElementById('lFltAll');
      const lBible = document.getElementById('lFltBible');
      const lLang = document.getElementById('lFltLang');
      if (lAll) lAll.textContent = lang === 'en' ? 'All' : '전체';
      if (lBible) lBible.textContent = lang === 'en' ? '📖 Bible' : '📖 말씀·묵상';
      if (lLang) lLang.textContent = lang === 'en' ? '🗣️ Language' : '🗣️ 언어·표현';
      const tAll = document.getElementById('tFltAll');
      const tProg = document.getElementById('tFltProg');
      const tDone = document.getElementById('tFltDone');
      if (tAll) tAll.textContent = lang === 'en' ? 'All' : '전체';
      if (tProg) tProg.textContent = lang === 'en' ? '🚀 Active' : '🚀 진행';
      if (tDone) tDone.textContent = lang === 'en' ? '✅ Done' : '✅ 완료';
      document.getElementById('fltAll').textContent = t('fltAll');
      document.getElementById('fltProject').textContent = t('fltProject');
      document.getElementById('fltLearning').textContent = t('fltLearning');
      document.getElementById('fltCommit').textContent = t('fltCommit');
      updateLikeChips();
      document.getElementById('detailHighLabel').textContent = t('detailHigh');
      document.getElementById('detailNextLabel').textContent = t('detailNext');
      const dv = document.getElementById('detailVizLabel');
      if (dv) dv.textContent = t('detailViz');
      const ct = document.getElementById('calCardTitle');
      if (ct) ct.textContent = t('calTitle');
      const wt = document.getElementById('weeklyChartTitle');
      if (wt) wt.textContent = t('weeklyTitle');
      document.getElementById('detailOpenBtn').textContent = t('detailOpen');
      document.getElementById('detailCopyKeyBtn').textContent = t('detailCopyKey');
      document.getElementById('detailCopyKeyBtn').setAttribute('aria-label', t('detailCopyKey'));
      document.getElementById('detailCopyKeyBtn').setAttribute('title', t('detailCopyKey'));
      const gitLinkEl = document.getElementById('detailGitLink');
      if (gitLinkEl) gitLinkEl.setAttribute('aria-label', lang === 'en' ? 'Open GitHub repository' : 'GitHub 저장소 열기');
      document.getElementById('moreTitle').textContent = t('moreTitle');
      document.getElementById('menuShare').textContent = t('menuShare');
      const shareBtnEl = document.getElementById('shareBtn');
      if (shareBtnEl) {
        const shareLabel = lang === 'en' ? 'Share dashboard' : '대시보드 공유하기';
        shareBtnEl.setAttribute('aria-label', shareLabel);
        shareBtnEl.setAttribute('title', shareLabel);
      }
      document.getElementById('menuRefresh').textContent = t('menuRefresh');
      document.getElementById('menuExport').textContent = t('menuExport');
      document.getElementById('menuClearCache').textContent = t('menuClear');
      updateThemeMenuLabel();
      updateExtraToggleLabel();
      renderAuthStatic();
    }

    function renderAll() {
      applyStaticLabels();
      if (!dashData) return;

      document.getElementById('kpiDays').textContent = `D+${calcDaysTogether(dashData.meta.joinedAt)}`;
      document.getElementById('kpiProjects').textContent = String((dashData.projects || []).length);

      const baseCommits = (dashData.projects || []).reduce((acc, p) => acc + (p.commitsCount || 0), 0);
      document.getElementById('kpiCommits').textContent = String(baseCommits);

      // Projects (compact 1-line summary + search filter)
      const projList = document.getElementById('projectList');
      projList.innerHTML = '';
      const matchedProjects = (dashData.projects || []).filter((p) => {
        if (summaryFilter === 'liked' && !likedPrjSet.has(p.id)) return false;
        return matchesQuery([
          pick(p.title),
          pick(p.summary),
          p.updatedAt,
          (p.tags || []).join(' '),
          (pick(p.highlights) || []).join(' ')
        ]);
      });
      if (!matchedProjects.length) {
        const msg = (summaryFilter === 'liked' && !searchQuery.trim())
          ? (lang === 'en' ? 'No favorite projects yet. Tap 🤍 on a card!' : '아직 좋아요한 프로젝트가 없어요. 카드의 🤍 버튼을 눌러 보세요!')
          : (lang === 'en' ? 'No matching projects' : '일치하는 프로젝트가 없어요');
        projList.innerHTML = `<div class="empty-msg">${msg}</div>`;
      }
      matchedProjects.forEach((p) => {
        const card = document.createElement('div');
        const isPrivate = p.visibility === 'private';
        card.className = isPrivate ? 'proj-card is-private' : 'proj-card';
        const dotCls = p.status === 'active' ? 'status-dot' : 'status-dot stable';
        const isLiked = likedPrjSet.has(p.id);
        const lockLabel = escapeHtml(t('privateRepoLabel'));
        const lockBadge = isPrivate ? `<span class="proj-lock" title="${lockLabel}" aria-label="${lockLabel}" role="img">🔒</span>` : '';
        card.innerHTML = `
          <div class="proj-top">
            <div class="proj-name"><span class="${dotCls}"></span><span>${escapeHtml(pick(p.title))}</span>${lockBadge}</div>
            <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
              <button type="button" class="btn-key-mini btn-proj-copy" aria-label="인식표 키 복사" title="인식표 키 복사">📋</button>
              <span class="proj-link-hint">›</span>
            </div>
          </div>
          <div class="proj-summary">${escapeHtml(pick(p.summary))}</div>
        `;
        const copyBtn = card.querySelector('.btn-proj-copy');
        if (copyBtn) {
          copyBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            copyPickleKey('PRJ', p.id, pick(p.title));
          });
        }
        card.addEventListener('click', () => openProjectDetail(p));
        projList.appendChild(card);
      });

      // Lazy render Calendar & Weekly Learning Charts when expanded
      if (insightsOpen) {
        renderCalendarCard();
        renderWeeklyChart();
      }

      // Lazy render Learning & Tasks (only when expanded or searching)
      renderExtraLists(true);

      renderTimeline();
    }

    const EXTRA_PAGE_SIZE = 5;
    let learnPage = 1;
    let taskPage = 1;
    let learnCatFilter = 'all';
    let taskStatusFilter = 'all';

    function renderExtraLists(resetPages = false) {
      if (!dashData) return;
      if (resetPages) {
        learnPage = 1;
        taskPage = 1;
      }
      const isSearching = Boolean(searchQuery.trim());
      const toggleBtn = document.getElementById('btnToggleExtra');
      const learnHead = document.getElementById('secLearningHead');
      const learnFilterRow = document.getElementById('learningFilterRow');
      const taskHead = document.getElementById('secTaskHead');
      const taskFilterRow = document.getElementById('taskFilterRow');
      const extraWrap = document.getElementById('extraSummaryWrap');
      const learnList = document.getElementById('learningList');
      const taskList = document.getElementById('taskList');
      const learnPager = document.getElementById('learnPager');
      const taskPager = document.getElementById('taskPager');

      if (!extraOpen && !isSearching) {
        if (toggleBtn) toggleBtn.classList.remove('hidden');
        if (extraWrap) extraWrap.classList.add('hidden');
        if (learnList) learnList.innerHTML = '';
        if (taskList) taskList.innerHTML = '';
        if (learnPager) learnPager.classList.add('hidden');
        if (taskPager) taskPager.classList.add('hidden');
        return;
      }

      const matchedLearning = (dashData.learning || []).filter((item) => {
        const catKey = item.categoryKey || 'bible';
        if (learnCatFilter !== 'all' && catKey !== learnCatFilter) return false;
        return matchesQuery([pick(item.title), pick(item.detail), pick(item.category), (item.tags || []).join(' '), item.date]);
      });
      const matchedTasks = (dashData.tasks || []).filter((tk) => {
        if (taskStatusFilter !== 'all' && tk.status !== taskStatusFilter) return false;
        return matchesQuery([pick(tk.title), tk.status]);
      });

      const lcEl = document.getElementById('secLearningCount');
      const tcEl = document.getElementById('secTaskCount');
      if (lcEl) lcEl.textContent = `${matchedLearning.length}`;
      if (tcEl) tcEl.textContent = `${matchedTasks.length}`;

      if (learnHead) learnHead.classList.toggle('hidden', isSearching && matchedLearning.length === 0);
      if (learnFilterRow) learnFilterRow.classList.toggle('hidden', isSearching && matchedLearning.length === 0 && learnCatFilter === 'all');
      if (taskHead) taskHead.classList.toggle('hidden', isSearching && matchedTasks.length === 0);
      if (taskFilterRow) taskFilterRow.classList.toggle('hidden', isSearching && matchedTasks.length === 0 && taskStatusFilter === 'all');

      if (isSearching) {
        const hasAnyExtra = matchedLearning.length > 0 || matchedTasks.length > 0;
        if (toggleBtn) toggleBtn.classList.add('hidden');
        if (extraWrap) extraWrap.classList.toggle('hidden', !hasAnyExtra);
      } else {
        if (toggleBtn) toggleBtn.classList.remove('hidden');
        if (extraWrap) extraWrap.classList.remove('hidden');
      }

      const lTotalPages = Math.max(1, Math.ceil(matchedLearning.length / EXTRA_PAGE_SIZE));
      if (learnPage > lTotalPages) learnPage = lTotalPages;
      const lStart = (learnPage - 1) * EXTRA_PAGE_SIZE;
      const lSlice = matchedLearning.slice(lStart, lStart + EXTRA_PAGE_SIZE);

      learnList.innerHTML = '';
      if (!matchedLearning.length && !(isSearching && matchedLearning.length === 0)) {
        learnList.innerHTML = `<div class="empty-msg">${lang === 'en' ? 'No matching learning items' : '해당 분류의 학습 내역이 없어요'}</div>`;
      } else {
        lSlice.forEach((item) => {
          const el = document.createElement('div');
          el.className = 'simple-item';
          const titleTxt = pick(item.title);
          el.innerHTML = `
            <div class="row-head">
              <div class="simple-title">📘 ${escapeHtml(titleTxt)}</div>
              <button type="button" class="btn-key-mini" aria-label="Copy Key" title="Copy Key">📋</button>
            </div>
            <div class="simple-desc">${escapeHtml(pick(item.detail))}</div>
          `;
          el.querySelector('.btn-key-mini').addEventListener('click', () => copyPickleKey('LRN', item.id, titleTxt));
          learnList.appendChild(el);
        });
      }
      if (learnPager) {
        learnPager.classList.toggle('hidden', matchedLearning.length === 0);
        document.getElementById('btnLearnPrev').textContent = lang === 'en' ? '‹ Prev' : '‹ 이전';
        document.getElementById('btnLearnNext').textContent = lang === 'en' ? 'Next ›' : '다음 ›';
        document.getElementById('btnLearnPrev').disabled = learnPage <= 1;
        document.getElementById('btnLearnNext').disabled = learnPage >= lTotalPages;
        document.getElementById('learnPageInfo').textContent = `${learnPage} / ${lTotalPages}`;
      }

      const tTotalPages = Math.max(1, Math.ceil(matchedTasks.length / EXTRA_PAGE_SIZE));
      if (taskPage > tTotalPages) taskPage = tTotalPages;
      const tStart = (taskPage - 1) * EXTRA_PAGE_SIZE;
      const tSlice = matchedTasks.slice(tStart, tStart + EXTRA_PAGE_SIZE);

      taskList.innerHTML = '';
      if (!matchedTasks.length && !(isSearching && matchedTasks.length === 0)) {
        taskList.innerHTML = `<div class="empty-msg">${lang === 'en' ? 'No matching tasks' : '해당 상태의 Task가 없어요'}</div>`;
      } else {
        tSlice.forEach((tk) => {
          const el = document.createElement('div');
          el.className = 'simple-item';
          const tIconKey = tk.status === 'done' ? 'taskIconDone' : (tk.status === 'in_progress' ? 'taskIconInProgress' : (tk.status === 'pending' ? 'taskIconPending' : ''));
          const icon = (tIconKey && I18N[lang] && I18N[lang][tIconKey]) || '•';
          const titleTxt = pick(tk.title);
          el.innerHTML = `
            <div class="row-head">
              <div class="simple-title">${icon} ${escapeHtml(titleTxt)}</div>
              <button type="button" class="btn-key-mini" aria-label="Copy Key" title="Copy Key">📋</button>
            </div>
          `;
          el.querySelector('.btn-key-mini').addEventListener('click', () => copyPickleKey('TSK', tk.id, titleTxt));
          taskList.appendChild(el);
        });
      }
      if (taskPager) {
        taskPager.classList.toggle('hidden', matchedTasks.length === 0);
        document.getElementById('btnTaskPrev').textContent = lang === 'en' ? '‹ Prev' : '‹ 이전';
        document.getElementById('btnTaskNext').textContent = lang === 'en' ? 'Next ›' : '다음 ›';
        document.getElementById('btnTaskPrev').disabled = taskPage <= 1;
        document.getElementById('btnTaskNext').disabled = taskPage >= tTotalPages;
        document.getElementById('taskPageInfo').textContent = `${taskPage} / ${tTotalPages}`;
      }
    }

    const TL_PAGE_SIZE = 10;
    let tlPage = 1;

    function renderTimeline(resetPage = false) {
      if (resetPage) tlPage = 1;
      const wrap = document.getElementById('timelineWrap');
      const pager = document.getElementById('tlPager');
      const prevBtn = document.getElementById('btnTlPrev');
      const nextBtn = document.getElementById('btnTlNext');
      const infoEl = document.getElementById('tlPageInfo');
      wrap.innerHTML = '';
      if (!dashData) {
        if (pager) pager.classList.add('hidden');
        return;
      }

      const merged = [];
      (dashData.timeline || []).forEach((it) => {
        merged.push({
          id: it.id,
          keyType: 'TL',
          date: it.date,
          category: it.category,
          title: pick(it.title),
          detail: pick(it.detail),
          url: it.url || ''
        });
      });

      liveCommits.forEach((c) => {
        merged.push({
          id: `${c.repo}@${(c.sha || '').slice(0, 7)}`,
          keyType: 'CMT',
          date: c.date,
          category: 'commit',
          title: `[${c.repo}] ${c.message}`,
          detail: `${t('liveCommitBadge')} · ${c.sha.slice(0, 7)}`,
          url: c.url
        });
      });

      merged.sort((a, b) => (b.date > a.date ? 1 : b.date < a.date ? -1 : 0));

      const filtered = merged.filter((m) => {
        if (tlFilter === 'liked') {
          if (!likedTlSet.has(m.id)) return false;
        } else if (tlFilter !== 'all' && m.category !== tlFilter) {
          return false;
        }
        return matchesQuery([m.title, m.detail, m.date, m.id]);
      });

      if (!filtered.length) {
        const msg = (tlFilter === 'liked' && !searchQuery.trim())
          ? (lang === 'en' ? 'No favorite timeline items yet. Tap 🤍 on any row!' : '아직 좋아요한 시계열 항목이 없어요. 항목의 🤍 버튼을 눌러 보세요!')
          : (lang === 'en' ? 'No matching timeline items' : '일치하는 기록이 없어요');
        wrap.innerHTML = `<div class="empty-msg">${msg}</div>`;
        if (pager) pager.classList.add('hidden');
        return;
      }

      const totalPages = Math.max(1, Math.ceil(filtered.length / TL_PAGE_SIZE));
      if (tlPage > totalPages) tlPage = totalPages;
      if (tlPage < 1) tlPage = 1;

      const startIdx = (tlPage - 1) * TL_PAGE_SIZE;
      const toShow = filtered.slice(startIdx, startIdx + TL_PAGE_SIZE);

      toShow.forEach((item) => {
        const el = document.createElement('div');
        el.className = 'tl-item';
        el.setAttribute('tabindex', '0');
        el.setAttribute('role', 'button');
        el.setAttribute('aria-expanded', 'false');

        const shortDate = item.date && item.date.length >= 10 ? item.date.slice(5) : item.date;
        const isTlLiked = likedTlSet.has(item.id);

        el.innerHTML = `
          <div class="tl-head">
            <div class="tl-head-left">
              <span class="tl-date">${escapeHtml(shortDate)}</span>
              <span class="tl-title">${escapeHtml(item.title)}</span>
            </div>
            <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
              <button type="button" class="btn-like-mini${isTlLiked ? ' liked' : ''}" aria-label="좋아요" aria-pressed="${isTlLiked}">${isTlLiked ? '❤️' : '🤍'}</button>
              <span class="tl-chevron" aria-hidden="true">›</span>
            </div>
          </div>
          <div class="tl-body">
            <div class="tl-detail">${escapeHtml(item.detail)}</div>
            <div class="tl-actions">
              ${item.url ? `<a class="tl-link" href="${item.url}" target="_blank" rel="noopener noreferrer">${t('detailOpen')}</a>` : '<span></span>'}
              <button type="button" class="btn-key-mini" aria-label="Copy Key" title="Copy Key">📋</button>
            </div>
          </div>
        `;

        el.addEventListener('click', (e) => {
          if (e.target.closest('a') || e.target.closest('.btn-key-mini') || e.target.closest('.btn-like-mini')) return;
          el.classList.toggle('open');
          el.setAttribute('aria-expanded', String(el.classList.contains('open')));
        });

        el.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            if (e.target.closest('a') || e.target.closest('.btn-key-mini') || e.target.closest('.btn-like-mini')) return;
            e.preventDefault();
            el.classList.toggle('open');
            el.setAttribute('aria-expanded', String(el.classList.contains('open')));
          }
        });

        const tlLikeBtn = el.querySelector('.btn-like-mini');
        if (tlLikeBtn) {
          tlLikeBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleTlLike(item.id);
          });
        }

        const copyBtn = el.querySelector('.btn-key-mini');
        if (copyBtn) {
          copyBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            copyPickleKey(item.keyType, item.id, item.title);
          });
        }

        wrap.appendChild(el);
      });

      if (pager) {
        if (totalPages > 1) {
          pager.classList.remove('hidden');
          const isKo = lang !== 'en';
          if (prevBtn) {
            prevBtn.textContent = isKo ? '‹ 이전' : '‹ Prev';
            prevBtn.disabled = tlPage <= 1;
          }
          if (nextBtn) {
            nextBtn.textContent = isKo ? '다음 ›' : 'Next ›';
            nextBtn.disabled = tlPage >= totalPages;
          }
          if (infoEl) {
            infoEl.textContent = isKo
              ? `${tlPage} / ${totalPages} · ${filtered.length}건`
              : `${tlPage} / ${totalPages} · ${filtered.length}`;
          }
        } else {
          pager.classList.add('hidden');
        }
      }
    }

    function escapeHtml(s) {
      return String(s || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    async function copyPickleKey(type, id, title) {
      const payload = `[PKL:${type}:${id}] ${title}`;
      const ok = await copyTextSafe(payload);
      if (ok) {
        playChime();
        showToast(t('keyCopiedToast'));
      }
    }

    let currentDetailProject = null;
    let detailHighExpanded = false;

    function renderDetailHighlights(highlights) {
      const highList = document.getElementById('detailHighList');
      const moreBtn = document.getElementById('btnMoreHighlights');
      if (!highList) return;
      const list = highlights || [];
      const showCount = detailHighExpanded ? list.length : Math.min(3, list.length);
      highList.innerHTML = list.slice(0, showCount).map((x) => `<li>${escapeHtml(x)}</li>`).join('');

      if (moreBtn) {
        if (!detailHighExpanded && list.length > 3) {
          const rem = list.length - 3;
          const isKo = lang !== 'en';
          moreBtn.textContent = isKo ? `+ ${rem}개 더 보기` : `+ Show ${rem} more`;
          moreBtn.classList.remove('hidden');
        } else {
          moreBtn.classList.add('hidden');
        }
      }
    }

    function renderCalendarCard() {
      const listEl = document.getElementById('calEventList');
      const metaEl = document.getElementById('calSyncMeta');
      if (!listEl || !dashData) return;
      const synced = dashData.meta && dashData.meta.calendarSyncedAt ? dashData.meta.calendarSyncedAt.slice(5, 16).replace('T', ' ') : '';
      if (metaEl) metaEl.textContent = synced ? (lang === 'en' ? `Synced ${synced}` : `동기화 ${synced}`) : '';
      const events = (dashData.calendarEvents || []);
      if (!events.length) {
        listEl.innerHTML = `<div class="cal-empty">${lang === 'en' ? 'No upcoming Apple Calendar events.' : '다가오는 Apple 캘린더 일정이 없어요.'}</div>`;
        return;
      }
      listEl.innerHTML = events.map((ev) => {
        const md = (ev.date || '').slice(5).replace('-', '/');
        const tm = ev.time ? pick(ev.time) : (ev.allDay ? (lang === 'en' ? 'All Day' : '종일') : '');
        return `
          <div class="cal-row">
            <div class="cal-left">
              <span class="cal-date-pill">${escapeHtml(md)}</span>
              <span class="cal-title">${escapeHtml(pick(ev.title))}</span>
            </div>
            <span class="cal-time">${escapeHtml(tm)}</span>
          </div>
        `;
      }).join('');
    }

    function renderWeeklyChart() {
      const wrap = document.getElementById('weeklyChartWrap');
      const metaEl = document.getElementById('weeklyChartMeta');
      if (!wrap || !dashData) return;
      const rows = dashData.weeklyLearning || [];
      if (!rows.length) { wrap.innerHTML = ''; return; }
      const totalExpr = rows.reduce((s, r) => s + (r.expr || 0), 0);
      const totalBible = rows.reduce((s, r) => s + (r.bible || 0), 0);
      if (metaEl) {
        metaEl.textContent = lang === 'en'
          ? `${totalExpr} expr · ${totalBible} days`
          : `표현 ${totalExpr}개 · 묵상 ${totalBible}일`;
      }
      const maxVal = Math.max(10, ...rows.map((r) => r.expr || 0));
      const W = 330, H = 104, padX = 16, padTop = 20, padBot = 22;
      const plotH = H - padTop - padBot;
      const step = (W - padX * 2) / rows.length;
      const barW = Math.min(24, step * 0.54);
      const bars = rows.map((r, i) => {
        const val = r.expr || 0;
        const bh = val > 0 ? Math.max(6, Math.round((val / maxVal) * plotH)) : 3;
        const cx = padX + step * i + step / 2;
        const bx = cx - barW / 2;
        const by = padTop + plotH - bh;
        const fill = val > 0 ? 'url(#wkBarGrad)' : 'rgba(148,163,184,0.28)';
        const valText = val > 0 ? `<text x="${cx}" y="${by - 5}" text-anchor="middle" font-size="9.5" font-weight="700" fill="var(--accent)">${val}</text>` : '';
        const bibleDot = r.bible ? `<circle cx="${cx}" cy="${H - 4}" r="2.2" fill="#f59e0b" />` : '';
        return `
          ${valText}
          <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh}" rx="5" fill="${fill}" />
          <text x="${cx}" y="${H - 10}" text-anchor="middle" font-size="10" font-weight="600" fill="var(--muted)">${escapeHtml(pick(r.day))}</text>
          ${bibleDot}
        `;
      }).join('');
      wrap.innerHTML = `
        <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeHtml(t('weeklyTitle'))}">
          <defs>
            <linearGradient id="wkBarGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#2cb096" />
              <stop offset="100%" stop-color="#0b8f7a" />
            </linearGradient>
          </defs>
          ${bars}
        </svg>
      `;
    }

    function renderProjectViz(p) {
      const sec = document.getElementById('detailVizSec');
      if (!sec) return;
      const gp = p.goalProgress;
      const series = p.commitSeries || [];
      if (!gp && !series.length) {
        sec.classList.add('hidden');
        return;
      }
      sec.classList.remove('hidden');
      const goalBox = document.getElementById('detailGoalBox');
      if (gp && goalBox) {
        goalBox.classList.remove('hidden');
        const pct = gp.target ? Math.min(100, Math.round((gp.current / gp.target) * 100)) : 0;
        document.getElementById('detailGoalName').textContent = pick(gp.label);
        document.getElementById('detailGoalStat').textContent = `${gp.current}/${gp.target}${lang === 'en' ? ' ' : ''}${pick(gp.unit)} (${pct}%)`;
        const fillEl = document.getElementById('detailGoalFill');
        fillEl.style.width = '0%';
        requestAnimationFrame(() => { fillEl.style.width = `${pct}%`; });
      } else if (goalBox) {
        goalBox.classList.add('hidden');
      }
      const chartEl = document.getElementById('detailCommitChart');
      if (chartEl && series.length) {
        const maxC = Math.max(4, ...series.map((s) => s.count || 0));
        const W = 320, H = 86, padX = 14, padTop = 16, padBot = 18;
        const plotH = H - padTop - padBot;
        const step = (W - padX * 2) / series.length;
        const barW = Math.min(22, step * 0.52);
        const bars = series.map((s, i) => {
          const c = s.count || 0;
          const bh = c > 0 ? Math.max(5, Math.round((c / maxC) * plotH)) : 3;
          const cx = padX + step * i + step / 2;
          const bx = cx - barW / 2;
          const by = padTop + plotH - bh;
          const fill = c > 0 ? '#0b8f7a' : 'rgba(148,163,184,0.28)';
          const lbl = c > 0 ? `<text x="${cx}" y="${by - 4}" text-anchor="middle" font-size="9" font-weight="700" fill="var(--accent)">${c}</text>` : '';
          return `
            ${lbl}
            <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh}" rx="4" fill="${fill}" />
            <text x="${cx}" y="${H - 4}" text-anchor="middle" font-size="9" font-weight="600" fill="var(--muted)">${escapeHtml(s.date.slice(3))}</text>
          `;
        }).join('');
        chartEl.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Commit trend">${bars}</svg>`;
      } else if (chartEl) {
        chartEl.innerHTML = '';
      }
    }

    function openProjectDetail(p) {
      currentDetailProject = p;
      detailHighExpanded = false;
      document.getElementById('detailTitle').textContent = pick(p.title);
      document.getElementById('detailSummary').textContent = pick(p.summary);

      const rawHigh = pick(p.highlights) || [];
      renderDetailHighlights(rawHigh);
      renderProjectViz(p);

      const nextList = document.getElementById('detailNextList');
      nextList.innerHTML = (pick(p.nextUpgrades) || []).map((x) => `<li>${escapeHtml(x)}</li>`).join('');
      document.getElementById('detailOpenBtn').href = p.liveUrl;
      const gitLink = document.getElementById('detailGitLink');
      if (gitLink) {
        const isPrivateRepo = p.visibility === 'private';
        const ghUser = (dashData && dashData.meta && dashData.meta.githubUser) || 'GithubJoshuaPark';
        if (!isPrivateRepo && p.repo) {
          gitLink.href = 'https://github.com/' + ghUser + '/' + p.repo;
          gitLink.classList.remove('hidden');
        } else {
          gitLink.classList.add('hidden');
          gitLink.removeAttribute('href');
        }
      }
      syncDetailLikeBtn();
      document.getElementById('detailOverlay').classList.add('open');
      animatePop(document.querySelector('#detailOverlay .sheet'));
    }

    function loadDashLikes() {
      try {
        const rp = localStorage.getItem(LIKES_PRJ_KEY);
        if (rp) likedPrjSet = new Set(JSON.parse(rp));
      } catch (_) { likedPrjSet = new Set(); }
      try {
        const rt = localStorage.getItem(LIKES_TL_KEY);
        if (rt) likedTlSet = new Set(JSON.parse(rt));
      } catch (_) { likedTlSet = new Set(); }
      updateLikeChips();
    }

    function saveDashLikes() {
      try {
        localStorage.setItem(LIKES_PRJ_KEY, JSON.stringify(Array.from(likedPrjSet)));
        localStorage.setItem(LIKES_TL_KEY, JSON.stringify(Array.from(likedTlSet)));
      } catch (_) {}
    }

    function updateLikeChips() {
      const isKo = lang !== 'en';
      const sumLiked = document.getElementById('sumFltLiked');
      const tlLiked = document.getElementById('fltLiked');
      if (sumLiked) {
        sumLiked.textContent = `❤️ ${likedPrjSet.size}`;
        sumLiked.classList.toggle('active', summaryFilter === 'liked');
      }
      if (tlLiked) {
        tlLiked.textContent = isKo ? `❤️ 좋아요 (${likedTlSet.size})` : `❤️ Favorites (${likedTlSet.size})`;
      }
    }

    function syncDetailLikeBtn() {
      const btn = document.getElementById('detailLikeBtn');
      if (!btn || !currentDetailProject) return;
      const isLiked = likedPrjSet.has(currentDetailProject.id);
      btn.textContent = isLiked ? '❤️' : '🤍';
      btn.style.borderColor = isLiked ? 'rgba(239, 68, 68, 0.4)' : '';
      btn.style.background = isLiked ? 'rgba(239, 68, 68, 0.12)' : '';
    }

    function togglePrjLike(id) {
      const willLike = !likedPrjSet.has(id);
      if (willLike) likedPrjSet.add(id);
      else likedPrjSet.delete(id);
      saveDashLikes();
      updateLikeChips();
      renderAll();
      syncDetailLikeBtn();
      playChime();
      showToast(lang === 'en' ? (willLike ? 'Added to Favorites ❤️' : 'Removed from Favorites') : (willLike ? '좋아요에 추가했어요 ❤️' : '좋아요를 해제했어요'));
    }

    function toggleTlLike(id) {
      const willLike = !likedTlSet.has(id);
      if (willLike) likedTlSet.add(id);
      else likedTlSet.delete(id);
      saveDashLikes();
      updateLikeChips();
      renderTimeline();
      playChime();
      showToast(lang === 'en' ? (willLike ? 'Added to Favorites ❤️' : 'Removed from Favorites') : (willLike ? '좋아요에 추가했어요 ❤️' : '좋아요를 해제했어요'));
    }

    document.getElementById('detailLikeBtn').addEventListener('click', () => {
      if (!currentDetailProject) return;
      togglePrjLike(currentDetailProject.id);
    });

    const sumFltLikedBtn = document.getElementById('sumFltLiked');
    if (sumFltLikedBtn) {
      sumFltLikedBtn.addEventListener('click', () => {
        summaryFilter = summaryFilter === 'liked' ? 'all' : 'liked';
        updateLikeChips();
        renderAll();
        playChime();
      });
    }

    loadDashLikes();

    document.getElementById('btnMoreHighlights').addEventListener('click', () => {
      detailHighExpanded = true;
      if (currentDetailProject) {
        renderDetailHighlights(pick(currentDetailProject.highlights) || []);
      }
    });

    document.getElementById('detailCopyKeyBtn').addEventListener('click', () => {
      if (!currentDetailProject) return;
      copyPickleKey('PRJ', currentDetailProject.id, pick(currentDetailProject.title));
    });

    async function syncGitHubLive(force = false) {
      const statusEl = document.getElementById('syncStatusText');
      try {
        if (!force) {
          const raw = localStorage.getItem(GH_CACHE_KEY);
          if (raw) {
            const cached = JSON.parse(raw);
            if (cached && (Date.now() - cached.ts) < GH_TTL_MS && Array.isArray(cached.commits)) {
              liveCommits = cached.commits;
              syncMode = 'syncLive';
              if (statusEl) statusEl.textContent = t(syncMode);
              renderTimeline();
              return;
            }
          }
        }
        const user = (dashData && dashData.meta && dashData.meta.githubUser) || 'GithubJoshuaPark';
        const reposResp = await fetch(`https://api.github.com/users/${user}/repos?sort=pushed&per_page=6`);
        if (!reposResp.ok) throw new Error('rate');
        const repos = await reposResp.json();
        const collected = [];
        for (const r of repos.slice(0, 5)) {
          if (!r.size) continue;
          const cResp = await fetch(`https://api.github.com/repos/${user}/${r.name}/commits?per_page=2`);
          if (!cResp.ok) continue;
          const commits = await cResp.json();
          commits.forEach((c) => {
            const iso = (c.commit && c.commit.author && c.commit.author.date) || '';
            const dateStr = iso ? iso.slice(0, 10) : '';
            collected.push({
              repo: r.name,
              sha: c.sha || '',
              date: dateStr,
              message: (c.commit && c.commit.message ? c.commit.message.split('\n')[0] : ''),
              url: c.html_url || r.html_url
            });
          });
        }
        if (collected.length) {
          liveCommits = collected;
          localStorage.setItem(GH_CACHE_KEY, JSON.stringify({ ts: Date.now(), commits: collected }));
          syncMode = 'syncLive';
          if (statusEl) statusEl.textContent = t(syncMode);
          renderTimeline();
          if (force) {
            playChime();
            showToast(t('syncLive'));
          }
        }
      } catch (_) {
        syncMode = 'syncCached';
        if (statusEl) statusEl.textContent = t(syncMode);
      }
    }

    function setLanguage(nextLang) {
      lang = nextLang === 'en' ? 'en' : 'ko';
      try { localStorage.setItem(LANG_KEY, lang); } catch (_) {}
      renderAll();
    }

    function switchTab(tab) {
      activeTab = tab;
      document.getElementById('tabSummary').classList.toggle('active', tab === 'summary');
      document.getElementById('tabTimeline').classList.toggle('active', tab === 'timeline');
      document.getElementById('viewSummary').classList.toggle('hidden', tab !== 'summary');
      document.getElementById('viewTimeline').classList.toggle('hidden', tab !== 'timeline');
      animatePop(document.getElementById(tab === 'summary' ? 'viewSummary' : 'viewTimeline'));
    }

    // Event Bindings
    document.getElementById('btnKo').addEventListener('click', () => setLanguage('ko'));
    document.getElementById('btnEn').addEventListener('click', () => setLanguage('en'));
    document.getElementById('tabSummary').addEventListener('click', () => switchTab('summary'));
    document.getElementById('tabTimeline').addEventListener('click', () => switchTab('timeline'));
    document.getElementById('btnToggleSearch').addEventListener('click', () => {
      const sw = document.getElementById('searchWrap');
      if (!sw) return;
      const willOpen = sw.classList.contains('hidden');
      sw.classList.toggle('hidden', !willOpen);
      if (willOpen) {
        document.getElementById('searchInput').focus();
      } else if (searchQuery) {
        searchQuery = '';
        document.getElementById('searchInput').value = '';
        document.getElementById('btnClearSearch').classList.add('hidden');
        renderProjects();
        renderExtraLists(true);
        renderTimeline(true);
      }
    });
    document.getElementById('btnToggleInsights').addEventListener('click', () => {
      insightsOpen = !insightsOpen;
      updateInsightsToggleLabel();
      if (insightsOpen) {
        renderCalendarCard();
        renderWeeklyChart();
      }
    });
    document.getElementById('btnToggleExtra').addEventListener('click', () => {
      extraOpen = !extraOpen;
      updateExtraToggleLabel();
      renderExtraLists(true);
    });

    document.getElementById('btnLearnPrev').addEventListener('click', () => {
      if (learnPage > 1) {
        learnPage -= 1;
        renderExtraLists(false);
      }
    });
    document.getElementById('btnLearnNext').addEventListener('click', () => {
      learnPage += 1;
      renderExtraLists(false);
    });
    document.getElementById('btnTaskPrev').addEventListener('click', () => {
      if (taskPage > 1) {
        taskPage -= 1;
        renderExtraLists(false);
      }
    });
    document.getElementById('btnTaskNext').addEventListener('click', () => {
      taskPage += 1;
      renderExtraLists(false);
    });

    document.querySelectorAll('#learningFilterRow .chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        learnCatFilter = btn.dataset.lcat || 'all';
        document.querySelectorAll('#learningFilterRow .chip').forEach((b) => b.classList.toggle('active', b === btn));
        learnPage = 1;
        renderExtraLists(false);
      });
    });

    document.querySelectorAll('#taskFilterRow .chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        taskStatusFilter = btn.dataset.tstat || 'all';
        document.querySelectorAll('#taskFilterRow .chip').forEach((b) => b.classList.toggle('active', b === btn));
        taskPage = 1;
        renderExtraLists(false);
      });
    });

    document.querySelectorAll('#filterRow .chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        tlFilter = btn.dataset.cat;
        document.querySelectorAll('#filterRow .chip').forEach((b) => b.classList.toggle('active', b === btn));
        renderTimeline(true);
      });
    });

    document.getElementById('btnTlPrev').addEventListener('click', () => {
      if (tlPage > 1) {
        tlPage -= 1;
        renderTimeline(false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });

    document.getElementById('btnTlNext').addEventListener('click', () => {
      tlPage += 1;
      renderTimeline(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    const searchInputEl = document.getElementById('searchInput');
    const clearSearchEl = document.getElementById('btnClearSearch');
    if (searchInputEl) {
      searchInputEl.addEventListener('input', (e) => {
        searchQuery = e.target.value || '';
        if (clearSearchEl) clearSearchEl.classList.toggle('hidden', !searchQuery.length);
        tlPage = 1;
        renderAll();
      });
    }
    if (clearSearchEl) {
      clearSearchEl.addEventListener('click', () => {
        searchQuery = '';
        if (searchInputEl) {
          searchInputEl.value = '';
          searchInputEl.focus();
        }
        clearSearchEl.classList.add('hidden');
        tlPage = 1;
        renderAll();
      });
    }

    document.getElementById('btnDetailClose').addEventListener('click', () => {
      document.getElementById('detailOverlay').classList.remove('open');
    });
    document.getElementById('detailOverlay').addEventListener('click', (e) => {
      if (e.target.id === 'detailOverlay') e.target.classList.remove('open');
    });

    document.getElementById('btnMore').addEventListener('click', () => {
      document.getElementById('moreOverlay').classList.add('open');
    });
    document.getElementById('btnMoreClose').addEventListener('click', () => {
      document.getElementById('moreOverlay').classList.remove('open');
    });
    document.getElementById('moreOverlay').addEventListener('click', (e) => {
      if (e.target.id === 'moreOverlay') e.target.classList.remove('open');
    });

    function showToast(msg, opts) {
      if (window.PickleToast && typeof window.PickleToast.show === 'function') {
        window.PickleToast.show(msg, opts || {});
      }
    }

    // ── Auth UI · user_profile (2026-12-19) ──────────────────────────────
    let authUser = null;
    let authSdkReady = false;
    let authMode = 'login';           // 'login' | 'signup' | 'reset'
    let authBusy = false;
    let authNeedsResend = false;

    function authT(key) {
      const table = I18N[lang] || I18N.ko;
      return table[key] || I18N.ko[key] || key;
    }

    function authErrorText(code) {
      const c = String(code || '');
      if (c === 'auth/invalid-email' || c === 'auth/missing-email') return authT('authErrInvalidEmail');
      if (c === 'auth/email-already-in-use') return authT('authErrAlreadyInUse');
      if (c === 'auth/weak-password') return authT('authErrWeakPw');
      if (c === 'auth/wrong-password' || c === 'auth/user-not-found' || c === 'auth/invalid-credential' || c === 'auth/invalid-login-credentials') return authT('authErrCredential');
      if (c === 'auth/too-many-requests') return authT('authErrTooMany');
      if (c === 'auth/network-request-failed' || c === 'offline' || c === 'unavailable') return authT('authErrNetwork');
      if (c === 'auth/operation-not-allowed' || c === 'auth/admin-restricted-operation' || c === 'auth/operation-not-supported-in-this-environment' || c.indexOf('permission-denied-on-the-service') >= 0) return authT('authErrNotAllowed');
      if (c === 'auth/user-disabled') return authT('authErrDisabled');
      if (c === 'auth/missing-password') return authT('authErrPwRequired');
      if (c === 'auth/sdk-unavailable') return authT('authErrNotReady');
      if (c === 'auth/email-not-verified') return authT('toastEmailVerifyNeeded');
      return authT('authErrGeneric');
    }

    function elAuth(id) { return document.getElementById(id); }

    function showAuthMsg(text, targetId) {
      const box = elAuth(targetId || 'authMsg');
      if (!box) return;
      box.textContent = text || '';
      box.classList.toggle('hidden', !text);
    }

    function clearAuthMsg() {
      showAuthMsg('', 'authMsg');
      showAuthMsg('', 'authResetMsg');
    }

    function setAuthBusy(busy) {
      authBusy = !!busy;
      const sheet = document.querySelector('#authOverlay .auth-sheet');
      if (sheet) sheet.classList.toggle('is-busy', authBusy);
      ['authSubmitBtn', 'authResendBtn', 'authGoogleBtn', 'authResetSubmitBtn', 'authTabLogin', 'authTabSignup', 'authForgotBtn', 'authBackLoginBtn'].forEach((id) => {
        const b = elAuth(id);
        if (b) b.disabled = authBusy;
      });
    }

    function updateAuthUi() {
      const loggedIn = !!authUser;
      const loginBtn = elAuth('acctLoginBtn');
      const userRow = elAuth('acctUserRow');
      if (loginBtn) {
        loginBtn.classList.toggle('hidden', loggedIn);
        loginBtn.textContent = authT('acctLogin');
      }
      if (userRow) {
        userRow.classList.toggle('hidden', !loggedIn);
        if (loggedIn) {
          const email = authUser.email || authUser.displayName || '';
          const em = elAuth('acctEmail');
          if (em) { em.textContent = email; em.title = email; }
          const badge = elAuth('acctAdminBadge');
          if (badge) badge.classList.toggle('hidden', !(Array.isArray(authUser.roles) && authUser.roles.indexOf('admin') >= 0));
          const out = elAuth('acctLogoutBtn');
          if (out) out.textContent = authT('acctLogout');
        }
      }
    }

    function renderAuthStatic() {
      const isReset = authMode === 'reset';
      const isSignup = authMode === 'signup';
      const titleEl = elAuth('authTitle');
      if (titleEl) titleEl.textContent = isReset ? authT('authTitleReset') : (isSignup ? authT('authTitleSignup') : authT('authTitleLogin'));
      const seg = elAuth('authSeg');
      if (seg) seg.classList.toggle('hidden', isReset);
      const tabL = elAuth('authTabLogin');
      const tabS = elAuth('authTabSignup');
      if (tabL) { tabL.textContent = authT('authTabLogin'); tabL.classList.toggle('active', !isSignup); tabL.setAttribute('aria-selected', String(!isSignup)); }
      if (tabS) { tabS.textContent = authT('authTabSignup'); tabS.classList.toggle('active', isSignup); tabS.setAttribute('aria-selected', String(isSignup)); }
      const main = elAuth('authMainView');
      const reset = elAuth('authResetView');
      if (main) main.classList.toggle('hidden', isReset);
      if (reset) reset.classList.toggle('hidden', !isReset);
      const gl = elAuth('authGoogleLabel');
      if (gl) gl.textContent = isSignup ? authT('authGoogleSignup') : authT('authGoogleLogin');
      const orL = elAuth('authOrLabel'); if (orL) orL.textContent = authT('authOr');
      const emL = elAuth('authEmailLabel'); if (emL) emL.textContent = authT('authEmailLabel');
      const pwL = elAuth('authPwLabel'); if (pwL) pwL.textContent = authT('authPwLabel');
      const pw = elAuth('authPw');
      if (pw) {
        pw.placeholder = isSignup ? authT('authPwHintSignup') : '••••••••';
        pw.setAttribute('autocomplete', isSignup ? 'new-password' : 'current-password');
      }
      const sub = elAuth('authSubmitBtn'); if (sub) sub.textContent = isSignup ? authT('authSubmitSignup') : authT('authSubmitLogin');
      const fg = elAuth('authForgotBtn');
      if (fg) { fg.textContent = authT('authForgot'); fg.classList.toggle('hidden', isSignup || isReset); }
      const rs = elAuth('authResendBtn');
      if (rs) { rs.textContent = authT('authResend'); rs.classList.toggle('hidden', !(authNeedsResend && !isSignup && !isReset)); }
      const rd = elAuth('authResetDesc'); if (rd) rd.textContent = authT('authResetDesc');
      const reL = elAuth('authResetEmailLabel'); if (reL) reL.textContent = authT('authEmailLabel');
      const rsub = elAuth('authResetSubmitBtn'); if (rsub) rsub.textContent = authT('authResetSubmit');
      const back = elAuth('authBackLoginBtn'); if (back) back.textContent = authT('authBackLogin');
      updateAuthUi();
    }

    function setAuthMode(mode) {
      authMode = (mode === 'signup' || mode === 'reset') ? mode : 'login';
      if (authMode !== 'login') authNeedsResend = false;
      clearAuthMsg();
      renderAuthStatic();
      if (authMode === 'reset') {
        const re = elAuth('authResetEmail');
        const em = elAuth('authEmail');
        if (re && !re.value && em && em.value) re.value = em.value;
      }
    }

    function openAuthSheet(mode) {
      elAuth('moreOverlay').classList.remove('open');
      elAuth('authEmail').value = '';
      elAuth('authPw').value = '';
      elAuth('authResetEmail').value = '';
      authNeedsResend = false;
      setAuthBusy(false);
      setAuthMode(mode || 'login');
      const ov = elAuth('authOverlay');
      /* 인앱 브라우저(카카오톡 등)면 모달 상단에 외부 브라우저 열기 · 링크 복사 안내 배너를 부착한다 (공통 모듈) */
      if (window.InAppBrowserGuard && window.InAppBrowserGuard.isInApp()) {
        const authSheetEl = ov.querySelector('.auth-sheet');
        if (authSheetEl) {
          const guardOpts = { url: location.href };
          if (lang === 'en') {
            guardOpts.title = '📱 Opened in an in-app browser';
            guardOpts.desc = 'Google sign-in only works in an external browser. Email/password sign-in works right here.';
            guardOpts.hint = 'Tap ··· at the bottom right → Open in browser';
          }
          try { window.InAppBrowserGuard.renderBanner(authSheetEl, guardOpts); } catch (_e) {}
        }
      }
      ov.classList.add('open');
      animatePop(ov.querySelector('.sheet'));
    }

    function closeAuthSheet() {
      const ov = elAuth('authOverlay');
      if (ov) ov.classList.remove('open');
      const pw = elAuth('authPw'); if (pw) pw.value = '';
      authNeedsResend = false;
      clearAuthMsg();
      setAuthBusy(false);
      renderAuthStatic();
    }

    function isValidEmail(v) {
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || '').trim());
    }

    function authApi() {
      return window.DashFirebaseAuth || null;
    }

    async function handleAuthFormSubmit(e) {
      if (e) e.preventDefault();
      if (authBusy) return;
      const api = authApi();
      const email = (elAuth('authEmail').value || '').trim();
      const pw = elAuth('authPw').value || '';
      clearAuthMsg();
      if (!isValidEmail(email)) { showAuthMsg(authT('authErrInvalidEmail')); return; }
      if (authMode === 'signup') {
        if (pw.length < 6) { showAuthMsg(authT('authErrWeakPw')); return; }
      } else if (!pw) {
        showAuthMsg(authT('authErrPwRequired')); return;
      }
      if (!api) { showAuthMsg(authT('authErrNotReady')); return; }
      setAuthBusy(true);
      try {
        if (authMode === 'signup') {
          const r = await api.signUpWithEmail(email, pw);
          if (r && r.ok && r.status === 'signed_up') {
            authNeedsResend = false;
            setAuthMode('login');
            elAuth('authEmail').value = email;
            elAuth('authPw').value = '';
            showToast(authT('toastSignupEmailSent'), { type: 'success', duration: 3200 });
          } else if (r && r.status === 'mail_failed') {
            authNeedsResend = true;
            setAuthMode('login');
            authNeedsResend = true;
            elAuth('authEmail').value = email;
            elAuth('authPw').value = pw;
            renderAuthStatic();
            showAuthMsg(authT('authErrMailFailed'));
          } else {
            showAuthMsg(authErrorText(r && r.code));
          }
        } else {
          const r = await api.signInWithEmail(email, pw);
          if (r && r.ok && r.status === 'signed_in') {
            closeAuthSheet();
          } else if (r && r.status === 'unverified') {
            authNeedsResend = true;
            renderAuthStatic();
            showToast(authT('toastEmailVerifyNeeded'), { type: 'warning', duration: 3200 });
          } else {
            showAuthMsg(authErrorText(r && r.code));
          }
        }
      } finally {
        setAuthBusy(false);
      }
    }

    async function handleGoogleAuth() {
      if (authBusy) return;
      const api = authApi();
      clearAuthMsg();
      /* 인앱 브라우저에서는 Google OAuth 가 403 disallowed_useragent 로 막힌다 — 403 대신 가드 안내 */
      if (window.InAppBrowserGuard && window.InAppBrowserGuard.isInApp()) {
        const gSheet = document.querySelector('#authOverlay .auth-sheet');
        const gBanner = gSheet && window.InAppBrowserGuard.getBanner ? window.InAppBrowserGuard.getBanner(gSheet) : null;
        if (gBanner && gBanner.scrollIntoView) { try { gBanner.scrollIntoView({ block: 'nearest' }); } catch (_e) {} }
        showToast(lang === 'en'
          ? 'Google sign-in is blocked in in-app browsers — open in an external browser or use email/password'
          : '인앱 브라우저에서는 Google 로그인이 막혀요 — 외부 브라우저로 열거나 이메일·비밀번호로 로그인해 주세요',
          { type: 'warning', duration: 3600 });
        return;
      }
      if (!api) { showAuthMsg(authT('authErrNotReady')); return; }
      setAuthBusy(true);
      try {
        const r = await api.signInWithGoogle();
        if (r && r.ok && r.status === 'signed_in') {
          // Google 로그인은 성공 즉시 로그인 완료(로그인·회원가입 탭 모두) — 시트가 이미 닫혔으면 그대로 둔다
          closeAuthSheet();
        } else if (r && r.ok && r.status === 'redirecting') {
          showToast(authT('toastRedirecting'), { type: 'info', duration: 3200 });
        } else if (r && r.status === 'cancelled') {
          showToast(authT('toastAuthCancelled'), { type: 'info' });
        } else {
          showAuthMsg(authErrorText(r && r.code));
        }
      } finally {
        setAuthBusy(false);
      }
    }

    async function handleResendVerification() {
      if (authBusy) return;
      const api = authApi();
      const email = (elAuth('authEmail').value || '').trim();
      const pw = elAuth('authPw').value || '';
      clearAuthMsg();
      if (!isValidEmail(email)) { showAuthMsg(authT('authErrInvalidEmail')); return; }
      if (!pw) { showAuthMsg(authT('authErrPwRequired')); return; }
      if (!api) { showAuthMsg(authT('authErrNotReady')); return; }
      setAuthBusy(true);
      try {
        const r = await api.resendVerification(email, pw);
        if (r && r.ok && r.status === 'resent') {
          showToast(authT('toastResendSent'), { type: 'success', duration: 3200 });
        } else if (r && r.ok && r.status === 'signed_in') {
          closeAuthSheet();
        } else {
          showAuthMsg(authErrorText(r && r.code));
        }
      } finally {
        setAuthBusy(false);
      }
    }

    async function handleResetSubmit(e) {
      if (e) e.preventDefault();
      if (authBusy) return;
      const api = authApi();
      const email = (elAuth('authResetEmail').value || '').trim();
      clearAuthMsg();
      if (!isValidEmail(email)) { showAuthMsg(authT('authErrInvalidEmail'), 'authResetMsg'); return; }
      if (!api) { showAuthMsg(authT('authErrNotReady'), 'authResetMsg'); return; }
      setAuthBusy(true);
      try {
        const r = await api.sendPasswordReset(email);
        if (r && r.ok) {
          elAuth('authEmail').value = email;
          setAuthMode('login');
          elAuth('authEmail').value = email;
          showToast(authT('toastResetSent'), { type: 'success', duration: 3200 });
        } else {
          showAuthMsg(authErrorText(r && r.code), 'authResetMsg');
        }
      } finally {
        setAuthBusy(false);
      }
    }

    async function handleLogout() {
      const api = authApi();
      if (!api || authBusy) return;
      setAuthBusy(true);
      try {
        const r = await api.signOut();
        if (r && r.ok) {
          playChime();
          showToast(authT('toastLoggedOut'), { type: 'info' });
        } else {
          showToast(authErrorText(r && r.code), { type: 'error' });
        }
      } finally {
        setAuthBusy(false);
        updateAuthUi();
      }
    }

    function initAuthUI() {
      const api = authApi();
      elAuth('acctLoginBtn').addEventListener('click', () => openAuthSheet('login'));
      elAuth('acctLogoutBtn').addEventListener('click', handleLogout);
      elAuth('authTabLogin').addEventListener('click', () => { if (!authBusy) setAuthMode('login'); });
      elAuth('authTabSignup').addEventListener('click', () => { if (!authBusy) setAuthMode('signup'); });
      elAuth('authForgotBtn').addEventListener('click', () => { if (!authBusy) setAuthMode('reset'); });
      elAuth('authBackLoginBtn').addEventListener('click', () => { if (!authBusy) setAuthMode('login'); });
      elAuth('authForm').addEventListener('submit', handleAuthFormSubmit);
      elAuth('authResetForm').addEventListener('submit', handleResetSubmit);
      elAuth('authGoogleBtn').addEventListener('click', handleGoogleAuth);
      elAuth('authResendBtn').addEventListener('click', handleResendVerification);
      elAuth('btnAuthClose').addEventListener('click', closeAuthSheet);
      elAuth('authOverlay').addEventListener('click', (e) => { if (e.target.id === 'authOverlay') closeAuthSheet(); });
      renderAuthStatic();
      if (!api || typeof api.init !== 'function') return;
      try {
        api.init({
          onAuthChange: (state) => {
            const prevUser = authUser;
            authSdkReady = !!(state && state.ready);
            authUser = (state && state.user) || null;
            updateAuthUi();
            if (!prevUser && authUser) {
              // 로그인 완료(이메일·Google·리디렉트·늦게 끝난 팝업 포함) — 시트를 닫고 한 번만 환영 토스트
              const ov = elAuth('authOverlay');
              if (ov && ov.classList.contains('open')) closeAuthSheet();
              playChime();
              showToast(authT('toastWelcome'), { type: 'success' });
            }
          }
        }).catch(() => {});
      } catch (_) {}
    }

    async function copyTextSafe(text) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
          await navigator.clipboard.writeText(text);
          return true;
        } catch (_) {}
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
      } catch (_) {
        return false;
      }
    }

    document.getElementById('menuShare').addEventListener('click', async () => {
      document.getElementById('moreOverlay').classList.remove('open');
      const isKo = lang !== 'en';
      const inviteText = isKo
        ? "나의 지식 증강과 프로젝트 여정을 한눈에 모아 둔 개인 대시보드예요 ✨\n매일의 학습과 프로젝트 고도화 기록이 차곡차곡 쌓이는 흐름을 같이 구경해 보세요!\n\nhttps://githubjoshuapark.github.io/pickle-prjs-dash-board/"
        : "Here's my personal Pickle Dashboard tracking knowledge growth, projects, and daily momentum ✨\n\nhttps://githubjoshuapark.github.io/pickle-prjs-dash-board/";
      const ok = await copyTextSafe(inviteText);
      if (ok) {
        playChime();
        showToast(isKo ? '대시보드 초대 문구와 링크를 복사했어요! 💚' : 'Copied dashboard invite & link! 💚');
      } else {
        showToast(isKo ? '복사에 실패했어요. 주소를 직접 복사해 주세요.' : 'Copy failed. Please copy the URL.');
      }
    });

    document.getElementById('shareBtn').addEventListener('click', async () => {
      const isKo = lang !== 'en';
      const shareUrl = 'https://githubjoshuapark.github.io/pickle-prjs-dash-board/';
      const ok = await copyTextSafe(shareUrl);
      if (ok) {
        playChime();
        showToast(isKo ? '대시보드 링크를 복사했어요! 🔗' : 'Dashboard link copied! 🔗');
      } else {
        showToast(isKo ? '복사에 실패했어요. 주소를 직접 복사해 주세요.' : 'Copy failed. Please copy the URL.');
      }
    });

    document.getElementById('menuRefresh').addEventListener('click', () => {
      document.getElementById('moreOverlay').classList.remove('open');
      syncGitHubLive(true);
    });
    document.getElementById('menuExport').addEventListener('click', () => {
      document.getElementById('moreOverlay').classList.remove('open');
      if (!dashData) return;
      const blob = new Blob([JSON.stringify(dashData, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'pickle-dashboard-snapshot.json';
      a.click();
    });
    document.getElementById('menuClearCache').addEventListener('click', () => {
      try {
        localStorage.removeItem(SNAPSHOT_KEY);
        localStorage.removeItem(DATA_CACHE_KEY);
        localStorage.removeItem(GH_CACHE_KEY);
      } catch (_) {}
      document.getElementById('moreOverlay').classList.remove('open');
      location.reload();
    });

    const THEME_KEY = 'pickle-dash:theme-v1';

    function updateThemeMenuLabel() {
      const btn = document.getElementById('menuTheme');
      if (!btn) return;
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      const isKo = lang !== 'en';
      btn.textContent = isDark
        ? (isKo ? '☀️ 라이트 모드로 전환' : '☀️ Switch to Light Mode')
        : (isKo ? '🌙 다크 모드로 전환' : '🌙 Switch to Dark Mode');
    }

    function applyTheme(nextTheme) {
      const theme = nextTheme === 'dark' ? 'dark' : 'light';
      document.documentElement.setAttribute('data-theme', theme);
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) metaTheme.setAttribute('content', theme === 'dark' ? '#0e1513' : '#0b8f7a');
      try { localStorage.setItem(THEME_KEY, theme); } catch (_) {}
      updateThemeMenuLabel();
    }

    document.getElementById('menuTheme').addEventListener('click', () => {
      const curr = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
      applyTheme(curr === 'dark' ? 'light' : 'dark');
      document.getElementById('moreOverlay').classList.remove('open');
    });

    // Init
    function readDataCache() {
      try {
        const raw = localStorage.getItem(DATA_CACHE_KEY);
        if (raw) {
          const env = JSON.parse(raw);
          if (env && env.data && Array.isArray(env.data.projects)) return env;
        }
      } catch (_) {}
      return null;
    }

    function cachedDashMetaKey() {
      const env = readDataCache();
      return env && env.metaKey ? String(env.metaKey) : '';
    }

    function saveDataCache(data, meta, source) {
      try {
        const env = {
          version: (data && data.version) || 1,
          updatedAt: (data && data.meta && data.meta.updatedAt) || (meta && meta.updatedAt) || null,
          contentHash: (meta && meta.contentHash) || null,
          metaKey: (meta && meta.metaKey) || null,
          source: source || 'static',
          syncedAt: Date.now(),
          data: data
        };
        localStorage.setItem(DATA_CACHE_KEY, JSON.stringify(env));
        // 레거시 스냅샷 키도 최신 내용으로 유지(이전 버전·롤백 호환)
        localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(data));
      } catch (_) {}
    }

    async function init() {
      const savedTheme = (() => { try { return localStorage.getItem(THEME_KEY); } catch (_) { return null; } })();
      if (savedTheme === 'dark' || savedTheme === 'light') {
        applyTheme(savedTheme);
      } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
        applyTheme('dark');
      } else {
        applyTheme('light');
      }
      const params = new URLSearchParams(location.search);
      const qLang = params.get('lang');
      const savedLang = (() => { try { return localStorage.getItem(LANG_KEY); } catch (_) { return null; } })();
      if (qLang === 'en' || qLang === 'ko') {
        lang = qLang;
      } else if (savedLang === 'en' || savedLang === 'ko') {
        lang = savedLang;
      } else {
        lang = (navigator.language || '').startsWith('en') ? 'en' : 'ko';
      }

      // 1) localStorage 캐시(pickle-dash:data-cache-v1 → 레거시 snapshot)로 즉시 렌더
      try {
        const cachedEnv = readDataCache();
        if (cachedEnv) {
          dashData = cachedEnv.data;
          renderAll();
        } else {
          const cachedRaw = localStorage.getItem(SNAPSHOT_KEY);
          if (cachedRaw) {
            dashData = JSON.parse(cachedRaw);
            renderAll();
          }
        }
      } catch (_) {}

      // 2) Firestore dashboard/current (metaKey 비교) → 3) 실패/미적재 시 ./data/dashboard.json 정적 폴백
      let remoteLoaded = false;
      try {
        const fb = window.DashFirebaseData || window.FirebaseDataCache;
        if (fb && typeof fb.loadDashboard === 'function') {
          const r = await fb.loadDashboard({ cachedMetaKey: cachedDashMetaKey() });
          if (r && r.status === 'unchanged') {
            remoteLoaded = true;
          } else if (r && r.status === 'ok' && r.data) {
            dashData = r.data;
            saveDataCache(r.data, r, 'firestore');
            renderAll();
            remoteLoaded = true;
          }
        }
      } catch (_) {}

      if (!remoteLoaded) {
        try {
          const resp = await fetch('data/dashboard.json', { cache: 'no-store' });
          if (resp.ok) {
            const fresh = await resp.json();
            dashData = fresh;
            const meta = {
              updatedAt: fresh && fresh.meta ? fresh.meta.updatedAt : null,
              metaKey: null,
              contentHash: null
            };
            saveDataCache(fresh, meta, 'static');
            renderAll();
          }
        } catch (_) {}
      }

      syncGitHubLive(false);
      window.__dashBooted = true;
      (function dismissPwaSplash() {
        const splashEl = document.getElementById('pwaSplash');
        if (!splashEl) return;
        const elapsed = Date.now() - (window.__pwaSplashAt || Date.now());
        const waitMs = Math.max(0, 680 - elapsed);
        setTimeout(() => {
          splashEl.classList.add('is-hidden');
          setTimeout(() => {
            if (splashEl.parentNode) splashEl.parentNode.removeChild(splashEl);
          }, 380);
        }, waitMs);
      })();
    }

    initAuthUI();
    init();
