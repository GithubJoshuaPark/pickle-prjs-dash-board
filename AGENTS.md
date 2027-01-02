# AGENTS.md — Pickle Projects Dashboard 정본 지침서

> 최종 확인: 2026-12-22 (KST · Service Worker 자동 캐시 버전 도입 · PR #30) · 대상 저장소: `GithubJoshuaPark/pickle-prjs-dash-board` (작업 **`dev`** → `dev → main` PR → 소유자 머지 시 GitHub Actions `deploy-pages.yml` 이 React + Vite 빌드(`dist/`)를 GitHub Pages 로 배포)
> 이 문서는 **사실의 정본(아키텍처 · 데이터 스키마 · DOM · 저장소 키 · 명령)**이다.
> "반드시 지킬 규칙"은 `.agents/rules/`, "단계별 실행 레시피"는 `.agents/skills/`에 있다. 같은 내용을 여기에 복붙하지 않는다.

## 0. 읽는 순서 (처음 이 저장소를 연 에이전트)

1. 이 문서 전체 — 무엇이 어디에 있고 데이터가 어떤 모양인지.
2. `.agents/rules/00-design-ui.md` — UI·디자인 불변식(2026-12-19 전역 원칙 포함).
3. `.agents/rules/01-deploy-and-verify.md` — 배포·검증 절대 규칙(소유자 메뉴 금지 포함).
4. 하려는 작업에 해당하는 스킬:
   - 데이터(`data/dashboard.json`)를 고친다 → `.agents/skills/update-dashboard-and-validate/SKILL.md`
   - 화면을 확인·배포한다 → `.agents/skills/verify-mobile-390/SKILL.md`
5. `CLAUDE.md`는 Claude Code 등이 이 문서로 안내받기 위한 4줄 연결 문서다.

---

## 1. 프로젝트 개요 & 현재 상태

| 항목 | 값 |
|---|---|
| 이름 | 《Pickle Projects Dashboard》 |
| 식별자 키 | `[PKL:PRJ:pickle-prjs-dash-board]` |
| 라이브 URL | https://githubjoshuapark.github.io/pickle-prjs-dash-board/ |
| 저장소 | `GithubJoshuaPark/pickle-prjs-dash-board` (작업 `dev` · 배포 `main`) |
| 로컬 폴더(워크스페이스) | `pickle-prjs-dash-board/` |
| 역할 | 사용자의 GitHub 웹 프로젝트·학습 내역·Task·타임라인을 한 화면에서 보고, `[PKL:PRJ\|LRN\|TSK\|TL\|CMT:…]` 인식표 키를 복사해 에이전트와 맥락을 잇는 개인 허브 대시보드 |
| 역할 (Headquarter) | **Headquarter(중앙 허브)** — Firebase `Joshua`(`joshua-24f46`)를 공용으로 사용하는 프로젝트들(《Pickle Projects Dashboard》 · 《Daily Express》 `DailyEnglishExpress` · 《세 줄 일기》 `ThreeLinesDiary`)의 백엔드(Functions, Firestore/Storage/RTDB 보안 규칙, 운영·동기화 스크립트, 공통 복사용 `assets/` 모듈)를 총괄 관리한다 (2026-12-19~, §6.1) |
| 기술 스택 | **React 19 + Vite 6 + TypeScript** (2026-12-20 Step 5에서 라이브 전환 완료). 정본 소스는 루트 `index.html`(유일한 Vite 엔트리 · OG/Twitter · PWA 메타 · 첫 페인트 테마 스크립트) + `src/**`(`main.tsx` · `App.tsx` · `components/` · `hooks/` · `styles/` · `types/` · `config/`) + `data/*.json`(번들 import/정적 폴백). 정적 자산은 `public/`(assets/ · data/ · 아이콘 · manifest)에서 `dist/` 로 그대로 복사된다. 빌드 `npm run build` → `dist/index.html` + `dist/assets/index-*.js`·`*.css`. 배포는 `.github/workflows/deploy-pages.yml`(main push → `npm ci` → typecheck → build → `upload-pages-artifact@v3`(`path: dist`) → `deploy-pages@v4`). 외부 런타임 요청은 `data/dashboard.json` · GitHub 공개 REST API 2곳 · **Firestore `dashboard/current`** · **Firebase Auth/`user_profile`**(Firebase JS SDK 11.10.0 gstatic CDN 동적 import) |
| Service Worker | **자동 스탬프 SW** `public/sw.js` → `dist/sw.js` — `CACHE_NAME` 은 빌드 시 `vite.config.ts` `sw-cache-version` 플러그인이 **`dashboard-sw-YYYYMMDD-HHmmss-shortSha`**(UTC 시각 + git short SHA, 실패 시 `local`)로 자동 치환(`public/sw.js` 기본값 `dashboard-sw-dev` · **수동 범프 불필요**, §3.4). `src/main.tsx` 가 프로덕션(`import.meta.env.PROD`)에서만 `${import.meta.env.BASE_URL}sw.js`(`scope: BASE_URL` · `updateViaCache: 'none'`) 로 등록. 데이터 캐시는 종전처럼 `localStorage` — 1순위 `pickle-dash:data-cache-v1`(Firebase 봉투) → Firestore `dashboard/current` → 실패/미적재 시 `data/dashboard.json` 정적 폴백(레거시 `pickle-dash:snapshot-v1` 미러 유지) |
| Firebase (`joshua-24f46`) | Firestore `dashboard/current` `{version, updatedAt, contentHash, syncedAt, itemCount, json}` 읽기 전용 공개 · 적재는 `scripts/sync_firebase_dashboard.py`(서비스 계정/ADC, 비밀값 없음) · **Auth(Google·이메일/비밀번호) + `user_profile/{uid}`** (`assets/firebase-auth.js`, §3.5) · 보안 규칙 관리 `firebase/` + `scripts/firebase_*_rules.py`(§5.2) · 공개 웹 클라이언트 설정만 코드에 있음 |
| UI i18n (`joshua-24f46` RTDB) | `data/pickle-prjs-dash-board_i18n.json`(정본 · `version` 2 · `langs [ko,en]` · 116키×2). `src/hooks/useRtdbI18n.ts`가 ① localStorage `pickle-prjs-dash-board_i18n_v1` 동기 로드 → ② Firebase RTDB `/i18n/pickle-prjs-dash-board` version 비교 후 최신 `strings` → ③ 정적 `public/data/pickle-prjs-dash-board_i18n.json` fetch → ④ 빌드 번들 사본(`import bundledI18n from '../../data/pickle-prjs-dash-board_i18n.json'`) 폴백. 같은 정본이 `public/data/` 에도 같은 내용으로 있어야 한다. RTDB `/i18n`은 공개 읽기 전용(`.read: true`, `.write: false`, `.validate: "false"`), 쓰기는 `scripts/sync_rtdb_i18n.py`(Admin SDK)만 · 검증 `scripts/validate_i18n.py`(§3.6·§5.3) |
| 최신 확인 시점 데이터 | 프로젝트 5 · 학습 9 · Task 4 · 타임라인 103 · 캘린더 일정 1 · 주간 학습 7행 (2026-12-19 KST 기준 `data/dashboard.json` · Firestore `dashboard/current` 시드 전) |
| 프로젝트 목록(5) | `pickle-prjs-dash-board`(public) · `daily-english-express`(public) · `joshua-run`(public) · `daily-bible-touch-60`(**private**) · `three-lines-diary`(public) |
| 목표 | 상단 KPI는 `여정 일수(D+N)` · `프로젝트 (N)` · `누적 커밋` 3알약. KPI `프로젝트`는 공개·비공개를 모두 센다 |

### 1.1 이 저장소가 하는 일 (요약)

- **요약 탭**: 3 KPI 알약 → 프로젝트 1줄 카드 목록(좋아요 ❤️ 필터) → `▶ 일정 · 주간 통계` 접힘(Apple 캘린더 일정 카드 + 7일 주간 학습 막대) → `▶ 학습 · Task` 접힘(학습/할 일 각각 5건 페이지네이션 + 필터).
- **시계열 탭**: 프로젝트·학습·실시간 커밋을 한 목록(10건 페이지네이션, 필터 `전체 / 프로젝트 / 학습·묵상 / 실시간 커밋 / ❤️ 좋아요`)으로. 실시간 커밋은 GitHub REST API에서 가져와 **10분 TTL** 로 `pickle-dash:gh-live-v1`에 캐시한다.
- **상세 시트(`#detailOverlay`)**: 카드를 누르면 열리고 `summary`, 최근 7일 커밋 추이 SVG(`#detailCommitChart`) + 목표 진척 바(`#detailGoalBox`), 핵심 구현(상위 3개 + 더보기), 다음 고도화 포인트, `공개 페이지 열기`(`#detailOpenBtn`), **공개 프로젝트에만 보이는 GitHub `Git` 링크(`#detailGitLink`)**, 좋아요(`#detailLikeBtn`), 인식표 키 복사(`#detailCopyKeyBtn`)를 보여 준다.
- **더보기 시트(`#moreOverlay`)**: 더보기 버튼(`#btnMore`)으로 열리는 바텀 시트. 맨 위 UI 언어 `한 / En`(`#btnKo`, `#btnEn`), 글씨체(`#menuFontSelect` → `FontSelect`), 글자 크기(`.more-font-slot` → `PickleFontSize`; 라벨 `#moreCtrlLabel` 옆에 현재 값 `· +2` 를 `#moreFsValue` 로 `--accent` 색 표시), 테마(`#menuTheme`), 대시보드 링크 복사(`#menuShare`), GitHub 실시간 커밋 새로고침(`#menuRefresh`), dashboard.json 내려받기(`#menuExport`), 🧹 로컬 캐시 초기화(`#menuClearCache`). 맨 아래 **계정 1줄 블록(`#acctBlock`)** — 2026-12-19 실수로 `로그아웃`이 눌리지 않도록 시트 맨 아래로 옮겼다. 비로그인 `🔐 로그인 / 회원가입`(`#acctLoginBtn`) → `#authOverlay` 열림 / 로그인 시 이메일(`#acctEmail`) + `admin` 배지(`#acctAdminBadge`·roles에 admin 포함 시) + `로그아웃`(`#acctLogoutBtn`).
- **Auth 시트(`#authOverlay`, 2026-12-19)**: `로그인` / `회원가입` 세그먼트(`#authTabLogin` · `#authTabSignup`) + `Google로 계속하기`(`#authGoogleBtn`, 공식 4색 G SVG) + `또는` + 이메일/비밀번호(`#authEmail` · `#authPw`) + 제출(`#authSubmitBtn`) + `비밀번호를 잊으셨나요?`(`#authForgotBtn`) → 재설정 서브뷰(`#authResetView`). 미인증 로그인 시 `인증 메일 다시 보내기`(`#authResendBtn`) 노출. 동작·user_profile 규칙은 §3.5.
- **공유 버튼(`#shareBtn`)**: 상단 바의 원형 버튼. 라이브 URL을 클립보드에 복사하고 토스트(`PickleToast` → `#pickleToast`)를 띄운다.
- **공통 토스트(`assets/pickle-toast.js`, `window.PickleToast`)**: PrjBtnStyle 결의 반투명 유리 토스트. `PickleToast.show(msg, {type:'info'|'success'|'warning'|'error', duration})` · `PickleToast.warning/success/info/error` · `hide()`. 기존 `showShareToast`는 내부 `showToast()` → `PickleToast.show()`로 통합(다른 프로젝트에서 그대로 재사용).
- **PWA**: `manifest.webmanifest` + 홈 아이콘 4종 + iOS 네이티브 런치 이미지 12종(`assets/splash/`) + 앱 내 2단 스플래시(`#pwaSplash`, 최소 680ms 뒤 페이드아웃 후 DOM 제거).

### 1.2 React + Vite + TypeScript 전환 완료 (Step 1~5 · 2026-12-20)

《Pickle Projects Dashboard》는 **React 19 + Vite 6 + TypeScript** 앱이다. 2026-12-20 Step 1~5로 바닐라 HTML/CSS/JS 앱을 컴포넌트·훅으로 옮기고, Step 5에서 라이브 엔트리를 `index.html`로 전환했다(PR #10~#14).

- **정본 소스**: `index.html`(유일한 Vite 엔트리 — `<div id="root">` + `/src/main.tsx` 모듈 스크립트, OG/Twitter · manifest · 아이콘 · iOS 스플래시 12종 · 첫 페인트 테마 스크립트) + `src/**`(`App.tsx` · `components/` 15종 · `hooks/` 9종 · `styles/` 6종 · `types/` · `config/firebase.ts`). `data/pickle-prjs-dash-board_i18n.json`은 `useRtdbI18n.ts`가 번들로 import 하고, `data/dashboard.json`·`public/data/*`는 정적 폴백으로 fetch 한다.
- **정적 자산**: `public/`(루트 `assets/` 미러 13종 + `splash/` 12종 · `data/` 2종 · `icon-192.png` · `icon-512.png` · `apple-touch-icon.png` · `favicon-32.png` · `manifest.webmanifest` · `sw.js`)이 빌드 시 `dist/`로 그대로 복사된다. 루트 `assets/`·`data/`는 다른 프로젝트가 참조하는 공용 자원이라 보존한다(§5.4).
- **빌드**: `package.json`(react·react-dom 19 · vite 6 · typescript 5.7 · `@vitejs/plugin-react` · scripts `dev`/`build`/`typecheck`/`preview`) · `package-lock.json`(npm ci 잠금) · `tsconfig.json`(`strict` · `jsx: react-jsx` · `moduleResolution: bundler` · `noEmit` · `include: ["src"]`) · `vite.config.ts`(`base: '/pickle-prjs-dash-board/'` · `build.outDir: 'dist'`, 엔트리는 기본 `index.html`). `npm run build` = `tsc --noEmit && vite build` → `dist/index.html` · `dist/assets/index-<hash>.js` · `dist/assets/index-<hash>.css` · `dist/assets/*` · `dist/data/*`.
- **클론 직후 실행**: `npm ci && npm run dev`(→ `http://localhost:5173/pickle-prjs-dash-board/`) · `npm run typecheck && npm run build` · `npm run preview`(→ `dist/` 미리보기 `http://localhost:4173/pickle-prjs-dash-board/`). `node_modules/` · `dist/` · `.vite/`는 `.gitignore`.
- **CI**: `.github/workflows/ci-vite.yml` — `dev` push와 `main` 대상 PR마다 Node 22(`cache: npm`) → `npm ci` → `npm run typecheck` → `npm run build` → `test -f dist/index.html` 확인(검증 전용, 배포 안 함).
- **배포**: `.github/workflows/deploy-pages.yml` — `main` push(`workflow_dispatch` 포함) → `npm ci` → `npm run typecheck` → `npm run build` → `actions/configure-pages@v5` → `actions/upload-pages-artifact@v3`(`path: dist`) → `actions/deploy-pages@v4`. `permissions: contents: read · pages: write · id-token: write`, `concurrency: group: "pages", cancel-in-progress: false`. 저장소 소유자가 GitHub Settings → Pages → Source 를 **GitHub Actions** 로 두어야 Pages 에 반영된다(소유자 메뉴는 에이전트가 열지 않는다).
- **Step 5 정리(삭제)**: `index.vite.html`(→ `index.html`), `css/dashboard.css`(→ `src/styles/dashboard.css`), `js/dashboard-app.js` · `js/dashboard-ui-init.js`(→ `src/` 컴포넌트·훅)만 삭제. `public/`·루트 `data/`·루트 `assets/`·`scripts/`·`firebase/`·`functions/`·`.github/workflows/deploy-functions.yml` 은 보존한다.

> 아래 Step 1~4 문단은 전환 경위 기록이다(당시에는 바닐라 라이브 파일을 보존한 채 단계별로 이관했다).

**Step 2 (2026-12-20 · PR #11)** — 라이브 바닐라 파일(`index.html` · `css/` · `js/` · `assets/` · `data/`)은 한 글자도 건드리지 않고 다음을 추가했다. ① `src/types/dashboard.ts` — `data/dashboard.json`(`DashboardData` · `DashboardMeta` · `ProjectItem` · `LearningItem` · `TaskItem` · `TimelineItem` · `CalendarEvent` · `WeeklyLearningRow` · `GoalProgress` · `LocalizedText`/`LocalizedList`/`LocalizedField` · `PickleKeyType`), RTDB i18n(`I18nPayload` · `I18nSource`), Auth(`AuthApi` · `AuthState` · `AuthUser` · `UserProfile` · `AuthResult`), Firestore 캐시(`DashboardFirebaseDataApi` · `DashboardCacheEnvelope`)의 실제 구조 타입(`src/types/globals.d.ts` 에 `window.DashFirebaseAuth`/`PickleFirebaseAuth`/`DashFirebaseData` 선언). ② `src/styles/dashboard.css` — 기존 `css/dashboard.css`(1,501줄)를 바이트 그대로(MD5 `858ce092509491e2aaac022528357869`) `src/main.tsx`에서 import. 토큰·글래스모피즘·`--app-font` 상속·라이트/다크·390px `overflow-x: hidden`·`touch-action: pan-y` 유지(개구쟁이 Gaegu 글씨체 링크와 첫 페인트 테마 스크립트는 Vite 엔트리 `index.vite.html`에만 추가, 라이브 `index.html`은 그대로). ③ `src/config/firebase.ts` — 공개 웹 설정(`joshua-24f46`)·Firestore REST·RTDB `/i18n` 주소. ④ 핵심 훅 5종 `src/hooks/`: `useTheme`(`pickle-dash:theme-v1` · `html[data-theme]` · `theme-color` · `toggleTheme`), `useRtdbI18n`(`pickle-prjs-dash-board_i18n_v1` 캐시 → RTDB `/i18n/pickle-prjs-dash-board/version.json` → `…json` → `data/pickle-prjs-dash-board_i18n.json` → 번들 사본, `lang`/`setLang`/`toggleLang`/`t(key, vars)`/`pick(bilingual)`), `useAuth`(`window.DashFirebaseAuth` — 옛 이름 `PickleFirebaseAuth` 호환 — 의 `init`/`onAuthChange`/`signInWithGoogle`/`signInWithEmail`/`signUpWithEmail`/`resendVerification`/`sendPasswordReset`/`signOut`, `isAdmin`·`authError`(i18n 키 매핑), 로그인 시 본인 `user_profile/{uid}` 를 Firestore REST 로 읽기), `useDashboardData`(`pickle-dash:data-cache-v1`/`snapshot-v1` 캐시 → Firestore `dashboard/current` REST(`json` 문자열 파싱·`metaKey` 비교) → `data/dashboard.json` 정적 폴백, `loading`/`refreshing`/`source(cache·firestore·static)`/`counts`/`refresh()`), `useKeyCopy`(`[PKL:PRJ|LRN|TSK|TL|CMT:id] 제목` 클립보드 복사·`keyCopiedToast` 토스트 상태). ⑤ `src/App.tsx` — 5종 훅을 연결한 Step 2 미리보기(데이터·언어·테마·Auth·키 복사·단계 상태). 검증: `npm run typecheck` 0 errors · `npm run build` 성공(CI `CI · Vite + React + TS` success) · 390×844 실화면에서 `source: firestore` · `i18n v1 · rtdb` · Auth `ready` · 테마/언어 토글 · 키 복사 토스트 · 가로 넘침 0px · 콘솔 에러 0건 · `python3 scripts/validate_tokens.py` 0건 · `python3 scripts/validate_i18n.py --all` PASS.

**Step 3 (2026-12-20 · PR #12)** — 라이브 파일(`index.html` · `css/` · `js/` · `assets/` · `data/`)은 한 글자도 건드리지 않고, 라이브 바닐라 UI를 `src/components/` 컴포넌트로 분할 이관해 `src/App.tsx`에서 Step 2의 5종 훅과 완전히 연결했다. ① `Header.tsx` — top-bar 브랜드(`#brandTitle` · `#btnToggleSearch` · `#shareBtn` · `#btnMore`) · tab-bar(요약/시계열 탭) · `#searchWrap` 검색창. ② `HeroKpis.tsx` — `#heroCard` KPI 알약 3종(`D+일수` · 프로젝트 · 누적 커밋). ③ `ProjectsSection.tsx` — 섹션 헤더 + 좋아요 필터 칩(`#sumFltLiked`), `.proj-card` 1줄 카드(비공개 `is-private`/🔒 · 상태 점 `status-dot` · `[PKL:PRJ:…]` 📋 복사 · 카드 클릭 시 상세 열기). ④ `DetailSheet.tsx` — `#detailOverlay`(요약 · 목표 진척 바 `#detailGoalBox` 0%→pct% rAF 애니메이션 · `#detailCommitChart` SVG · 핵심 구현 3개+더보기 · 다음 고도화 · 공개 페이지/Git 링크(비공개 숨김) · 좋아요 · 키 복사). ⑤ `TimelineSection.tsx` — 필터 칩 5종 · 실시간 커밋 병합(`CMT`) · `.tl-item` 펼침(`role=button` · Enter/Space) · 10건 페이지네이션 · 키 복사. ⑥ `ExtraLists.tsx` — 접이식 학습·Task(`#btnToggleExtra` + `#extraSummaryWrap`) · 분류/상태 필터 · 5건 페이지네이션 · 검색 중 자동 펼침 · `[PKL:LRN/TSK:…]` 복사. ⑦ `CalendarChart.tsx` + `WeeklyChart.tsx` — 접이식 `#btnToggleInsights`(Apple 캘린더 일정 `#calCard` + 주간 학습 바 SVG `#weeklyChartCard`, 펼칠 때만 렌더). ⑧ `MoreSheet.tsx` — `#moreOverlay`(한/En 언어 · 글씨체 `#menuFontSelect`·글자 크기 `.more-font-slot` 자리 · 테마 · 공유 · GitHub 새로고침 · JSON 내려받기 · 캐시 초기화 · 맨 아래 `#acctBlock` 로그인/로그아웃). ⑨ `AuthModal.tsx` — `#authOverlay`(Google · 이메일 로그인/회원가입 · 인증 메일 재전송 · 비밀번호 재설정 · `authErrorKey` i18n 문구 · 인앱 가드 연동). ⑩ `InAppGuard.tsx` — 인앱 브라우저 감지(KakaoTalk 등) · 외부 브라우저 URL · `.inapp-guard` 배너(`.inapp-guard-actions` 가운데 정렬 유지) · Google 로그인 인앱 차단 안내. ⑪ `KeyCopyToast.tsx` — `#pickleToast.pk-toast`(`assets/pickle-toast.js`의 DOM·CSS를 그대로 옮긴 공용 유리 토스트 — 키 복사·공유·로그인 토스트). ⑫ `components/index.ts` 배럴 + `components/shared.ts`(`matchesQuery` · `calcDaysTogether` · `animatePop` · `playChime` · `copyTextSafe` · `localizedList`). `src/App.tsx`는 탭 전환(`animatePop`) · 검색 토글/즉시 필터 · 좋아요(`pickle-dash:likes:projects`/`…:timeline`) · GitHub 실시간 커밋(`pickle-dash:gh-live-v1` 10분 TTL) · 접힘 상태 · 상세/더보기/Auth 시트 · 토스트 · 로그인 완료 감지(웰컴 토스트)까지 라이브 `js/dashboard-app.js` 동작을 그대로 옮겼고, `index.vite.html` 제목을 Step 3로 바꾸고 `src/styles.css`는 Gaegu 기본 `--app-font`만 남겼다. 검증: `npm run typecheck` 0 errors · `npm run build` 성공(CI `CI · Vite + React + TS` success) · 로컬 Vite dev 390×844 Playwright로 라이브 `index.html`과 DOM/문구/개수 스냅샷 비교(요약 · 일정/주간 통계 · 학습/Task · 상세 · 시계열 · 더보기 섹션 전부 일치 · 가로 넘침 0px · 콘솔/페이지 에러 0건 · 인앱 KakaoTalk UA 배너와 Google 로그인 차단 확인 · 테마/언어/검색/좋아요/페이지네이션/복사 토스트 동작) · `python3 scripts/validate_tokens.py` 0건 · `python3 scripts/validate_i18n.py --all` PASS. Step 4 이관 대기(라이브 공통 스크립트가 주입하던 부분): `PrjBtnStyle` `.prj-btn` 유리 버튼 스타일, `PickleFontSize` `.more-font-slot`, `FontSelect` `#menuFontSelect` 피커, PWA 스플래시·매니페스트.

**Step 4 (2026-12-20 · PR #13)** — 라이브 파일(`index.html` · `css/` · `js/` · `assets/` · `data/` · `.github/workflows/deploy-functions.yml`)은 한 글자도 건드리지 않고 공통 스크립트·PWA 자산·i18n 검증을 Vite로 이관했다. ① `public/` — 라이브 `index.html`이 참조하는 정적 자산 전부(`assets/` 전체 — `og-thumbnail.png` · `splash/` 12종 · 런타임에 `useAuth`가 부르는 `firebase-auth.js` 포함, `data/dashboard.json` · `data/pickle-prjs-dash-board_i18n.json`, `manifest.webmanifest`, `icon-192.png` · `icon-512.png` · `apple-touch-icon.png` · `favicon-32.png`)를 배치했고 `index.vite.html`에는 OG/Twitter 메타 · `description` · `manifest` · 아이콘 · `apple-mobile-web-app-*` · iOS 스플래시 12종 링크를 라이브와 같게 넣었다(링크는 `/manifest.webmanifest` 같은 루트 절대 경로 — Vite가 `base`를 붙이고 public 파일은 해시 없이 dist 배치를 유지해 `manifest`의 `icon-*.png` 상대 경로도 살아 있다. `title`만 `… (Step 4)` 표시). `#pwaSplash` 2단 스플래시는 `src/components/PwaSplash.tsx`로 옮겼다(부팅 후 680ms 페이드아웃 → 380ms 뒤 제거 · 2800ms 폴백, 라이브 `dashboard-ui-init.js`·`dismissPwaSplash`와 같은 동작). ② 공통 스크립트 이관 — `assets/font-select.js` → `src/hooks/useFontSelect.ts`(`pickle-dash:font-v1` · 기본 `gaegu` · 글씨체 7종 목록 · `--app-font`/`--font-scale` · Google Fonts URL 그대로) + `src/components/FontSelectModal.tsx`(`.fs-backdrop` 시트 DOM · Esc · 바깥 클릭 · 닫기) + `src/styles/font-select.css`(`@font-face` 포함), `assets/font-size-toggle.js` → `src/hooks/useFontSize.ts`(`pickle-dash:font-size-step` · 단계 0/+2/+4/+6px · `--fs-delta` · `data-fs-step` · 요소별 `data-pkl-fs-base` 자동 스케일링 · step > 0일 때만 `MutationObserver` · 제외 `.top-bar`/`.tab-bar`/`.btn-key-mini`/`.btn-like-mini`) + `src/components/FontSizeToggle.tsx`(`.pkl-fs-btn.pkl-fs-compact` 4도트 + `.pkl-fs-badge` 1.3초 배지), `assets/prj-btn-style.js` → `src/hooks/usePrjBtnStyle.ts`(`.prj-btn` · `.prj-btn-primary` · `.prj-btn-icon` · `prj-pressed` · 0/90/180ms 물 수제비 3중 파동 · G5 783.99Hz 솔 음 45ms 스로틀 · 동적 버튼 `MutationObserver`) + `src/styles/prj-btn.css`(다크 모드 `#authGoogleBtn` 포함 라이브 규칙 그대로). React가 `className`을 통째로 다시 쓰는 버튼(탭 · 칩 · 시그먼트의 `active` 전환 등)에서도 클래스가 유지되도록 `class` 속성 변화를 지켜보며 빠진 클래스만 다시 붙인다(이미 있는 클래스는 다시 쓰지 않아 observer 무한 루프 방지). `MoreSheet.tsx`의 `#menuFontSelect` · `.more-font-slot` · `#menuFontCurrent`를 훅에 연결했고 `src/main.tsx`가 `dashboard.css → font-size.css → prj-btn.css → font-select.css → styles.css` 순으로 import한다(라이브 런타임 주입 순서와 동일). ③ `scripts/validate_i18n.py` — `scan` 패턴에 glob(`src/**/*.ts`, `src/**/*.tsx`)을 지원하고 Dashboard scan에 `index.vite.html` · `src` 전체를 추가해 `js/dashboard-app.js`의 기존 `t('key')` 스캔을 유지하면서 TS/TSX의 `t('key')` 미등록 키도 검증한다(내장 `I18N_BUILTIN` 검사는 `js/dashboard-app.js` 그대로). ④ 검증 — `npm run typecheck` 0 errors · `npm run build` 성공 · `python3 scripts/validate_i18n.py --all` PASS(참조 스캔에 `src/**` 34개 파일 포함) · `python3 scripts/validate_tokens.py` 0건 · 로컬 Vite dev와 `vite preview`(dist) 양쪽 390×844 Playwright: 로컬 404 0건 · 콘솔/페이지 에러 0건 · 가로 넘침 0px(라이트 · 다크 · 시계열 탭 · 글씨체 시트 · +2px 상태) · 스플래시 자동 소멸 · 글씨체 시트 7종/선택/저장/새로고침 유지 · 글자 크기 4단계 순환/배지/새로고침 유지 · 유리 버튼 86개 전부 `.prj-btn` + primary/icon + 파동 3중 + 탭 전환 후 클래스 유지 · 다크 `#authGoogleBtn` 유리 스타일 · 한/En 전환 · 라이브 `index.html`과 주요 요소 computed style 비교 일치(차이는 Vite CSS 압축의 그라디언트 stop 표기 정규화와 React가 상시 렌더하는 `#pickleToast` 뿐). Step 5에서 `rollupOptions.input`을 `index.html`로 바꾸고 라이브 바닐라 파일을 정리한다(그때까지 `public/data/*`는 `data/*`와 같은 내용 유지).

**Step 5 (2026-12-20 · PR #14)** — 라이브 엔트리를 React + Vite 로 최종 전환했다. ① `index.html`을 `index.vite.html` 내용으로 교체하고 제목을 `Pickle Dashboard — Knowledge, Projects & Momentum` 으로 맞춘 뒤 `index.vite.html` 삭제, `vite.config.ts`의 `rollupOptions.input` 제거(기본 `index.html`). ② 바닐라 전용 파일 `css/dashboard.css` · `js/dashboard-app.js` · `js/dashboard-ui-init.js` 삭제 — `public/` 전체, 루트 `data/`(`dashboard.json` · `pickle-prjs-dash-board_i18n.json`), 루트 `assets/`(타 프로젝트 참조용 공통 모듈), `scripts/`, `firebase/`, `functions/`, `.github/workflows/deploy-functions.yml` 은 보존. ③ `.github/workflows/deploy-pages.yml` 추가 — `main` push/workflow_dispatch → Node 22 `npm ci` → `npm run typecheck` → `npm run build` → `configure-pages@v5` → `upload-pages-artifact@v3`(`path: dist`) → `deploy-pages@v4`. `package-lock.json` 을 커밋하고 `ci-vite.yml` 도 `npm ci` 로 정렬. ④ `scripts/validate_i18n.py` Dashboard `scan` = `index.html` · `src/**/*.ts` · `src/**/*.tsx`(삭제된 `js/dashboard-app.js`·`index.vite.html` 제거, `embed_html` 비움 — 번들 import), `sync_rtdb_i18n.py` 안내문 갱신. ⑤ `AGENTS.md` · `README.md` · `CLAUDE.md` · `.agents/rules/` · `.agents/skills/` 현행화. 검증: `npm run typecheck` 0 errors · `npm run build`(`dist/index.html` 생성) · `vite preview` 390×844 Playwright(로컬 404 0 · 콘솔/페이지 에러 0 · 가로 넘침 0px · 핵심 인터랙션 전부 통과) · `validate_tokens.py` 0건 · `validate_i18n.py --all` PASS · CI `CI · Vite + React + TS` success.

**PR #25 (2026-12-21 · 📲 더보기 PWA 앱 설치 안내)** — 《세 줄 일기》 PR #19의 공용 **`PwaInstallSheet`**(`src/components/PwaInstallSheet.tsx` · `src/styles/pwa-install.css`)를 복사·연동했다. ① `usePwaInstall` 훅(`src/hooks/usePwaInstall.ts`)이 `isPwaInstallOpen`/`openPwaInstall`/`closePwaInstall` 과 전역 `beforeinstallprompt` 캡처(`canNativeInstall` · `promptNativeInstall()` → `'accepted' | 'dismissed' | 'unavailable'`, `appinstalled` 시 비움)를 맡는다. ② `MoreSheet`에 `📲 앱 설치 안내` 행(`#menuPwaInstall` · `data-testid="more-pwa-install"` · `.menu-btn`, `menuShare` 다음·`menuRefresh` 앞)을 추가해 탭하면 더보기 시트를 닫고 `#pwaInstallBackdrop.open`(`PwaInstallSheet`)을 연다(`App.tsx`에서 1벌 렌더 · `t`·`lang`·`canNativeInstall`·`onNativeInstall`·`onToast` 연결). ③ iOS↔Android 세그먼트 탭 · `🔗 현재 주소 복사`(토스트) · `beforeinstallprompt` 원클릭 설치 버튼 · `display-mode: standalone`/`navigator.standalone` 배지 · Esc/배경 클릭 닫기. ④ `pwa-install.css`에 대시보드 호환 블록 추가 — `--soft`→`--muted`·`--press`→`--accent-soft` 매핑, `.app-shell[data-view]`가 없으므로 `.pwa-backdrop` 자체를 화면 맨 아래 밀착(`padding: 0`)으로 보강. ⑤ `PRJ_BTN_DEFAULT_OPTIONS.selector`에서 `.pwa-close`·`.pwa-tab`·`.pwa-native-btn`·`.pwa-copy-btn` 제외(유리 버튼 덮임 방지). ⑥ i18n: 대시보드 UI 언어 정책(`ko | en`)대로 `data/pickle-prjs-dash-board_i18n.json`(정본)과 `public/data/` 사본의 `strings.ko`·`strings.en`에 `morePwaInstall`·`close`·`pwa*` 36키를 추가(80→116키×2 · `version` 1→2 · RTDB `/i18n/pickle-prjs-dash-board` 동기화·공개 GET 일치 확인). `PwaInstallSheet` 내장 `ko/en/ja` 폴백은 그대로 유지한다. 서비스 워커(`sw.js`)는 PR #25 당시 이 저장소에 없었다(해당 없음 — PR #30에서 자동 스탬프 SW 도입). 검증: `npm run typecheck` 0 errors · `npm run build` 성공 · `validate_i18n.py --all` PASS · `vite preview` 390×844 Playwright 57/57 PASS(더보기 행 노출→`#pwaInstallBackdrop.open`, iOS↔Android 탭, 주소 복사 토스트·클립보드, `beforeinstallprompt` 스텁 원클릭 설치·토스트, standalone 배지, Android UA 초기 탭, 라이트/다크, 한↔En, Esc/배경/닫기, 콘솔·페이지·HTTP 에러 0, 가로 넘침 0px, 스크린샷 `downloads/dash-pwa-install-ios-390.png`·`dash-pwa-install-android-dark-390.png`·`dash-pwa-install-standalone-390.png`).

**Step 1 (2026-12-22 · PR #26 · 🚀 Headquarter 《세 줄 일기》 글 사진 Functions)** — 《세 줄 일기》(《여백의 기록》) 긴 글 인라인 사진의 서버 경유 업로드·작성자 전용 비동기 삭제·고아 이미지 자동 정리를 위해 `functions/index.js` 에 2nd Gen Functions 3종을 추가했다. ① `uploadEssayImage`(`onCall` · `asia-northeast3` · `cors: CORS_ORIGINS` · `memory: '256MiB'` · `timeoutSeconds: 60`) — `requireVerifiedUser`(로그인 + `email_verified === true`) 가드, `postId`(`^[A-Za-z0-9_-]{4,80}$`) · `fileName`(`^[A-Za-z0-9._-]{1,120}\.(webp|jpg|jpeg|png)$`) · `contentType`(`image/webp|image/jpeg|image/png`) · `dataBase64`(base64 디코딩 후 1바이트~2MB) · `visibility`(`'public'|'private'`, 기본 `'private'`) 검증, 저장 경로를 `essays/{request.auth.uid}/{postId}/{fileName}` 로 서버 강제, `file(path).save(buffer, { resumable: false, metadata: { contentType, cacheControl: 'public, max-age=31536000', metadata: { visibility, postId, uid } } })` → `{ ok: true, path, sizeBytes, contentType }`. ② `deleteEssayImages`(`onCall`) — 같은 인증 가드, `paths` 문자열 배열(최대 20개) + 각 path `essays/{uid}/` 접두사·`..` 금지(위반 `permission-denied`), `file(path).delete({ ignoreNotFound: true })` 병렬 삭제 → `{ ok: true, deleted, failed }`. ③ `onEssayDeleted`(`onDocumentDeleted` · `essays/{essayId}`) — `snap?.data()?.authorUid` 가 있으면 `bucket.deleteFiles({ prefix: 'essays/{authorUid}/{essayId}/', force: true })` 로 고아 이미지 0건 안전망(없거나 위험 문자면 skip). ④ `exports.__test` 에 새 헬퍼·핸들러·함수 노출(비열거). ⑤ `firebase/storage.rules` 는 이번 단계에서 건드리지 않았다(Step 4 클라이언트 전환 후 잠금). 검증: `node --check functions/index.js` · 로컬 스텁 단위 테스트 27건 PASS(인증 가드 미로그인·이메일 미인증 · 타인 uid/`..` 삭제 거부 · postId·fileName·contentType·visibility·base64·크기 경계(2MB 허용/초과 거부) · 정상 업로드 `save` 옵션·반환값 · 정상/부분 실패 삭제 · `onEssayDeleted` 접두사 삭제·skip · 기존 Admin 가드 회귀) · `npm run typecheck` 0 errors · `npm run build` 성공 · `AGENTS.md`·`README.md` 현행화.

**Step 4 선행 (2026-12-22 · PR #27 · 🔒 Headquarter 글 사진 공개 범위 Function — storage.rules 잠금 준비)** — `firebase/storage.rules`를 `allow write: if false;`로 바로 잠그기 전에, 《세 줄 일기》 클라이언트(`src/lib/essayStore.ts`의 `updateEssayImageVisibility`)가 글 사진 🌐↔🔒 전환 때 아직 Storage SDK `updateMetadata`를 직접 호출하고 있는 것을 확인했다(잠그면 🔒→🌐 사진 깨짐 · 🌐→🔒 사진이 계속 공개로 남는 프라이버시 누수). Functions 경유로 일원화하기 위해 `functions/index.js`에 2nd Gen Callable `updateEssayImageVisibility`를 추가했다. ① `updateEssayImageVisibility`(`onCall({ region: REGION, cors: CORS_ORIGINS })`) — `requireVerifiedUser` 가드, `visibility`는 `'public' | 'private'`만 허용(그 외 `invalid-argument`), `paths`는 문자열 배열 1~20개(0개 · 20개 초과 · 비배열 · 비문자열/빈 항목 `invalid-argument`), 각 path가 `essays/{uid}/{postId}/{fileName}` 형식(`essays/{uid}/` 접두사 · `..` 없음 · 파일명 존재)이어야 하며 위반 시 `permission-denied`(혼합 배열도 전체 거부). 각 객체의 customMetadata를 path에서 추출한 `postId`와 함께 `file.setMetadata({ metadata: { visibility, postId, uid } })`로 병렬 갱신(이미 없는 객체 404 · object-not-found는 updated로 간주) → `{ ok: true, updated, failed }`. ② `firebase/storage.rules`는 이번 PR에서도 건드리지 않았다 — 《세 줄 일기》가 이 함수로 전환한 뒤 다음 PR에서 `allow write: if false;`로 잠근다. ③ `exports.__test`에 `validateEssayVisibilityPaths`·`validateEssayVisibilityValue`·`isStorageNotFoundError`·`handleUpdateEssayImageVisibility`·`updateEssayImageVisibility` 노출(비열거). 검증: `node --check functions/index.js` · 로컬 스텁 단위 테스트 36건 PASS(신규 9건 — 인증 가드 · visibility 검증 · paths 개수/타입 검증 · 타인 uid/혼합 배열/`..`/파일명 없음 전체 거부 · setMetadata 옵션·반환값 · 20개 허용 · 부분 실패 · 404 updated 처리) · `npm run typecheck` 0 errors · `npm run build` 성공 · `AGENTS.md`·`README.md` 현행화.

**Step 4-c (2026-12-22 · PR #28 · 🔒 Headquarter storage.rules 최종 잠금 — 글 사진 클라이언트 직접 쓰기 전면 차단)** — 《세 줄 일기》 PR #22(Step 4-b)로 클라이언트의 Storage SDK 직접 쓰기·`updateMetadata` 호출이 모두 제거되고 Functions 경로(`uploadEssayImage` · `deleteEssayImages` · `updateEssayImageVisibility`)로 전환된 것을 확인한 뒤, `firebase/storage.rules`의 `match /essays/{uid}/{postId}/{fileName}`을 `allow write: if false;`로 최종 잠갔다. ① 클라이언트 직접 생성·수정·삭제(create/update/delete) 전면 차단 — 기존 작성자 본인 조건부 `allow write, delete`(최대 2MB · `image/webp|jpeg|png`) 규칙을 제거했고, Admin SDK 기반 Functions `uploadEssayImage` · `deleteEssayImages` · `updateEssayImageVisibility` · `onEssayDeleted` 만 쓰기·수정·삭제할 수 있다. ② 읽기 규칙은 그대로 유지 — `allow read: if (request.auth != null && request.auth.uid == uid) || (resource != null && resource.metadata.get('visibility', '') == 'public');` (작성자 본인은 비공개 포함, 그 외에는 `visibility == 'public'` 만). ③ `daily-express/{allPaths=**}` 공개 읽기 전용(`allow read: if true; allow write: if false;`) · `/{allPaths=**}` 전면 거부(`allow read, write: if false;`) 유지. ④ `firebase/storage.rules` 주석에서 클라이언트가 공개 범위를 갱신한다는 설명을 서버 Function 갱신으로 정리하고, 본 문서 §5.2 Storage 라이브 규칙 문단과 §5.5 Functions 문단을 잠금 완료 상태로 현행화했다. 검증: `npm run typecheck` 0 errors · `npm run build` 성공 · raw `dev` HTTP 200 + MD5 일치 · CI `CI · Vite + React + TS` success. 머지 시 `Deploy Storage Rules` 워크플로우가 `main` 푸시로 `joshua-24f46` Storage 규칙을 자동 배포한다.

**PR #30 (2026-12-22 · ⚡ Dashboard 자동 스탬프 Service Worker 도입)** — 《세 줄 일기》 PR #28 · 《Daily Express》 PR #12와 같은 패턴으로 **자동 캐시 버전 Service Worker**를 도입했다. ① `public/sw.js` 신규 — `const CACHE_NAME = 'dashboard-sw-dev';` · `PREFIX = 'dashboard-sw-'`. `install`: 앱 셸 최소 프리캐시(`./`, `./index.html`, `./manifest.webmanifest`, 아이콘, `data/dashboard.json`, `data/pickle-prjs-dash-board_i18n.json`) + 설치 시 `index.html` 이 참조하는 Vite 해시 번들(`/assets/index-<hash>.js|css`) — 모두 `Promise.allSettled` 라 일부 실패에도 설치가 깨지지 않고 `self.skipWaiting()`. `activate`: `k !== CACHE_NAME && k.startsWith('dashboard-sw-')` 인 캐시만 삭제(같은 `github.io` 오리진의 `tld-*` · `daily-express-sw-*` 캐시는 절대 삭제하지 않음) + `self.clients.claim()`. `fetch`: GET · same-origin 만 처리, `sw.js` · `/api/` · 외부 요청(Firebase SDK gstatic · Firestore · RTDB · Storage · GitHub API · 웹폰트)은 통과, `data/dashboard.json` · `data/pickle-prjs-dash-board_i18n.json` · HTML 네비게이션은 **Network-First**(실패 시 캐시 폴백 · HTML 은 캐시된 앱 셸), 그 밖의 정적 JS/CSS/이미지/폰트는 **Cache-First**(캐시에 없으면 저장 · 해시 없는 `public/assets/*.js`·`*.css` 는 백그라운드 갱신). ② `src/main.tsx` — `import.meta.env.PROD && 'serviceWorker' in navigator` 에서 페이지 `load` 후 `navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL, updateViaCache: 'none' })` (실패는 조용히 무시). ③ `vite.config.ts` — `sw-cache-version` 플러그인(`apply: 'build'` · `closeBundle`)이 `dist/sw.js` 의 `^const CACHE_NAME = '[^']*';` 한 줄을 `dashboard-sw-{YYYYMMDD-HHmmss}-{shortSha}`(UTC + `git rev-parse --short HEAD`, 실패 시 `local`)로 자동 치환, `dist/sw.js` 가 없거나 치환 대상이 없으면 빌드 에러. ④ `.github/workflows/ci-vite.yml` — `Verify dist output` 에 `dist/sw.js`·`dist/data/*` 존재 확인 + `Verify Service Worker cache version (auto-injected)` 스텝(`dashboard-sw-\d{8}-\d{6}-[0-9A-Za-z._-]+` 정규식 · `dashboard-sw-dev` 잔존 금지). ⑤ `App.tsx` `handleMenuClearCache` — `dashboard-sw-*` 캐시만 삭제 · 이 앱 스코프(`BASE_URL`)의 SW 등록만 해제 · `?_cb=` 로 캐시 우회 새로고침(다른 앱 캐시·사용자 설정은 보존). ⑥ `AGENTS.md` · `README.md` · `.agents/rules/00-design-ui.md` · `01-deploy-and-verify.md` 현행화. 검증: `npm run typecheck` 0 errors · `npm run build` PASS(`dist/sw.js` `CACHE_NAME = 'dashboard-sw-20261221-231108-4b450bc'` · `dashboard-sw-dev` 0건) · `vite preview` 390×844 Playwright PASS(SW 등록·활성화, `caches.keys()` 에 `dashboard-sw-…` 1개, 재로드 controller 유지, 다른 앱 캐시 `tld-test`·`daily-express-sw-test` 보존, 🧹 로컬 캐시 초기화 후 `dashboard-sw-*` 만 삭제·사용자 설정 보존, 콘솔·페이지·요청 에러 0, 가로 넘침 0px).

---

## 2. 파일 구조 (저장소 트리, 2026-12-20 Step 5 기준)

```text
pickle-prjs-dash-board/
├── AGENTS.md                      # (이 문서) 정본 지침서
├── CLAUDE.md                      # AGENTS.md 안내 연결 문서
├── LICENSE                        # MIT (Copyright (c) 2026 Joshua Park) — 유지
├── README.md                      # 프로젝트 소개·아키텍처·실행·배포
├── index.html                     # ★ 유일한 Vite 엔트리 (OG/Twitter·PWA 메타 · iOS 스플래시 12종 · 첫 페인트 테마 스크립트 + <div id="root"> + /src/main.tsx)
├── package.json                   # React 19 · Vite 6 · TypeScript 5.7 · scripts dev/build/typecheck/preview
├── package-lock.json              # npm ci 잠금 (CI · deploy-pages.yml 용 — resolved/integrity 포함)
├── tsconfig.json                  # strict · jsx react-jsx · moduleResolution bundler · noEmit · include ["src"]
├── vite.config.ts                 # base '/pickle-prjs-dash-board/' · build.outDir 'dist' (엔트리는 기본 index.html) · sw-cache-version 플러그인(dist/sw.js CACHE_NAME 자동 주입)
├── manifest.webmanifest           # 루트 보존 사본 (dist 는 public/manifest.webmanifest 사용)
├── apple-touch-icon.png · favicon-32.png · icon-192.png · icon-512.png   # 루트 보존 사본 (dist 는 public/ 사용)
├── firebase.json                  # Firebase CLI 설정 — functions(source functions · runtime nodejs22) · firestore/storage/database 규칙 경로
├── .firebaserc                    # Firebase CLI 기본 프로젝트 {"projects":{"default":"joshua-24f46"}}
├── public/                        # ★ Vite 정적 자산 — 빌드 시 dist/ 로 그대로 복사 (보존)
│   ├── apple-touch-icon.png · favicon-32.png · icon-192.png · icon-512.png · manifest.webmanifest
│   ├── sw.js                      # Service Worker (CACHE_NAME 은 빌드 시 dist/sw.js 에서 'dashboard-sw-YYYYMMDD-HHmmss-shortSha' 로 자동 주입 · 기본값 dashboard-sw-dev)
│   ├── assets/                    # 루트 assets/ 미러 (공통 모듈 13종 + og-thumbnail.png + splash/ 12종)
│   │   └── splash/                # iOS 네이티브 런치 이미지 12종 (light/dark × 6해상도)
│   └── data/                      # 루트 data/ 미러 (dashboard.json · pickle-prjs-dash-board_i18n.json — 정본과 같은 내용 유지)
├── src/                           # ★ React + TypeScript 정본 소스
│   ├── main.tsx                   # createRoot(#root) · 스타일 import 순서 dashboard→font-size→prj-btn→font-select→styles · 프로덕션에서만 SW 등록(BASE_URL/sw.js · scope BASE_URL · updateViaCache none)
│   ├── App.tsx                    # 탭·검색·좋아요·GitHub 라이브 커밋·접힘·시트·토스트·로그인 완료 감지 조합
│   ├── components/                # AuthModal · CalendarChart · DetailSheet · ExtraLists · FontSelectModal · FontSizeToggle · Header · HeroKpis · InAppGuard · KeyCopyToast · MoreSheet · ProjectsSection · PwaInstallSheet · PwaSplash · TimelineSection · WeeklyChart · index.ts · shared.ts
│   ├── hooks/                     # useAuth · useDashboardData · useFontSelect · useFontSize · useKeyCopy · usePrjBtnStyle · usePwaInstall · useRtdbI18n · useTheme · index.ts
│   ├── styles/                    # dashboard.css(기존 css/dashboard.css 1,501줄 이관) · font-size.css · prj-btn.css · font-select.css · pwa-install.css
│   ├── types/                     # dashboard.ts (데이터·i18n·Auth·Firestore 캐시 타입) · globals.d.ts
│   ├── config/firebase.ts         # 공개 웹 설정(joshua-24f46) · Firestore REST · RTDB /i18n 주소 · FIREBASE_CDN
│   ├── styles.css                 # Gaegu 기본 --app-font
│   └── vite-env.d.ts
├── .github/workflows/
│   ├── ci-vite.yml                # dev push · main PR → Node 22 npm ci → typecheck → build (검증 전용 · 배포 안 함)
│   ├── deploy-pages.yml           # main push · workflow_dispatch → npm ci → typecheck → build → configure-pages@v5 → upload-pages-artifact@v3(dist) → deploy-pages@v4
│   ├── deploy-functions.yml       # main push(functions/** · firebase.json · .firebaserc · 워크플로우) 시 Functions 자동 배포 (§5.5)
│   ├── deploy-firestore-rules.yml # main push(firebase/firestore.rules · firebase.json · .firebaserc · 워크플로우) 시 Firestore 규칙 자동 배포 (§5.5)
│   ├── deploy-storage-rules.yml   # main push(firebase/storage.rules · firebase.json · .firebaserc · 워크플로우) 시 Storage 규칙 자동 배포 (§5.5)
│   └── deploy-rtdb-rules.yml      # main push(firebase/database.rules.json · firebase.json · .firebaserc · 워크플로우) 시 RTDB 규칙 자동 배포 (§5.5)
├── functions/
│   ├── package.json               # firebase-admin ^12.7.0 · firebase-functions ^6 (2nd Gen) · node 22
│   ├── package-lock.json          # npm ci 잠금 (GitHub Actions 배포용)
│   ├── .gitignore                 # node_modules/ · 로그 · .env 제외
│   └── index.js                   # Admin 가드 requireAdmin · adminHealth · syncAdminClaim · 글 사진 uploadEssayImage · deleteEssayImages · updateEssayImageVisibility · onEssayDeleted (asia-northeast3 · §5.5)
├── data/                          # ★ 정본 데이터 (보존)
│   ├── dashboard.json             # 정본 데이터 (아래 §4 스키마). 수정 후 반드시 validate_tokens.py · public/data/ 와 동기
│   └── pickle-prjs-dash-board_i18n.json # ★ UI i18n 정본 (projectId pickle-prjs-dash-board · version 2 · ko/en 116키) · public/data/ 와 동기
├── firebase/
│   ├── firestore.rules            # Firestore 라이브 규칙 그대로 (백업 · 배포 원본, release cloud.firestore)
│   ├── storage.rules              # Storage 라이브 규칙 그대로 (백업 · 배포 원본)
│   └── database.rules.json        # RTDB 라이브 규칙 그대로 (백업 · 배포 원본, `//` 주석 포함 원문)
├── scripts/
│   ├── validate_tokens.py         # 명사형 토큰화 검증·정규화 (표준 라이브러리만). `python3 scripts/validate_tokens.py` 로 실행
│   ├── sync_firebase_dashboard.py # data/dashboard.json → Firestore dashboard/current (--dry-run · contentHash 같으면 skip)
│   ├── firebase_rules_common.py   # Firebase 규칙 관리 공통 모듈 (서비스 계정 토큰 · HTTP · unified diff · 경로 해석)
│   ├── firebase_firestore_rules.py # Firestore 규칙 --get / --pull / --diff / --dry-run / --deploy (--yes)
│   ├── firebase_storage_rules.py  # Storage 규칙 --get / --pull / --diff / --dry-run / --deploy (--yes)
│   ├── firebase_rtdb_rules.py     # RTDB 규칙 --get / --pull / --diff / --dry-run / --deploy (--yes)
│   ├── firebase_set_admin_claim.py # Auth Custom Claim --get / --set / --verify (--email/ADMIN_EMAIL → admin:true · roles:[user,admin])
│   ├── firebase_storage_cors.py   # Storage 버킷 CORS --get / --set / --verify (joshua-24f46.firebasestorage.app)
│   ├── validate_i18n.py           # UI i18n 검증기 --all/--project (스키마·언어 정합성·placeholder·참조 스캔) — 3개 저장소 정본
│   └── sync_rtdb_i18n.py          # data/*_i18n.json → RTDB /i18n/{projectId} (--validate/--bump/--diff/--deploy/--verify/--embed)
├── assets/                        # ★ 보존 — 다른 프로젝트가 참조하는 공통 복사용 모듈 카탈로그 (§5.4)
│   ├── og-thumbnail.png           # 1200×630 OpenGraph/Twitter 카드
│   ├── firebase-data-cache.js     # DashFirebaseData — Firestore dashboard/current 읽기
│   ├── rtdb-i18n.js               # RtdbI18n — localStorage 캐시 + Firebase RTDB /i18n/{projectId}
│   ├── firebase-auth.js           # DashFirebaseAuth — useAuth 가 런타임에 불러옴 (§3.5)
│   ├── pickle-toast.js · inapp-browser-guard.js · image-compress.js · image-cache.js · text-similarity.js · emoji-decorator.js
│   ├── font-select.js · font-size-toggle.js · prj-btn-style.js   # 공통 스크립트 원본 (대시보드는 src/hooks 로 이관 완료)
│   └── splash/                    # iOS 네이티브 런치 이미지 12종
└── .agents/
    ├── rules/
    │   ├── 00-design-ui.md        # 디자인·UI 전역규칙 체크리스트
    │   └── 01-deploy-and-verify.md# 배포·검증 전역규칙 체크리스트
    └── skills/
        ├── verify-mobile-390/SKILL.md              # 390×844 Playwright 실화면 검증 레시피
        └── update-dashboard-and-validate/SKILL.md  # dashboard.json 갱신 + 명사형 토큰화 검증 레시피
```

> 2026-12-20 Step 5 에서 `index.vite.html` · `css/dashboard.css` · `js/dashboard-app.js` · `js/dashboard-ui-init.js` 는 삭제됐다. `dist/` · `node_modules/` · `.vite/` 는 `.gitignore` 대상이라 커밋하지 않는다. 루트 `data/` 와 `public/data/` 는 같은 내용을 유지한다.

---

## 3. 아키텍처 · 데이터 흐름 · DOM

### 3.1 부팅·동기화 순서 (`src/main.tsx` → `<App />` · 2026-12-20 Step 5 기준)

1. `<head>` 인라인 스크립트가 `localStorage['pickle-dash:theme-v1']`을 읽어 `document.documentElement[data-theme]`를 첫 페인트 전에 설정한다(깜빡임 방지). `src/main.tsx`가 `#root`에 `<App />`을 mount하면 `App.tsx`의 effect와 훅(`useTheme` · `useRtdbI18n` · `useAuth` · `useDashboardData` · `useKeyCopy` · `useFontSelect` · `useFontSize` · `usePrjBtnStyle`)이 아래 순서로 동작한다.
2. `useDashboardData` 초기 effect → `localStorage['pickle-dash:data-cache-v1']`(Firebase 봉투 `{version, updatedAt, contentHash, metaKey, source, syncedAt, data}` → 없으면 레거시 `pickle-dash:snapshot-v1`)이 있으면 즉시 렌더한다.
3. `DashFirebaseData.loadDashboard({cachedMetaKey})` → Firestore `dashboard/current` 문서 1회 읽기(getDoc):
   - 문서의 `metaKey = version|updatedAt|contentHash`가 캐시와 같으면 `status:'unchanged'`(추가 읽기·재렌더 없음).
   - 다르면 `json`을 파싱해 `dashData` 교체 → `pickle-dash:data-cache-v1`·`pickle-dash:snapshot-v1` 저장 → 재렌더.
   - 권한 거부(`permission-denied`)·미적재(`missing`)·`timeout`·`unavailable`·`error` → 4번 정적 폴백.
4. `fetch(`${import.meta.env.BASE_URL}data/dashboard.json`, {cache:'no-store'})` → 성공 시 `dashData = fresh`, `pickle-dash:data-cache-v1`·`pickle-dash:snapshot-v1` 저장(`source:'static'`), 재렌더. 둘 다 실패하면 이미 렌더한 캐시를 그대로 둔다.
4-2. `useRtdbI18n` — `localStorage['pickle-prjs-dash-board_i18n_v1']` 동기 로드 → RTDB `/i18n/pickle-prjs-dash-board/version.json` 비교 → 다르면 전체 strings 갱신 → 실패 시 `data/pickle-prjs-dash-board_i18n.json` fetch → 마지막으로 번들 import 사본.
5. GitHub 라이브 커밋 동기화(`App.tsx`, `syncGitHubLive` 상당 · 최초 `forced=false`):
   - `pickle-dash:gh-live-v1`에 `{ts, commits}`가 있고 `Date.now() - ts < 600000`(10분)이면 캐시 사용(`syncMode='syncLive'`).
   - 아니면 `GET https://api.github.com/users/{meta.githubUser}/repos?sort=pushed&per_page=6` → 앞 5개 중 `r.size`가 0이면 `continue`(빈 저장소 `Joshua-run-by-gemini` 류 제외) → 각 저장소 `GET /repos/{user}/{name}/commits?per_page=2` → `{repo, sha, date: YYYY-MM-DD, message: 첫 줄, url}` 수집 → `pickle-dash:gh-live-v1`에 저장 → 타임라인 재렌더.
   - 실패(레이트 리밋 등) 시 `syncMode='syncCached'`로 상태만 바꾸고 캐시/정적 타임라인은 그대로 보여 준다. (JS가 `document.getElementById('syncStatusText')`를 null-안전하게 조회하지만 현재 마크업에 그 요소는 없다 — 새로 넣는다면 이 id를 쓴다.)
   - 수동 새로고침은 `#menuRefresh` → 강제 동기화(`true`, 성공 시 `playChime()` + 토스트).
6. `PwaSplash.tsx`: 680ms가 지나면 `#pwaSplash`에 `.is-hidden` → 380ms 뒤 DOM에서 제거(2800ms 폴백 타이머).

### 3.2 렌더링 규칙(수치)

| 항목 | 값 | 코드 위치/이름 |
|---|---|---|
| 학습 / Task 페이지당 | 5건 (`EXTRA_PAGE_SIZE`) | `src/components/ExtraLists.tsx` |
| 시계열 페이지당 | 10건 (`TL_PAGE_SIZE`) | `src/components/TimelineSection.tsx` |
| GitHub 라이브 TTL | 600,000 ms (`GH_TTL_MS = 10 * 60 * 1000`) | `src/App.tsx` |
| 데이터 캐시 키 | `pickle-dash:data-cache-v1` | `src/hooks/useDashboardData.ts`(1순위, Firebase 봉투) |
| 스냅샷 키 | `pickle-dash:snapshot-v1` | `src/hooks/useDashboardData.ts`(레거시 미러) |
| GitHub 라이브 키 | `pickle-dash:gh-live-v1` | `src/App.tsx` |
| 언어 | `ko`(기본) / `en` — 모든 라벨은 `I18N` 사전의 `ko`/`en` | `src/hooks/useRtdbI18n.ts`(`lang` · `setLang` · `t` · `pick`) |
| 인식표 키 복사 형식 | `[PKL:{TYPE}:{id}] {제목}` — TYPE ∈ `PRJ` `LRN` `TSK` `TL` `CMT` | `src/hooks/useKeyCopy.ts` · `src/components/shared.ts` |
| 좋아요 | 프로젝트 카드에는 좋아요 버튼이 없다 — 상세 시트 `#detailLikeBtn`(🤍/❤️)으로 토글하고 `#sumFltLiked` 필터로 본다. 시계열 항목은 동적 `.btn-like-mini`(🤍/❤️), 필터 `#fltLiked`. `Set` → JSON 배열로 저장 | `src/App.tsx` · `DetailSheet.tsx` · `TimelineSection.tsx` |
| 검색 | `#btnToggleSearch` → `#searchWrap` 열림, `#searchInput` 입력 시 프로젝트·학습·Task·타임라인을 즉시 필터(대소문자 무시 부분일치) | `src/App.tsx` · `src/components/shared.ts`(`matchesQuery`) |
| 비공개 카드 | `visibility === 'private'` → 클래스 `proj-card is-private`(빨강 1.5px 테두리) + `.proj-lock`(`🔒`, `title`/`aria-label`: `비공개 저장소`/`Private repository`). 공개 목록·GitHub `Git` 버튼은 숨김 | `src/components/ProjectsSection.tsx` · `DetailSheet.tsx` |
| 프로젝트 상태 점 | `status === 'active'` → `.status-dot`, 그 외 → `.status-dot.stable` | `src/components/ProjectsSection.tsx` |
| 상세 시트 지연 렌더 | 핵심 구현은 상위 3개만 표시, `#btnMoreHighlights`로 펼침 | `src/components/DetailSheet.tsx` |
| 캘린더/주간 통계 | `#btnToggleInsights` 펼침 시에만 렌더(지연) | `src/components/CalendarChart.tsx`, `WeeklyChart.tsx` |
| 학습/Task 목록 | `#btnToggleExtra` 펼침 또는 검색 중일 때만 렌더 | `src/components/ExtraLists.tsx` |
| 테마 | `<html data-theme="light|dark">`, 기본은 화이트(속성 없음/light). `#menuTheme`이 라벨 갱신 | `src/hooks/useTheme.ts` |
| 언어 저장 | `#btnKo`/`#btnEn` → `pickle-dash:lang-v1` | `src/hooks/useRtdbI18n.ts` |

### 3.3 DOM 인벤토리 (ID 전체 · 주요 클래스)

**공통 / 상단**

| ID | 역할 |
|---|---|
| `pwaSplash` | 앱 내 2단 스플래시 오버레이(680ms 뒤 `.is-hidden`) |
| `brandTitle` | 상단 좌측 타이틀 |
| `btnToggleSearch` | 🔍 검색 열기/닫기 |
| `shareBtn` | 원형 공유 버튼(링크 복사) |
| `btnMore` | `···` 더보기 시트 열기 |
| `tabSummary` / `tabTimeline` | `요약` / `시계열` 탭 (`role="tablist"`, `.tab-bar`) |
| `searchWrap` / `searchInput` / `btnClearSearch` | 검색 바 |
| `pickleToast` | 하단 유리 토스트 — `assets/pickle-toast.js`가 `body`에 동적 생성 (`role="status" aria-live="polite"`, 상태 클래스 `.pk-toast-{type}`). 이전 `#shareToast` 요소·CSS는 제거 |

**요약 탭 (`#viewSummary`)**

| ID | 역할 |
|---|---|
| `heroCard` | `.hero-card` — KPI 알약 3개 묶음 |
| `kpiDays` / `kpiDaysLabel` | `D+N` 여정 일수 / 라벨 |
| `kpiProjects` / `kpiProjectsLabel` | 프로젝트 수(`projects.length`) / 라벨 `프로젝트` |
| `kpiCommits` / `kpiCommitsLabel` | `projects[].commitsCount` 합계 / 라벨 |
| `secProjectsTitle` | `프로젝트` 섹션 제목 |
| `sumFltLiked` | 프로젝트 좋아요 필터 칩(`❤️ N`) |
| `projectList` | 프로젝트 카드 목록. 카드 클래스 `.proj-card`(비공개 `.is-private`), 내부 `.proj-top` `.proj-name` `.status-dot` `.proj-lock` `.proj-summary` `.btn-proj-copy` `.proj-link-hint`, 빈 목록 `.empty-msg` |
| `btnToggleInsights` / `toggleInsightsLabel` / `toggleInsightsMeta` | `▶ 일정 · 주간 통계` 접힘 버튼(`.collapse-btn`, `aria-expanded`) |
| `insightsWrap` | 펼침 본문 (기본 `.hidden`) |
| `calCard` / `calCardTitle` / `calSyncMeta` / `calEventList` | 🗓 Apple 캘린더 일정 카드(`.viz-card`), `calSyncMeta`는 `meta.calendarSyncedAt` 표시 |
| `weeklyChartCard` / `weeklyChartTitle` / `weeklyChartMeta` / `weeklyChartWrap` | 📊 주간 학습 통계(7일 SVG 막대, 그라데이션 `#wkBarGrad`) |
| `btnToggleExtra` / `toggleExtraLabel` / `toggleExtraCount` | `▶ 학습 · Task` 접힘 버튼 |
| `extraSummaryWrap` | 펼침 본문 |
| `secLearningHead` / `secLearningTitle` / `secLearningCount` | `지식 · 학습 내역` 헤더 |
| `learningFilterRow` / `lFltAll` / `lFltBible` / `lFltLang` | 학습 필터 (`all` / `bible` / `lang`, `data-lcat`) |
| `learningList` / `learnPager` / `btnLearnPrev` / `learnPageInfo` / `btnLearnNext` | 학습 목록·페이지네이션 (`.pager-row`, `.pager-btn`, `.pager-info`) |
| `secTaskHead` / `secTaskTitle` / `secTaskCount` | `진행 Task` 헤더 |
| `taskFilterRow` / `tFltAll` / `tFltProg` / `tFltDone` | Task 필터 (`data-tstat="all|in_progress|done"`) |
| `taskList` / `taskPager` / `btnTaskPrev` / `taskPageInfo` / `btnTaskNext` | Task 목록·페이지네이션 |

**시계열 탭 (`#viewTimeline`)**

| ID | 역할 |
|---|---|
| `filterRow` / `fltAll` / `fltProject` / `fltLearning` / `fltCommit` / `fltLiked` | 필터 칩 (`data-cat="all|project|learning|commit|liked"`) |
| `timelineWrap` | 타임라인 목록(`.tl-wrap`) |
| `tlPager` / `btnTlPrev` / `tlPageInfo` / `btnTlNext` | 10건 페이지네이션 |

**상세 시트 (`#detailOverlay`, `.overlay` > `.sheet` `role="dialog"`)**

`detailTitle` · `btnDetailClose` · `detailSummary` · `detailVizSec` · `detailVizLabel` · `detailGoalBox`(`.goal-box`) · `detailGoalName` · `detailGoalStat` · `detailGoalFill`(`.goal-track` > `.goal-fill`, width %) · `detailCommitChart`(`.chart-svg-wrap`, 7일 SVG) · `detailHighLabel` · `detailHighList`(`.sheet-ul`) · `btnMoreHighlights` · `detailNextLabel` · `detailNextList` · `detailOpenBtn`(`.btn-primary`) · `detailGitLink`(`.btn-key-pill.detail-git-link`, 비공개면 `hidden`) · `detailLikeBtn` · `detailCopyKeyBtn` · `.detail-footer`.

**더보기 시트 (`#moreOverlay`, `.overlay` > `.sheet` `role="dialog"`)**

`moreTitle` · `btnMoreClose` · `moreCtrlLabel` · `moreFsValue`(현재 글자 크기 `· +N` · `--accent`) · `btnKo` / `btnEn` · `menuFontSelect` · `menuFontLabel` · `menuFontCurrent` · `.more-font-slot`(PickleFontSize 마운트 지점) · `menuTheme` · `menuShare` · `menuPwaInstall`(`data-testid="more-pwa-install"`) · `menuRefresh` · `menuExport` · `menuClearCache` · (맨 아래 계정 블록) `acctBlock` · `acctLoginBtn` · `acctUserRow` · `acctEmail` · `acctAdminBadge` · `acctLogoutBtn` (`.menu-btn`).

**Auth 시트 (`#authOverlay`, `.overlay` > `.sheet.auth-sheet` `role="dialog"`)**

`authTitle` · `btnAuthClose` · `authSeg` · `authTabLogin` / `authTabSignup` · `authMainView` · `authGoogleBtn`(+`authGoogleLabel`) · `authOrLabel` · `authForm` · `authEmail` · `authPw` · `authMsg` · `authSubmitBtn` · `authForgotBtn` · `authResendBtn` · `authResetView` · `authResetDesc` · `authResetForm` · `authResetEmail` · `authResetMsg` · `authResetSubmitBtn` · `authBackLoginBtn`.

**React 부트스트랩 (`src/main.tsx` · `src/App.tsx`)**

- `src/main.tsx`가 `createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>)`를 실행하고 스타일을 `dashboard.css → font-size.css → prj-btn.css → font-select.css → pwa-install.css → styles.css` 순으로 import 한다.
- `App.tsx`가 9종 훅(`useTheme` · `useRtdbI18n` · `useAuth` · `useDashboardData` · `useKeyCopy` · `useFontSelect` · `useFontSize` · `usePrjBtnStyle` · `usePwaInstall`)과 16개 컴포넌트를 조합한다. `PwaInstallSheet`는 더보기 `📲 앱 설치 안내`(`#menuPwaInstall`)에서 여는 홈 화면 추가 안내 시트(`#pwaInstallBackdrop`, PR #25)다. `PwaSplash.tsx`가 `#pwaSplash` 2단 스플래시(680ms → `.is-hidden` 380ms → 제거 · 2800ms 폴백)를 담당한다.
- `useFontSize`(`.more-font-slot` · compact · `storageKey: 'pickle-dash:font-size-step'` · `exclude: ['.top-bar', '.tab-bar', '.btn-key-mini', '.btn-like-mini']`), `usePrjBtnStyle`(`selector: 'button:not(.pwa-close):not(.pwa-tab):not(.pwa-native-btn):not(.pwa-copy-btn), .btn-primary, .detail-git-link'` · `primarySelector: '.btn-primary'` · `iconSelector: '.btn-like-mini, .btn-key-mini, .btn-close, .search-clear, .btn-more, .btn-share'`), `useFontSelect`(`button: '#menuFontSelect'` · `storageKey: 'pickle-dash:font-v1'` · `defaultFontId: 'gaegu'` · `cssVar: '--app-font'`)가 라이브 공통 스크립트와 같은 옵션·저장 키를 쓴다.
- 루트 `assets/*.js`(font-select.js · font-size-toggle.js · prj-btn-style.js 등)는 다른 프로젝트가 복사해 가는 원본으로 남아 있다 — 대시보드 런타임은 더 이상 이 스크립트 태그를 싣지 않는다(`firebase-auth.js` 만 `useAuth` 가 gstatic SDK 모듈과 함께 `public/assets/` 경로로 동적으로 불러온다).
- 인증 초기화: `useAuth` → `window.DashFirebaseAuth.init({ onAuthChange })` (상태 변화 시 계정 블록·`authUser` 갱신, Google 리디렉션 복귀 결과 토스트).

### 3.4 PWA·캐시 전략 (자동 스탬프 Service Worker)

- **📲 앱 설치 안내(`PwaInstallSheet` · `usePwaInstall` · PR #25)**: 더보기 `#menuPwaInstall` → `#pwaInstallBackdrop`(`.pwa-backdrop` > `.pwa-sheet`, `data-testid="pwa-install-sheet"`). `🍎 iOS`↔`🤖 Android` 탭 · `🔗 현재 주소 복사` · `beforeinstallprompt` 원클릭 설치 · standalone 배지 · Esc/배경 클릭 닫기. 스타일은 `src/styles/pwa-install.css`. UI 문구는 `pwa*` i18n 키(ko/en)와 컴포넌트 내장 ko/en/ja 폴백.
- **서비스 워커(자동 스탬프 · PR #30)**: `public/sw.js` → `dist/sw.js`. `const CACHE_NAME = 'dashboard-sw-dev';` 는 개발/미빌드용 기본값이고, `vite.config.ts` 의 `sw-cache-version` 플러그인이 빌드(`closeBundle`) 때 `dist/sw.js` 한 줄을 **`dashboard-sw-{YYYYMMDD-HHmmss}-{shortSha}`**(UTC 빌드 시각 + `git rev-parse --short HEAD`, 실패 시 `local`)로 자동 치환한다 — **수동 버전 범프 불필요**(CI `ci-vite.yml` 정규식 검증, 치환 대상이 없으면 빌드 에러). `src/main.tsx` 가 프로덕션 빌드에서만 페이지 `load` 후 `${import.meta.env.BASE_URL}sw.js`(`scope: import.meta.env.BASE_URL` · `updateViaCache: 'none'`)로 등록한다(개발 서버 HMR 에서는 미등록).
  - **install**: 앱 셸 최소 프리캐시(`./`, `./index.html`, `./manifest.webmanifest`, 아이콘 4종, `./data/dashboard.json`, `./data/pickle-prjs-dash-board_i18n.json`) + `index.html` 에서 찾은 Vite 해시 번들(`/assets/index-<hash>.js|css`) — 전부 `Promise.allSettled` 라 실패해도 설치가 깨지지 않는다 + `self.skipWaiting()`.
  - **activate**: `k !== CACHE_NAME && k.startsWith('dashboard-sw-')` 인 이전 `dashboard-sw-*` 캐시만 삭제 + `self.clients.claim()`. **같은 `github.io` 오리진의 다른 앱 캐시(`tld-*` · `daily-express-sw-*`)는 절대 삭제하지 않는다.**
  - **fetch**: GET · same-origin 만 처리. `sw.js` · `/api/` · 외부 요청(Firebase SDK gstatic · Firestore · RTDB · Storage · `api.github.com` · 웹폰트)은 가로채지도 캐싱하지도 않고 그대로 통과(캐시 오염 방지). `data/dashboard.json` · `data/pickle-prjs-dash-board_i18n.json` · HTML 네비게이션(`request.mode === 'navigate'`)은 **Network-First**(실패 시 캐시 폴백, HTML 은 캐시된 앱 셸). 그 밖의 정적 JS/CSS/이미지/폰트(`assets/` 등)는 **Cache-First** — 캐시에 없으면 네트워크 후 저장, 해시 없는 `public/assets/*.js`·`*.css` 는 캐시를 돌려주며 백그라운드 갱신. 새 정적 자산을 추가하면 `public/sw.js` `CORE_ASSETS` 에도 넣는다.
  - 데이터 캐시는 SW 와 별개로 3단계다: ① `localStorage['pickle-dash:data-cache-v1']` 즉시 렌더 → ② Firestore `dashboard/current` (metaKey 비교, 1회 읽기) → ③ 실패/미적재 시 `data/dashboard.json` 정적 폴백. Firestore SDK(gstatic `firebase-app.js`·`firebase-firestore.js` 11.10.0)는 필요할 때만 동적 import하며, 실패는 콘솔 에러 없이 `DashFirebaseData.summary().status`로만 남긴다.
- `manifest.webmanifest`: `start_url: "./"`, `display: "standalone"`, `theme_color: "#0b8f7a"`, `background_color: "#f6f8f7"`, 아이콘 `icon-192.png`, `icon-512.png`.
- iOS 네이티브 스플래시: `<link rel="apple-touch-startup-image">` 12개 = 해상도 6종(1125×2436, 1170×2532, 1179×2556, 1206×2622, 1290×2796, 1320×2868) × light/dark. `assets/splash/splash-{light|dark}-{W}x{H}.png`.
- 앱 내 스플래시: `src/components/PwaSplash.tsx` 의 `#pwaSplash` 오버레이 (680ms 최소 노출 → `.is-hidden` 380ms → DOM 제거 · 2800ms 폴백).
- **🧹 로컬 캐시 초기화(`#menuClearCache`)**: `pickle-dash:data-cache-v1`·`pickle-dash:snapshot-v1`·`pickle-dash:gh-live-v1` **세 키만** `removeItem` → `#moreOverlay` 닫기 → Cache Storage 의 **`dashboard-sw-*` 캐시만** 삭제(다른 앱의 `tld-*`·`daily-express-sw-*` 캐시는 보존) → 이 앱 스코프(`BASE_URL`)의 SW 등록만 해제 → `?_cb=<timestamp>` 로 캐시를 우회해 `location.replace`. 테마·언어·좋아요·글씨체·글자 크기는 **지우지 않는다**(사용자 설정 보존).
- `#menuExport`는 현재 메모리의 `dashData`를 `pickle-dashboard-snapshot.json`으로 내려받는다(브라우저 다운로드 · `App.tsx`).
- OG/Twitter: `og:image`·`twitter:image` = `https://githubjoshuapark.github.io/pickle-prjs-dash-board/assets/og-thumbnail.png` (1200×630), `og:url` = 라이브 URL.

### 3.5 인증(Auth) · `user_profile/{uid}` · `PickleToast` (2026-12-19)

**모듈**: `assets/firebase-auth.js` (`window.DashFirebaseAuth`). SDK 11.10.0 gstatic CDN 동적 import(`firebase-app.js` · `firebase-auth.js` · `firebase-firestore.js`), `FIREBASE_CONFIG`는 `DashFirebaseData.FIREBASE_CONFIG` 재사용(단독 사용 시 같은 공개 설정 폴백). 오류는 콘솔 에러 없이 반환값 `code`와 `summary()`로만 남긴다.

| API | 동작 | 반환 |
|---|---|---|
| `init({onAuthChange})` | SDK 준비 · `onAuthStateChanged` 구독 · Google 리디렉션 복귀(`getRedirectResult`) 처리. reject 하지 않음 | `Promise<{ready,status,user,redirectOutcome}>` |
| `signUpWithEmail(email,pw)` | `createUserWithEmailAndPassword` → `user_profile/{uid}` 생성(`isEmailVerified:false, joinedDt, roles, email, updatedAt`) → `sendEmailVerification` → 즉시 `signOut` | `{ok:true,status:'signed_up'}` / `{ok:false,status:'mail_failed'}` / `{ok:false,status:'error',code}` |
| `signInWithEmail(email,pw)` | `signInWithEmailAndPassword` → `!user.emailVerified`면 즉시 `signOut` + `{ok:false,status:'unverified',code:'auth/email-not-verified'}` / 인증 완료면 `user_profile/{uid}`에 `isEmailVerified:true, latestLoginDt, updatedAt` 기록(없으면 `joinedDt`·`roles` 포함 생성) | `{ok:true,status:'signed_in'}` / `unverified` / `error` |
| `resendVerification(email,pw)` | 저장된 자격으로 재로그인 → 미인증이면 `sendEmailVerification` 후 `signOut` / 그사이 인증됐으면 로그인 완료 | `{ok:true,status:'resent'}` / `signed_in` / `error` |
| `signInWithGoogle()` | `signInWithPopup(GoogleAuthProvider)` — **로그인·회원가입 탭 어느 쪽이든 성공 즉시 로그인 완료**(세션 유지 · 인증 메일 없음 · `status:'signed_in'`). `user_profile/{uid}`는 없으면 `{isEmailVerified:true, joinedDt, latestLoginDt, roles, email, updatedAt}` 생성, 있으면 `isEmailVerified:true, latestLoginDt, updatedAt` 기록(기존 `joinedDt`·`roles` 보존). 팝업 차단(`auth/popup-blocked` 등)이면 `signInWithRedirect` 폴백(`status:'redirecting'`), 사용자 닫기는 `status:'cancelled'`. Chrome 에서 팝업이 `accounts.google.com`(COOP)으로 넘어가면 SDK 의 `popup.closed` 확인이 막혀 Promise 가 끝나지 않으므로 **메인 창 포커스 복귀 + 4초 유예 / 150초 상한**으로 `cancelled` 처리(`signInWithPopupGuarded`). 뒤늦게 도착한 오래된 `onAuthStateChanged` 이벤트는 SDK 의 실제 `currentUser` 기준으로 정리한다 | `signed_in` / `redirecting` / `cancelled` / `error` |
| `sendPasswordReset(email)` | `sendPasswordResetEmail` (continue URL은 승인된 도메인 github.i·localhost만) | `{ok:true,status:'reset_sent'}` |
| `signOut()` · `onAuthChange(cb)` · `getCurrentUser()` · `summary()` · `rolesFromClaims(claims)` | 로그아웃 · 상태 구독 · 현재 검증 완료 사용자 `{uid,email,displayName,photoURL,emailVerified,roles,isAdmin,profileStatus}` · `{status,ready,lastCode,profileStatus,signedIn,email,roles}` | — |

**`user_profile/{uid}` 문서 모양** (Firestore `joshua-24f46`)

| 시점 | 쓰기 |
|---|---|
| 이메일 회원가입 | `{ isEmailVerified:false, joinedDt:serverTimestamp, roles:['user'] \| ['user','admin'], email, updatedAt:serverTimestamp }` — 이미 문서가 있으면 기존 `joinedDt`·`roles` 보존 |
| Google 로그인(최초 = 프로필 없음) | `{ isEmailVerified:true, joinedDt:serverTimestamp, latestLoginDt:serverTimestamp, roles, email, updatedAt:serverTimestamp }` 생성 — 세션 유지, 인증 메일 없음 |
| 이메일 로그인(`emailVerified === true`) · Google 재로그인 | 기존 문서 `updateDoc({isEmailVerified:true, latestLoginDt, updatedAt})` / 문서가 없으면 `{isEmailVerified:true, joinedDt, latestLoginDt, roles, email, updatedAt}` 생성 |
| `roles` | ID 토큰 Custom Claim `admin === true`면 `['user','admin']`, 아니면 `['user']` — 로그인 시 `await user.getIdTokenResult()` 의 `claims.admin` 으로 결정한다(`DashFirebaseAuth.rolesFromClaims`, 이메일 비교 없음) |

- **세션 규칙**: 미인증(`!user.emailVerified`) 세션은 유지하지 않는다(로그인·가입 직후 `signOut`). `onAuthStateChanged`도 미인증 사용자면 즉시 `signOut`하고 로그아웃 상태로 확정.
- **프로필 쓰기 실패**(규칙 미게시 등)는 로그인·가입을 막지 않고 `profileStatus`에 코드(`permission-denied` 등)만 기록한다.
- **UI 흐름**: 회원가입 성공(이메일) → 로그인 탭 전환 + 토스트 `인증 메일을 보냈어요. 메일 확인 후 로그인해 주세요`  / Google 로그인 성공(로그인·회원가입 탭 모두) → 즉시 로그인 완료 · 시트 닫힘 · `로그인했어요`(success) / 미인증 로그인 → `PickleToast.show('이메일 인증 필요', {type:'warning'})` + `인증 메일 다시 보내기` 링크 / 로그인 성공 → 시트 닫힘 + `로그인했어요`(success). 로그아웃 → `로그아웃했어요`(info).
- **Google 팝업 검증 메모**: 라이브(github.io)에서 실 gstatic SDK 로 Google 버튼을 누르면 팝업이 `https://joshua-24f46.firebaseapp.com/__/auth/handler` 를 거쳐 `https://accounts.google.com/v3/signin/identifier?...` Google 계정 화면까지 정상으로 열린다(추가 API 키/콘솔 설정 불필요). 로컬 `127.0.0.1`·`localhost` 는 승인 도메인·API 키 허용 밖이라 실 SDK 팝업이 `auth/permission-denied-on-the-service` 로 실패하므로, 흐름 검증은 gstatic 모듈을 가짜 ESM 으로 대체해 수행한다. 팝업이 Google 계정 화면으로 넘어간 동안 Chrome 이 `Cross-Origin-Opener-Policy policy would block the window.closed call.` 를 SDK(`firebase-auth.js`)에서 한 줄 콘솔에 남긴다(SDK 내부 `popup.closed` 확인 — 동작에는 영향 없고 닫힘은 `signInWithPopupGuarded` 가 처리).
- **Firestore 보안 규칙(2026-12-19 일원화)**: 정본 `firebase/firestore.rules` · `scripts/firebase_firestore_rules.py --deploy --yes` 로 배포. `user_profile/{uid}` 단일 통합 블록(본인만 읽기 · `isAuthShape` 로 본인·`email`·`roles` 위조 금지 · 공개 읽기 금지, 예전 ThreeLinesDiary PIN 프로필 블록 제거) · `essays/{essayId}`(공개 읽기 + 🔒 비공개는 로그인한 `authorUid` 본인만 · create/update/delete 작성자 본인만) · `essays/{essayId}/comments/{commentId}`(공개 글에서만 읽기·작성 · 5필드 고정 · 수정 작성자 본인 · 삭제 댓글 작성자 또는 원글 작성자) · 《DailyMusicPlayer》 `tracks/{trackId}`(2026-12-27 PR #52 — `visibility != 'private'` 공개 읽기 또는 로그인한 `authorUid` 본인 · create/update/delete `authorUid == auth.uid`만, `authorUid` 변조 금지 · `title` 1~120자 · `visibility` `public|private` · `mediaType` `audio|video` · 선택 `memo` 문자열 ≤2000자 · 선택 `durationSec` 숫자 0~86400) · `tracks/{trackId}/comments/{commentId}`(공개 트랙에서만 읽기·작성 · essays 댓글과 동일한 5필드 `authorUid`·`author`·`body`·`createdAt`·`updatedAt` · `author` 1~30자 · `body` 1~1,000자 · 수정 댓글 작성자 본인 · 삭제 댓글 작성자 또는 원곡 작성자) · 《세 줄 일기》 Personal BSC `pbsc/{uid}`(2026-12-28 HQ PR #58 — 로그인한 본인(`request.auth.uid == uid`)만 읽기·쓰기, 타 사용자·비로그인 전면 차단 · 하위 `templates/{templateId}` · `containers/{periodKey}` · `containers/{periodKey}/objectives/{objectiveId}` · `reviews/{reviewKey}` 5개 경로만 명시 허용하고 알 수 없는 서브컬렉션은 기본 deny · 루트 `schemaVersion` int, 선택 `title` ≤120 · `themeLine` ≤300 · `reflection` ≤2000 · `linkedBucketIds` list ≤50 등 타입·크기 가드) · `expressions`·`dashboard` 읽기 전용. 스니펫은 `README.md` §5 참고. 규칙 미반영 시에도 앱은 정상 동작(프로필 저장만 `permission-denied`).

**`InAppBrowserGuard` (`assets/inapp-browser-guard.js`, `window.InAppBrowserGuard`, 2026-12-19)**

- 프로젝트 ID·DOM 에 묶이지 않은 범용 공통 모듈(§5.4 카탈로그). `detect(ua?)` → `{isInApp, app, os, ua}`(KAKAOTALK · NAVER · Instagram · FBAN/FBAV · Line · Android `wv` WebView · iOS `KAKAOTALK`/`NAVER`/`Instagram`/`FBAN`/`Line`), `isInApp()` · `os()` · `app()` · `path()`(YouTube → `'youtube'`, 그 외 OS)·`buildExternalUrl(url, ua?)`(Android KakaoTalk `kakaotalk://web/openExternal?url=…`, 그 외 Android `intent://<host+path+query>#Intent;scheme=https;package=com.android.chrome;end`, iOS/일반 `''`) · `openExternal(url)` · `copyUrl(url, onToast?)` · `renderBanner(container, opts?)`(멱등 · `.inapp-guard` 를 컨테이너의 `.sheet-head`/`.fs-head` 뒤에 삽입, Android `🌐 외부 브라우저로 열기`+`🔗 링크 복사`, iOS `🔗 링크 복사` + `우측 하단 ··· → Safari로 열기` 힌트) · `getBanner(container)` · `removeBanner(container)` · `COPY_OK_MSG`/`COPY_FAIL_MSG`. CSS 자동 주입(`#inapp-browser-guard-css`).
- 대시보드 연동: `openAuthSheet()` 가 인앱일 때 `InAppBrowserGuard.renderBanner(#authOverlay .auth-sheet, {url: location.href, …(En 문구)})`, `handleGoogleAuth()` 는 인앱이면 `signInWithGoogle()` 을 부르지 않고 배너로 스크롤 + 경고 토스트(`인앱 브라우저에서는 Google 로그인이 막혀요 — 외부 브라우저로 열거나 이메일·비밀번호로 로그인해 주세요`) 후 반환한다. 평소 읽기 화면에는 배너를 띄우지 않는다. 액션 버튼 행 `.inapp-guard-actions`(`🌐 외부 브라우저로 열기` · `🔗 링크 복사`)는 `justify-content: center` 가운데 정렬(2026-12-19 · ThreeLinesDiary 와 동일 MD5).

**`PickleToast` (`assets/pickle-toast.js`, `window.PickleToast`)**

- `PickleToast.show(message, {type:'info'|'success'|'warning'|'error', duration:2600})` · `PickleToast.info/success/warning/error(message, opts)` · `PickleToast.hide()`.
- DOM `body > #pickleToast.pk-toast.pk-toast-{type}[role=status][aria-live=polite]`(자동 생성) · CSS 자동 주입(`#pickle-toast-css`) · 상태별 SVG 아이콘 · `backdrop-filter: blur(18px) saturate(185%)` 유리 · 라이트/다크(`html[data-theme="dark"]` + `prefers-color-scheme`) · 하단 `calc(24px + env(safe-area-inset-bottom))` · `z-index: 10020` · `font-family: inherit`(`--app-font` 상속).
- 대시보드의 기존 토스트 호출은 내부 `showToast(msg, opts)` → `PickleToast.show`로 통합되어 있고, 기본 `type`은 `info`.

---

### 3.6 UI i18n (JSON 정본 · localStorage 캐시 · Firebase RTDB `/i18n` · 2026-12-19)

- **정본**: `data/pickle-prjs-dash-board_i18n.json` (`projectId` `pickle-prjs-dash-board` · `version` 2 · `defaultLang` `ko` · `langs` `["ko","en"]` · `strings.ko`/`strings.en` 116키). 스키마는 3개 프로젝트 공통: `{projectId, version, updatedAt, defaultLang, langs, strings}`.
- **런타임**: `src/hooks/useRtdbI18n.ts`가 `projectId: 'pickle-prjs-dash-board'`로 로드한다. ① `localStorage['pickle-prjs-dash-board_i18n_v1']` 동기 로드(0ms) → ② 백그라운드에서 RTDB `/i18n/pickle-prjs-dash-board/version.json` 조회, 캐시 버전과 다르면 `/i18n/pickle-prjs-dash-board.json` 전체를 받아 캐시 갱신 + 재렌더 → ③ RTDB 실패·미적재 시 `${BASE_URL}data/pickle-prjs-dash-board_i18n.json`(`public/data/` 사본) 정적 fetch → ④ `import bundledI18n from '../../data/pickle-prjs-dash-board_i18n.json'` 빌드 번들 사본. 별도 `I18N_BUILTIN` 내장 문자열은 없다(정본 JSON 을 고치고 `npm run build` 하면 번들에 반영).
- **용어**: `t('key')`는 `I18N[lang][key]`를 읽는다. 중첩 객체는 두지 않는다(`statusMap`/`taskIcon` → `statusActive`·`statusStable`·`taskIconDone`·`taskIconInProgress`·`taskIconPending` 로 평탄화).
- **UI i18n 후속 절차 (필수 — UI 문구 추가·수정 시)**:
  1. `data/pickle-prjs-dash-board_i18n.json`에 키 추가·수정(`strings.ko`·`strings.en` 모두, 빈 값 금지, `{placeholder}` 이름 언어 간 동일).
  2. `src/**/*.{ts,tsx}`(또는 `index.html`)에서 `t('key')`로 참조한다.
  3. `python3 scripts/sync_rtdb_i18n.py --project pickle-prjs-dash-board --bump --deploy --verify` — 내용이 바뀌었으면 `version` +1·`updatedAt`(KST) 자동 갱신 → RTDB `/i18n/pickle-prjs-dash-board` PUT → 공개 GET HTTP 200·version·본문 일치 확인(Dashboard 는 `embed_html` 이 없어 `--embed` 는 건너뜀). 이어서 `data/pickle-prjs-dash-board_i18n.json` 을 `public/data/` 에 같은 내용으로 맞추고 `npm run build` 로 번들·`dist/data` 를 재생성한다.
  4. `python3 scripts/validate_i18n.py --all` (또는 `--project pickle-prjs-dash-board`) → `[PASS]`(exit 0): 스키마 · 언어 간 키 누락/추가 · 빈 값 · `{placeholder}` 불일치 · `t('key')` 미등록 참조(Dashboard 는 `builtin skip`).
  5. 배포 후 390×844 라이브 검증에서 `localStorage['pickle-prjs-dash-board_i18n_v1']` 기록·RTDB `version.json` HTTP 200을 확인한다.
- **보안**: RTDB `/i18n`은 공개 읽기 전용(`.read: true`·`.write: false`·`.validate: "false"` — 상위 루트 임시 `.write` 캐스케이드를 막기 위해 `.validate: "false"`가 필요). 규칙 변경은 `scripts/firebase_rtdb_rules.py --deploy --yes` 로만. 인증 키(`joshua-24f46-adminsdk.json`)·토큰은 저장소에 절대 넣지 않는다(`GOOGLE_APPLICATION_CREDENTIALS` → `~/.config/firebase/joshua-24f46-adminsdk.json`).

---

## 4. 데이터 스키마 — `data/dashboard.json`

최상위는 객체 하나. `version`(number, 현재 `1`) + 아래 6개 데이터 섹션. **모든 문자열은 UTF-8, 백틱 금지.** 언어별 값은 `{"ko": "...", "en": "..."}` 형태다.

```json
{
  "version": 1,
  "meta": { },
  "projects": [ ],
  "learning": [ ],
  "tasks": [ ],
  "timeline": [ ],
  "calendarEvents": [ ],
  "weeklyLearning": [ ]
}
```

### 4.1 `meta` (object)

| 필드 | 타입 | 설명 / 허용 값 |
|---|---|---|
| `owner` | string | 표시 이름(`"Joshua"`) |
| `githubUser` | string | 라이브 커밋을 조회할 GitHub 계정(`"GithubJoshuaPark"`) |
| `joinedAt` | string `YYYY-MM-DD` | 여정 시작일. `D+N` 계산 기준(`calcDaysTogether`) |
| `updatedAt` | string `YYYY-MM-DD` | 데이터 마지막 갱신일 |
| `mission.ko` / `mission.en` | string | 대시보드 미션 문장 |
| `calendarSyncedAt` | string ISO-8601(+09:00) | Apple 캘린더에서 일정을 마지막으로 옮긴 시각. `#calSyncMeta`에 표시 |

### 4.2 `projects[]` (object[] · 배열 순서가 카드 순서)

| 필드 | 필수 | 타입 | 설명 / 허용 리터럴 |
|---|---|---|---|
| `id` | O | string | 슬러그. 다른 섹션의 `projectId`가 참조. 예: `"pickle-prjs-dash-board"`, `"daily-english-express"`, `"joshua-run"`, `"daily-bible-touch-60"`, `"three-lines-diary"` |
| `repo` | O | string | GitHub 저장소 이름(대소문자 그대로). 예: `DailyEnglishExpress` |
| `liveUrl` | O | string URL | 공개 페이지(또는 Firebase URL). 상세 시트 `공개 페이지 열기` |
| `status` | O | string | 현재 전부 `"active"`. `"active"`면 `.status-dot`, 그 외 `"stable"` 등은 `.status-dot.stable` |
| `visibility` | 권장 | string | **`"public"` \| `"private"`**. 생략 시 `public`으로 간주. `"private"`이면 카드 빨강 테두리 + 🔒 + Git 버튼 숨김 (현재 `daily-bible-touch-60`만 private) |
| `createdAt` / `updatedAt` | O | `YYYY-MM-DD` | 프로젝트 생성일 / 상태 갱신일 |
| `commitsCount` | O | number(int) | GitHub `main` 실제 커밋 수와 맞춘다(배포 때마다 재확인) |
| `title.ko` / `title.en` | O | string | 카드 제목 |
| `summary.ko` / `summary.en` | O | string | 1줄 요약. **명사형 토큰화 대상**(≤55자) |
| `highlights.ko[]` / `highlights.en[]` | O | string[] | 상세 시트 핵심 구현 목록(첫 3개만 보이고 나머지는 더보기) |
| `nextUpgrades.ko[]` / `nextUpgrades.en[]` | O | string[] | 다음 고도화 포인트 |
| `lastUpdated` | O | `YYYY-MM-DD` | 프로젝트 자체의 마지막 변경일 |
| `tags` | O | string[] | 자유 태그 |
| `commitSeries` | 권장 | `{date:"MM-DD", count:number}[]` | 상세 시트 7일 커밋 막대 |
| `goalProgress` | 선택 | object | `{ "label": {"ko","en"}, "current": number, "target": number, "unit": {"ko","en"} }`. 있으면 상세 시트 목표 진척 바 표시 |

예 (발췌):
```json
{
  "id": "joshua-run",
  "repo": "JoshuaRun",
  "liveUrl": "https://githubjoshuapark.github.io/JoshuaRun/",
  "status": "active",
  "visibility": "public",
  "createdAt": "2026-12-11",
  "updatedAt": "2026-12-18",
  "commitsCount": 23,
  "title": { "ko": "Joshua Run", "en": "Joshua Run" },
  "summary": { "ko": "얼굴 커스텀 엔드리스 러너 · 2D↔3D Z축 레이싱", "en": "Face-custom endless runner · 2D↔3D Z-axis racing" },
  "highlights": { "ko": ["..."], "en": ["..."] },
  "nextUpgrades": { "ko": ["..."], "en": ["..."] },
  "lastUpdated": "2026-12-18",
  "tags": ["joshua-run", "JoshuaRun", "4.0", "Z-Run"],
  "commitSeries": [{ "date": "12-18", "count": 19 }],
  "goalProgress": { "label": { "ko": "모바일 러너 완성도", "en": "Mobile runner polish" }, "current": 20, "target": 20, "unit": { "ko": "점", "en": "pts" } }
}
```

### 4.3 `learning[]` (object[])

| 필드 | 필수 | 타입 | 설명 |
|---|---|---|---|
| `id` | O | string | `lrn-MMDD-슬러그` (예 `lrn-1219-bible-heb9-27`) |
| `date` | O | `YYYY-MM-DD` | 학습일 |
| `categoryKey` | O | string | 필터용 키. 현재 `"bible"`(📖 말씀·묵상) \| `"lang"`(🗣️ 언어·표현) |
| `category.ko` / `category.en` | O | string | 표시 라벨 |
| `title.ko` / `title.en` | O | object | **명사형 토큰화 대상**(≤60자) |
| `tags` | 권장 | string[] | 카드 태그 |
| `detail.ko` / `detail.en` | 권장 | string | 상세/요약 문장(문장형 허용, 백틱 금지) |

### 4.4 `tasks[]` (object[])

| 필드 | 필수 | 타입 | 설명 / 허용 값 |
|---|---|---|---|
| `id` | O | string | `task-슬러그` |
| `status` | O | string | `"done"` \| `"in_progress"` \| `"pending"` (UI 필터 칩: `전체`·`진행(in_progress)`·`완료(done)`. `pending`은 `전체`에서만 보인다) |
| `title.ko` / `title.en` | O | object | **명사형 토큰화 대상**(≤60자) |

### 4.5 `timeline[]` (object[] · 배열 앞이 최신)

| 필드 | 필수 | 타입 | 설명 / 허용 값 |
|---|---|---|---|
| `id` | O | string | `tl-MMDD-슬러그` (예 `tl-1219-bible-heb9-27`) |
| `date` | O | `YYYY-MM-DD` | 표시일 |
| `category` | O | string | **`"project"` \| `"learning"`**. `"commit"`은 런타임에 GitHub 라이브 커밋을 합칠 때 붙는 값(저장하지 않음). 필터 칩 `data-cat`도 동일 |
| `projectId` | 선택 | string \| null | `projects[].id` 참조. 없으면 null/생략 |
| `title.ko` / `title.en` | O | object | **명사형 토큰화 대상**(≤60자) |
| `detail.ko` / `detail.en` | 선택 | object | 상세 문장. 백틱 금지 |
| `url` | 선택 | string URL | 관련 페이지 링크 |

> **레거시 호환**: 초기 항목 일부는 `title`/`detail`이 문자열이거나 `type`·`tags`·`key`·`link`·`project`·`summary`·`details` 같은 부가 키, 또는 `category`가 객체인 행이 남아 있다. 렌더러는 이를 관대하게 처리하므로 **기존 레거시 행은 건드리지 말고**, 새 항목과 수정하는 항목만 위 정규 형식으로 쓴다.

### 4.6 `calendarEvents[]` (object[])

| 필드 | 필수 | 타입 | 설명 |
|---|---|---|---|
| `id` | O | string | 캘린더 이벤트 UID 기반 |
| `date` | O | `YYYY-MM-DD` | 일정일 |
| `allDay` | O | boolean | 종일 여부 |
| `time.ko` / `time.en` | O | string | 예 `{"ko":"종일","en":"All Day"}` 또는 `"14:00"` |
| `title.ko` / `title.en` | O | string | **명사형 토큰화 대상**(≤60자) |
| `calendar` | O | string | 출처 캘린더 이름(예 `"Holidays in South Korea"`) |

### 4.7 `weeklyLearning[]` (object[] · 최근 7일)

| 필드 | 타입 | 설명 |
|---|---|---|
| `date` | string `MM-DD` | 날짜 라벨 |
| `day.ko` / `day.en` | string | 요일 라벨 |
| `bible` | number(int) | 그날의 말씀 묵상 수 |
| `expr` | number(int) | 그날의 표현 학습 수 |

### 4.8 명사형 토큰화 규칙 (요약 — 실행 절차는 `update-dashboard-and-validate` 스킬)

- **대상·길이 상한** (`validate_dashboard` 기준): `projects[].summary` **55자**, `learning[].title`·`tasks[].title`·`timeline[].title`·`calendarEvents[].title` **60자**, `projects[].goalProgress.label` **60자**. (`ko`/`en` 모두 검사)
- **금지**: 백틱(`` ` ``) · 한국어 서술형 종결(`했습니다`, `되었습니다`, `됐습니다`, `합니다`, `입니다`, `완료함`, `추가함`, `수정함`, `배포함`, `적용함`, `반영함`). 권장: 명사형 구 종결, 요소 구분은 ` · `(공백 포함), `summary`는 45자 이내 목표.
- **검증 명령**(저장소 루트에서):
  ```bash
  python3 scripts/validate_tokens.py                    # 기본 경로 data/dashboard.json
  python3 scripts/validate_tokens.py data/dashboard.json
  python3 scripts/validate_tokens.py data/dashboard.json --fix   # 백틱·종결어미 자동 정규화 후 재검증
  ```
  통과 시 종료 코드 0 + `OK: … — 명사형 토큰화 규칙 위반 0건`. 위반 시 코드 1. 스크립트는 `Path(__file__)` 기준 저장소 루트의 `data/dashboard.json`을 기본값으로 쓴다.

---

## 5. `localStorage` 키 전체 목록

| 키 | 저장 값 | 읽고 쓰는 곳 | 🧹 로컬 캐시 초기화 시 |
|---|---|---|---|
| `pickle-dash:theme-v1` | `"light"` \| `"dark"` | `<head>` 인라인 스크립트, `applyTheme`, `#menuTheme` | **유지** |
| `pickle-dash:data-cache-v1` | Firebase 봉투 `{version, updatedAt, contentHash, metaKey, source:'firestore'|'static', syncedAt, data}` | `init`(즉시 렌더) / `DashFirebaseData.loadDashboard`·정적 폴백 | **삭제** |
| `pickle-dash:snapshot-v1` | `data/dashboard.json` 전체 객체의 JSON 스냅샷(레거시 미러) | `init`(즉시 렌더) / 갱신 시 함께 저장 | **삭제** |
| `pickle-prjs-dash-board_i18n_v1` | `{projectId, version, updatedAt, defaultLang, langs, strings, _source, _syncedAt}` JSON | `assets/rtdb-i18n.js` — 부팅 즉시 로드, RTDB version 비교로 자동 갱신(§3.6) | **유지** |
| `pickle-dash:gh-live-v1` | `{ "ts": epoch ms, "commits": [{repo, sha, date, message, url}] }` | `syncGitHubLive` (10분 TTL) | **삭제** |
| `pickle-dash:lang-v1` | `"ko"` \| `"en"` | `setLanguage` | **유지** |
| `pickle-dash:likes:projects` | JSON 배열 — 좋아요한 프로젝트 `id` | `loadDashLikes`/`saveDashLikes` | **유지** |
| `pickle-dash:likes:timeline` | JSON 배열 — 좋아요한 타임라인 `id` | `loadDashLikes`/`saveDashLikes` | **유지** |
| `pickle-dash:font-v1` | `FontSelect` 글씨체 id (`gaegu` 기본 / `ryuryu` `kyobo2022` `nanum-pen` `hi-melody` `gamja` `system`) | `assets/font-select.js` (`--app-font`) | **유지** |
| `pickle-dash:font-size-step` | `"0"`~`"3"` (0/+2/+4/+6px · 미저장 첫 진입 기본 step 1 = +2px) | `src/hooks/useFontSize.ts` | **유지** |

> `FontSelect`가 불러오는 웹폰트(Google Fonts)는 네트워크에서 오며, `--app-font` CSS 변수로 전 화면에 적용된다.
> Firebase Auth 세션은 SDK가 IndexedDB(`firebaseLocalStorageDb`)에 보관한다 — `localStorage` 키가 아니며 **🧹 로컬 캐시 초기화(세 키 삭제)는 로그인 세션을 건드리지 않는다**.

### 5.1 Firestore 동기화 스크립트 (`scripts/sync_firebase_dashboard.py`)

```bash
pip install google-cloud-firestore              # 최초 1회 + gcloud auth application-default login(또는 --credentials 서비스계정.json)
python3 scripts/sync_firebase_dashboard.py --dry-run   # 문서 크기·contentHash만 확인(인증 불필요)
python3 scripts/sync_firebase_dashboard.py             # dashboard.json → Firestore dashboard/current
```
- 문서 `dashboard/current`: `{version, updatedAt, contentHash(sha256), syncedAt, itemCount:{projects,learning,tasks,timeline}, json:'<대시보드 JSON 압축 문자열>'}` — 약 120KB(한도 1 MiB).
- `contentHash`가 기존 문서와 같으면 건너뜀(`--force` 로 강제).
- 필요한 보안 규칙: Firestore `match /dashboard/{docId} { allow read: if true; allow write: if false; }` — 정본 `firebase/firestore.rules` 에 포함되어 `scripts/firebase_firestore_rules.py --deploy --yes` 로 배포한다(콘솔 직접 게시 아님). `user_profile/{uid}` · `essays` 통합 규칙은 `README.md` §5 참고.

### 5.2 Firebase 보안 규칙 관리 (`firebase/` · `scripts/firebase_*_rules.py`, 2026-12-19)

Firebase `joshua-24f46` 의 **Firestore · Storage · RTDB** 보안 규칙을 이 저장소에서 함께 관리한다. `firebase/` 의 3개 파일은 현재 라이브 규칙을 **변형 없이 그대로** 내려받은 백업이자 `--deploy` 의 원본이다.

| 대상 | 로컬 규칙 파일 | 스크립트 | 라이브 대상 |
|---|---|---|---|
| Firestore | `firebase/firestore.rules` | `scripts/firebase_firestore_rules.py` | release `projects/joshua-24f46/releases/cloud.firestore` (Firebase Rules API) |
| Storage | `firebase/storage.rules` | `scripts/firebase_storage_rules.py` | release `projects/joshua-24f46/releases/firebase.storage/joshua-24f46.firebasestorage.app` (Firebase Rules API) |

- **Storage 라이브 규칙(2026-12-19 제정 · 2026-12-22 Step 4-c 잠금 · `firebase/storage.rules`)**: ① `daily-express/{allPaths=**}` — 공개 읽기(`allow read: if true`) · 쓰기 금지(`allow write: if false`). ② `essays/{uid}/{postId}/{fileName}` — 《여백의 기록》 긴 글 사진. `allow write: if false` — 클라이언트 직접 생성·수정·삭제 전면 차단, Admin SDK 기반 Functions `uploadEssayImage` · `deleteEssayImages` · `updateEssayImageVisibility` · `onEssayDeleted` 만 쓰기·수정·삭제 가능(최대 2MB · `image/webp|jpeg|png` · 경로 형식 · 소유권은 각 Function 이 서버에서 검증). `allow read`: 로그인한 작성자 본인(`request.auth.uid == uid`) 또는 `resource.metadata.get('visibility', '') == 'public'`. ③ 《DailyMusicPlayer》 `music/{uid}/{trackId}/{fileName}` (2026-12-27 PR #52) — `allow write: if false`(Functions `createTrackUploadUrl` · `deleteTrackMedia` · `updateTrackVisibility` · `onTrackDeleted` 만 쓰기·수정·삭제), `allow read`: 로그인한 작성자 본인(`request.auth.uid == uid`) 또는 `resource.metadata.get('visibility', 'public') != 'private'`(메타데이터 없는 객체는 공개로 간주). ④ 그 밖의 모든 경로(`/{allPaths=**}`)는 거부(`allow read, write: if false`). 교차 서비스 규칙 `firestore.get(/databases/(default)/documents/essays/$(postId)).data.visibility == 'public'` 은 이 프로젝트 Storage Rules 엔진에서 공개 읽기가 403 으로 막히는 것을 확인해(작성자 본인 읽기만 200), **`customMetadata.visibility` 기반으로 대체**했다 — Functions 가 업로드 시 `customMetadata {visibility, postId, uid}` 를 싣고 `updateEssayImageVisibility` 가 🌐↔🔒 전환 때 각 객체의 metadata.visibility 를 서버에서 갱신한다. 《세 줄 일기》 클라이언트(`src/lib/essayStore.ts`)는 이 Functions 3종만 호출하며 Storage SDK 직접 쓰기·`updateMetadata` 호출이 없다(PR #22 Step 4-b 전환 완료).
| RTDB | `firebase/database.rules.json` | `scripts/firebase_rtdb_rules.py` | `https://joshua-24f46-default-rtdb.asia-southeast1.firebasedatabase.app/.settings/rules.json` |

- 공통 모듈 `scripts/firebase_rules_common.py`: `google.oauth2.service_account` 토큰 발급 · HTTP GET/POST/PATCH/PUT · unified diff · `Path(__file__).resolve().parent.parent` 기준 경로 해석. 세 스크립트는 `sys.dont_write_bytecode = True` 로 `scripts/__pycache__` 를 남기지 않는다.
- **의존성**: `pip install google-auth` (표준 라이브러리 + google-auth 1개). `sync_firebase_dashboard.py` 의 `google-cloud-firestore` 와는 별개다.
- **인증 키 탐색 순서**: ① `--credentials <path>` ② `GOOGLE_APPLICATION_CREDENTIALS` 환경변수 ③ `~/.config/firebase/joshua-24f46-adminsdk.json`. **서비스 계정 키(`joshua-24f46-adminsdk.json`)는 저장소에 커밋하지 않는다**(문서·에러 메시지에도 키 내용을 출력하지 않는다).
- 스코프: `cloud-platform` · `firebase` · `firebase.database` · `userinfo.email` — RTDB REST(`.settings/rules.json`)는 `userinfo.email` 스코프가 없는 토큰을 401로 거절한다.
- `firebase/database.rules.json` 은 Firebase 콘솔 형식 그대로 `//` 주석을 포함할 수 있다(예: `// 2027-01-18`). 라이브 응답을 변형 없이 저장·전송하며, 로컬 점검은 주석·끝줄 쉼표를 허용하는 파서를 쓴다.

**공통 CLI 플래그 (3개 스크립트 동일)**

| 플래그 | 동작 |
|---|---|
| `--get` | 현재 라이브 규칙을 stdout 에 그대로 출력(파이프 가능) |
| `--pull` | 현재 라이브 규칙을 로컬 `firebase/*` 파일로 내려받아 저장(라이브 내용 그대로) |
| `--diff` | 로컬 `firebase/*` vs 라이브 unified diff. 차이 없으면 exit 0, 차이 있으면 exit 1 |
| `--dry-run` | 배포 전 검증(라이브 변경 없음). **Firestore/Storage**: 로컬 구조 점검(`rules_version` · `service` · 중괄호 균형) + 라이브 diff + `projects.test` 구문 검증 시도(현재 서비스 계정은 `firebaserules.rulesets.test` 권한이 없어 403 → `SKIP`, 로컬 구조 점검으로 대체) / **RTDB**: 주석 허용 JSON 파싱 + 라이브 diff + `PUT ?dryRun=true` |
| `--deploy --yes` | **Firestore/Storage**: 새 ruleset 생성(`POST projects/joshua-24f46/rulesets`, 구문 오류면 여기서 400) → release PATCH(`updateMask=rulesetName`) → release·ruleset 재조회로 반영 확인 / **RTDB**: `PUT .settings/rules.json` → GET 재조회로 반영 확인. `--yes` 없이 `--deploy` 만 주면 diff 만 보여 주고 exit 2(안전 가드). 로컬이 라이브와 같으면 새 ruleset을 만들지 않고 종료 |
| `--credentials PATH` | 서비스 계정 JSON 경로(선택) |

**규칙 변경 절차 (`firebase/*` 수정 → 검증 → 배포)**

```bash
pip install google-auth                                    # 최초 1회
export GOOGLE_APPLICATION_CREDENTIALS=~/.config/firebase/joshua-24f46-adminsdk.json   # 또는 --credentials <path>
# 1) 현재 라이브 상태 확인 · 내려받기
python3 scripts/firebase_firestore_rules.py --get
python3 scripts/firebase_firestore_rules.py --pull         # firebase/firestore.rules ← 라이브
# 2) firebase/* 규칙 파일을 편집
# 3) 비교 · 검증(라이브 규칙은 바뀌지 않음)
python3 scripts/firebase_firestore_rules.py --diff         # 차이 없으면 exit 0
python3 scripts/firebase_firestore_rules.py --dry-run      # PASS 확인
# 4) 배포(안전 가드 --yes) — 스크립트가 반영 확인까지 재조회
python3 scripts/firebase_firestore_rules.py --deploy --yes
```

- 같은 방식으로 `firebase_storage_rules.py`(Storage), `firebase_rtdb_rules.py`(RTDB)를 쓴다.
- 라이브 규칙을 바꿨다면 이 문서·`README.md`(§5 스니펫)의 설명도 함께 맞춘다.
- README §5 의 스니펫은 설명용이며, 라이브 Firestore 규칙의 정본은 `firebase/firestore.rules` 다.

### 5.3 UI i18n 검증 · RTDB 동기화 (`scripts/validate_i18n.py` · `scripts/sync_rtdb_i18n.py`, 2026-12-19)

3개 프로젝트(`daily-english-express`, `pickle-prjs-dash-board`, `three-lines-diary`)의 `data/{projectId}_i18n.json`을 검증하고 RTDB `/i18n/{projectId}`에 동기화하는 재사용 스크립트 2종. **정본은 이 저장소 `scripts/`**이며 `DailyEnglishExpress`·`ThreeLinesDiary`의 `scripts/`에도 같은 사본이 있다.

| 스크립트 | 하는 일 | 주요 플래그 |
|---|---|---|
| `scripts/validate_i18n.py` | 스키마(`projectId`·`version`≥1·`updatedAt` ISO-8601·`defaultLang`·`langs`·`strings`) · `langs` 간 키 누락/추가 · 빈 값 · `{placeholder}` 불일치 · HTML/JS(/TS·TSX) 미등록 키 참조(`t('key')` — Dashboard는 `index.html` · `src/**/*.{ts,tsx}` 스캔(Step 5), TLD는 `data-i18n*`·`tldT('key')`) · Daily Express·TLD 내장 `I18N_BUILTIN` 일치(Dashboard 는 번들 import 라 `embed_html` 없음 → `builtin skip`) — 실패 시 exit 1 | `--all`, `--project <id>`, `--file <path>`, `--no-scan` |
| `scripts/sync_rtdb_i18n.py` | `data/{projectId}_i18n.json` → RTDB `/i18n/{projectId}` PUT(Admin SDK) · 변경 시 `version` +1·`updatedAt` 갱신 · 로컬 vs RTDB diff · 공개 GET 검증 · HTML/JS 내장 사본 갱신(`embed_html` — Dashboard 는 빈 목록이라 건너뛰고 `npm run build` 재빌드로 번들 반영) · 비인증 쓰기 차단 확인 | `--all`, `--project <id>`, `--file`, `--validate`, `--bump`, `--embed`, `--diff`, `--deploy`, `--verify`, `--dry-run`, `--check-write-lock`, `--credentials` |

```bash
# 검증 (표준 라이브러리만 — 로컬 파일이 없으면 GitHub raw 정본을 검사)
python3 scripts/validate_i18n.py --all
python3 scripts/validate_i18n.py --project pickle-prjs-dash-board
# UI 문구 변경 후: bump(+1) → RTDB PUT → 공개 GET 검증 → Dashboard 는 public/data/ 사본 맞추고 npm run build
python3 scripts/sync_rtdb_i18n.py --project pickle-prjs-dash-board --validate --bump --embed --deploy --verify
# 로컬 vs RTDB 비교 (같으면 exit 0, 다르면 exit 1)
python3 scripts/sync_rtdb_i18n.py --all --diff
# 전체 검증·배포·읽기 전용 잠금 확인
python3 scripts/sync_rtdb_i18n.py --all --validate --verify --check-write-lock
```

- 인증 키 탐색: `--credentials` → `GOOGLE_APPLICATION_CREDENTIALS` → `~/.config/firebase/joshua-24f46-adminsdk.json` (필요 패키지 `google-auth`, `requests`). 키·토큰은 저장소에 커밋하지 않는다.
- `--all`은 이 저장소·형제 폴더(`../english-expressions-practice`, `../three-lines-diary-repo` 등)에서 파일을 찾고, 없으면 GitHub raw(`GithubJoshuaPark/<repo>/main/data/...`)를 읽는다.
- RTDB 규칙(`firebase/database.rules.json`): 루트 임시 `.read`/`.write`(`now < 1800198000000`)는 유지하고 `i18n` 은 `.read: true` · `.write: false` · `.validate: "false"`. 실측 확인: 비인증 PUT `/i18n/...` → 401, 공개 GET → 200.

### 5.4 공통 복사용 `assets/` 모듈 카탈로그 (2026-12-19 · text-similarity · emoji-decorator 2026-12-20)

어느 프로젝트든 **파일 하나만 복사 + `<script src="./assets/<파일>.js"></script>` 한 줄**로 같은 기능을 그대로 쓸 수 있는 독립형 모듈 11종. 프로젝트 ID·고정 DOM ID 에 묶이지 않게 만들었고, CSS 도 모듈이 직접 주입한다(전역은 `window.<Name>` 하나). 새 프로젝트는 이 목록에서 필요한 것만 복사한다. 현재 `ThreeLinesDiary` 가 11종을 모두 같은 파일로 쓰고(`firebase-auth.js` 만 전역 이름 `TldFirebaseAuth`), `DailyEnglishExpress` 는 `rtdb-i18n.js` 사본을 쓴다.

| 모듈 파일 | 전역 | 한 줄 요약 | 주요 API · 옵션 |
|---|---|---|---|
| `assets/image-compress.js` | `PickleImageCompress` | 브라우저 순수 JS WebP 이미지 압축(의존성 0) — 긴 변 `maxDim` 축소 · `maxBytes` 넘으면 품질을 `minQuality` 까지 단계 하향 · WebP 미지원 시 JPEG 폴백 | `compressImage(file, {maxDim, mimeType, quality, maxBytes, minQuality})` → `Promise<{blob, fileName, mimeType, width, height, originalBytes, compressedBytes, ratio}>` · `compressImages(files, opts)` → `Promise<Array<result>>`(순서 유지·하나씩) · `supportsWebp()` · `DEFAULTS`(`1600 · image/webp · 0.82 · 350*1024 · 0.55`) |
| `assets/image-cache.js` | `PickleImageCache` | 기기 IndexedDB 이미지 캐시 — 같은 사진 재방문 시 네트워크 0 으로 `URL.createObjectURL(blob)` · IndexedDB 불가 시 메모리 폴백 · 보관 개수 초과 시 오래된 항목 정리 | `configure({dbName, storeName, maxEntries})` · `put(key, blob, meta)` · `get(key)` · `has(key)` · `resolve(key, fetcher, meta)` → `Promise<{url, blob, fromCache, key}\|null>` · `remove(key)` · `removeMany(keys)` · `clear()` · `stats()` · `revoke(url)` · `revokeAll()` · `available()` |
| `assets/text-similarity.js` | `PickleTextSimilarity` | 의존성 0 사전 토큰화 · 역인덱스 검색 · TF-IDF 코사인 유사도 — 한국어 조사·어미 경량 정리 + 한글 2글자 바이그램 + 영문 소문자 + 숫자 · `search()`는 키워드(단어 exact / 바이그램 partial) + 날짜(id) 매칭 · `findSimilar()`는 역인덱스로 공통 토큰이 있는 후보만 추려 1:N 코사인(전체 N×N 없음) · 1,200건에서 검색 0.1ms·유사도 ~1ms(중앙값) | `tokenize(text)` → `string[]` · `createIndex()` → `build([{id, text, meta}])` · `upsert({id, text, meta})` / `remove(id)` (1건 증분) · `search(query, {limit})` → `[{ id, score, matchType: 'exact'\|'partial'\|'date'\|'mixed' }]` · `findSimilar(targetId, {topK: 2, minScore: 0.12})` → `[{ id, score }]` · `stats()` · `size` · `has(id)` |
| `assets/emoji-decorator.js` | `PickleEmojiDecorator` (+ `window.getStringAndReturnStringWithImoziesAsManyAsPossible`) | 의존성 0 이모지 데코레이터 + 극단적 단순 팝업 — 한/영/일 키워드 1,579개(일상·신앙·가족·업무·집수리·감정·날씨·음식·취미 등 10분류) · `max`(기본, 풍성하게)/`balanced`(적당히) · 같은 이모지가 바로 옆에 있으면 중복 삽입 안 함 · 줄 끝 감정·분위기 이모지 보강 · 390px 바텀시트(입력 → 실시간 미리보기 → 적용/취소, 라이트/다크 자동, `overflow-x: hidden`, `touch-action: pan-y`) | `getStringAndReturnStringWithImoziesAsManyAsPossible(str, {density:'max'\|'balanced'})` → `string` · `openPopup({targetEl, onApply, title, lang, density, initialText})` → 컨트롤러 `close()` · `apply()` · `refresh()` · `setDensity()` · `getDensity()` · `setText()` · `closePopup()` · `attachTrigger(el, {targetEl\|getTarget(), onApply, title, lang})` → `open()` · `destroy()` · `detectDark()` · `stats()`(`version · keywords 1,579 · groups 312 · byLang ko/en/ja · categories 10`) — `적용` 시 `targetEl.value` 반영 + `input`·`change` 이벤트 발생 후 닫힘 |
| `assets/inapp-browser-guard.js` | `InAppBrowserGuard` | 인앱 브라우저(카카오톡·NAVER·Instagram·Facebook·LINE·Android WebView) 감지 → 외부 브라우저로 열기 URL · 링크 복사 · 안내 배너 | `detect(ua?)` · `isInApp()` · `os()` · `app()` · `path()` · `buildExternalUrl(url, ua?)` · `openExternal(url)` · `copyUrl(url, onToast?)` · `renderBanner(container, {url, userAgent, title, desc, hint, showOpen, onToast, force}?)` · `getBanner(container)` · `removeBanner(container)` |
| `assets/firebase-auth.js` | `DashFirebaseAuth`(TLD 사본은 `TldFirebaseAuth`) | Firebase Auth 11.10.0(Google 즉시 로그인 · 이메일/비밀번호 로그인·가입·인증 메일·비밀번호 찾기) + `user_profile/{uid}` 동기화 | `init({onAuthChange})` · `signInWithGoogle()` · `signInWithEmail(email, pw)` · `signUpWithEmail(email, pw)` · `sendVerificationEmail()` · `resetPassword(email)` · `logout()` · `getCurrentUser()` · `summary()` — `profile` 키 이름은 `user_profile` 컬렉션 그대로(프로젝트가 다르면 파일 상단 설정 교체) |
| `assets/pickle-toast.js` | `PickleToast` | `PrjBtnStyle` 결 유리 토스트(상태별 아이콘 · 라이트/다크 · safe-area) | `PickleToast.show(msg, {type:'info'\|'success'\|'warning'\|'error', duration})` · `.info/.success/.warning/.error(msg, opts)` · `.hide()` |
| `assets/rtdb-i18n.js` | `RtdbI18n` | localStorage 캐시 → Firebase RTDB `/i18n/{projectId}` 버전 비교 → 정적 JSON → 내장 사본 순 폴백 i18n 로더 | `RtdbI18n.init({projectId, builtin, staticUrl?, rtdbBase?, onUpdate})` → 컨트롤러 `t(lang, key, vars?)` · `getLangStrings(lang)` · `getStrings(lang)` · `getLangs()` · `getDefaultLang()` · `getVersion()` · `getSource()` · `getStatus()` · `refresh()` · `on(fn)` |
| `assets/font-select.js` | `FontSelect` | 글씨체 선택 시트(손글씨 6종 + 기본 정자체) — `--app-font`·`--font-scale` CSS 변수 | `FontSelect.init({button, storageKey, defaultFontId, cssVar, scaleVar, onChange})` → 컨트롤러 `open()` · `close()` · `apply()` · `getFonts()` · `FontSelect.FONTS` |
| `assets/font-size-toggle.js` | `PickleFontSize` | 글자 크기 4단계(0/+2/+4/+6px) 순환토글 캡슐 | `PickleFontSize.mount(container, {storageKey, compact, showBadge, exclude, onChange})` |
| `assets/prj-btn-style.js` | `PrjBtnStyle` | 투명 유리 버튼 스타일 + 물 수제비 3중 파동 + G5 783.99Hz 솔 음 | `PrjBtnStyle.init({selector, primarySelector, iconSelector})` |

**복사·적용 3줄 가이드**

1. `pickle-prjs-dash-board/assets/<모듈>.js` 를 대상 프로젝트의 `assets/` 로 복사한다(내용 수정 없이 그대로).
2. HTML 끝, 내 스크립트보다 먼저 `<script src="./assets/<모듈>.js"></script>` 한 줄을 넣는다(예: Auth 모달이면 `pickle-toast.js` → `firebase-auth.js` → `inapp-browser-guard.js` 순으로, 모달 글루 코드는 앱 쪽에 둔다. `sw.js` 를 쓰면 `CORE_ASSETS` 에도 추가한다 — `CACHE_NAME` 은 빌드 시 자동 주입이라 수동 범프는 필요 없다).
3. 전역 객체를 호출한다 — 예: 로그인 모달이 열릴 때 `InAppBrowserGuard.isInApp() && InAppBrowserGuard.renderBanner(sheetEl, {url: location.href})`, Google 버튼 앞에서 `InAppBrowserGuard.isInApp()` 이면 토스트로 막고 반환.

### 5.5 Firebase Functions(Admin 가드 · 《세 줄 일기》 글 사진) · Custom Claim · Storage CORS (`functions/` · `.github/workflows/deploy-functions.yml` · `scripts/firebase_set_admin_claim.py` · `scripts/firebase_storage_cors.py`, 2026-12-19 · 2026-12-22)

Firebase `joshua-24f46` 의 **2nd Gen Functions** — Admin 전용 골격과 **Custom Claim(`admin: true`)**, 그리고 《세 줄 일기》(《여백의 기록》) 긴 글 인라인 사진용 `uploadEssayImage` · `deleteEssayImages` · `updateEssayImageVisibility` · `onEssayDeleted`. Admin 판별은 ID 토큰의 Custom Claim `admin: true` 와 이메일 인증(`email_verified`)만 통과시키는 서버 측 가드다(소스에 개인 이메일 하드코딩 없음). 글 사진 함수는 이메일 인증 사용자면 누구나 쓸 수 있고, 업로드 경로·삭제 소유권은 서버가 `request.auth.uid` 로 강제한다.

| 파일 / 스크립트 | 역할 |
|---|---|
| `firebase.json` · `.firebaserc` | Firebase CLI 설정 — `functions`(source `functions` · runtime `nodejs22`) · `firestore` `firebase/firestore.rules` · `storage` `firebase/storage.rules` · `database` `firebase/database.rules.json` 연결 · 기본 프로젝트 `joshua-24f46` |
| `functions/index.js` | 2nd Gen Callable 12종 + onRequest 3종(사촌 앱 브리지 2종 · 서버-대-서버 · CORS 옵션 없음 + 《DailyMusicPlayer》 곡별 OG 카드 `dmpShareOg` 1종) + Firestore 트리거 3종(삭제 2종 · written 1종, 아래 표). 리전 `asia-northeast3` · Callable CORS `https://githubjoshuapark.github.io` + `localhost`/`127.0.0.1`(모든 포트)만 허용 |
| `functions/package.json` · `package-lock.json` · `.gitignore` | `firebase-admin` ^12.7.0 · `firebase-functions` ^6.6.0 · Node 22(`engines.node: "22"`). `node_modules/` 는 커밋하지 않는다 |
| `scripts/firebase_set_admin_claim.py` | Auth Custom Claim 조회(`--get`) · 설정(`--set`, 기존 다른 claim 유지) · 검증(`--verify`) · `--dry-run` · `--json-out`. 대상 이메일은 `--email` 또는 환경변수 `ADMIN_EMAIL` 로 받는다(소스에 이메일 하드코딩 없음) |
| `scripts/firebase_storage_cors.py` | Storage 버킷 `joshua-24f46.firebasestorage.app` CORS 조회(`--get`) · 기본값 설정(`--set`, 이미 같으면 변경 없음) · 검증(`--verify`) · `--dry-run`. 2026-12-27 PR #52부터 기본 CORS 메서드에 `PUT` 포함(《DailyMusicPlayer》 `createTrackUploadUrl` 이 발급한 업로드 세션 URI 로 브라우저가 파일 바이트를 1회 `PUT` 하기 위해 필요 · 쓰기 자체는 Storage Rules `allow write: if false` 와 세션 URI 로만 가능) |
| `.github/workflows/deploy-functions.yml` | `main` 푸시(`paths`: `functions/**` · `firebase.json` · `.firebaserc` · 워크플로우 파일) 또는 `workflow_dispatch` 시 Node 22(Firebase CLI `@latest` 요구 >=22 · Functions 런타임은 nodejs22) → `npm ci` → `google-github-actions/auth@v2` → `firebase deploy --only functions --project joshua-24f46 --non-interactive --force` 자동 배포 |
| `.github/workflows/deploy-firestore-rules.yml` | 같은 패턴(Node 22 · `google-github-actions/auth@v2` · 시크릿 `FIREBASE_SERVICE_ACCOUNT_JOSHUA_24F46` · 없으면 건너뜀). `paths`: `firebase/firestore.rules` · `firebase.json` · `.firebaserc` · 워크플로우 파일 → `npx --yes firebase-tools@latest deploy --only firestore:rules --project joshua-24f46 --non-interactive --force`. `concurrency`: `deploy-firestore-rules-joshua-24f46` |
| `.github/workflows/deploy-storage-rules.yml` | 같은 패턴. `paths`: `firebase/storage.rules` · `firebase.json` · `.firebaserc` · 워크플로우 파일 → `--only storage`. `concurrency`: `deploy-storage-rules-joshua-24f46` |
| `.github/workflows/deploy-rtdb-rules.yml` | 같은 패턴. `paths`: `firebase/database.rules.json` · `firebase.json` · `.firebaserc` · 워크플로우 파일 → `--only database`. `concurrency`: `deploy-rtdb-rules-joshua-24f46` |

**Functions (`functions/index.js`)**

| 이름 | 종류 | 동작 |
|---|---|---|
| `requireAdmin(request)` | 내부 가드 | ① `request.auth != null` ② `request.auth.token.email_verified === true` ③ `request.auth.token.admin === true`(Custom Claim) 검증. 하나라도 어긋나면 `HttpsError('permission-denied', …)` 를 던지고, 통과 시 `{ uid, email, emailVerified, admin, roles }` 반환. 이메일 비교 없음 |
| `adminHealth` | `onCall` | `requireAdmin` 통과 시 `{ ok: true, admin, claim: { admin, roles }, region, serverTime }` 반환 |
| `syncAdminClaim` | `onCall` | `requireSyncAdminCaller` 통과 시 기존 claim 을 유지한 채 `{ admin: true, roles: ['user', 'admin'] }` 보장 → `{ ok, uid, email, changed, verified, claims, note }` 반환. 허용 조건: ① 이미 `admin === true` claim 보유(이메일 인증) 또는 ② 환경변수 `ADMIN_EMAIL` 이 설정된 경우 그 이메일과 일치하는 이메일 인증 호출자(최초 부트스트랩). 클라이언트는 `getIdToken(true)` 로 토큰을 갱신해야 새 claim 반영 |
| `requireVerifiedUser(request)` | 내부 가드 | 《세 줄 일기》 글 사진 공통 가드 — ① `request.auth != null` ② `request.auth.token.email_verified === true` ③ uid 존재 검증. 실패 시 `HttpsError('permission-denied')`, 통과 시 `{ uid, email, emailVerified }` 반환 |
| `uploadEssayImage` | `onCall` (`region: REGION, cors: CORS_ORIGINS, memory: '256MiB', timeoutSeconds: 60`) | 《여백의 기록》 긴 글 인라인 사진 업로드. 입력 검증 — `postId` `^[A-Za-z0-9_-]{4,80}$` · `fileName` `^[A-Za-z0-9._-]{1,120}\.(webp\|jpg\|jpeg\|png)$` · `contentType` `image/webp\|image/jpeg\|image/png` · `dataBase64` base64 디코딩 후 1바이트 ≤ 크기 ≤ 2MB · `visibility` `'public'` 또는 `'private'`(기본 `'private'`). 저장 경로는 서버가 `essays/{request.auth.uid}/{postId}/{fileName}` 로 강제하고(클라이언트 지정 uid 무시) `file(path).save(buffer, { resumable: false, metadata: { contentType, cacheControl: 'public, max-age=31536000', metadata: { visibility, postId, uid } } })` 로 저장 → `{ ok: true, path, sizeBytes, contentType }` 반환 |
| `deleteEssayImages` | `onCall` | 《여백의 기록》 긴 글 사진 작성자 전용 비동기 삭제. `paths` 는 문자열 배열(최대 20개)이고 각 path 가 `essays/{request.auth.uid}/` 로 시작하며 `..` 를 포함하지 않아야 함(위반 시 `permission-denied`, 형식 오류는 `invalid-argument`). `file(path).delete({ ignoreNotFound: true })` 를 병렬 실행 → `{ ok: true, deleted, failed }` 반환 |
| `updateEssayImageVisibility` | `onCall` (`region: REGION, cors: CORS_ORIGINS`) | 《여백의 기록》 긴 글 사진 공개 범위(customMetadata.visibility) 갱신 — 🌐↔🔒 전환 · 수정 시 사용. `requireVerifiedUser` 가드, `visibility` `'public'\|'private'` 만 허용(그 외 `invalid-argument`), `paths` 문자열 배열 1~20개(0개 · 20개 초과 · 비배열 · 비문자열/빈 항목 `invalid-argument`), 각 path 가 `essays/{request.auth.uid}/{postId}/{fileName}` 형식(`..` 없음 · 파일명 존재, 위반 시 `permission-denied` · 혼합 배열 전체 거부). path 에서 추출한 `postId` 와 함께 `file(path).setMetadata({ metadata: { visibility, postId, uid } })` 병렬 갱신(이미 없는 객체 404 · object-not-found 는 updated 로 간주) → `{ ok: true, updated, failed }` 반환 |
| `onEssayDeleted` | `onDocumentDeleted` (`document: 'essays/{essayId}', region: REGION`) | 글 문서 삭제 시 `snap?.data()?.authorUid` 가 있으면 Storage `essays/{authorUid}/{essayId}/` 접두사 파일을 `bucket.deleteFiles({ prefix, force: true })` 로 정리 — 고아 이미지 0건 안전망. `authorUid`·`essayId` 가 없거나 경로 문자(`/`·`..` 등)가 위험하면 skip |
| `createTrackUploadUrl` | `onCall` (`region: REGION, cors: CORS_ORIGINS, memory: '256MiB', timeoutSeconds: 60`) | 《DailyMusicPlayer》 트랙 미디어 업로드 세션 발급(2026-12-27 PR #52). `requireVerifiedUser` 가드 · `trackId` `^[A-Za-z0-9_-]{4,80}$` · `fileName` `^[A-Za-z0-9._-]{1,120}$`(`..` 금지) · `contentType`↔확장자 일치(`audio/mpeg·audio/mp3` → mp3 · `audio/mp4·audio/x-m4a` → m4a · `video/mp4` → mp4 · `video/webm` → webm · `image/webp|jpeg|png` · `text/plain` → lrc) · `sizeBytes` 정수 1 ~ 상한(미디어 5MB · 자켓 2MB · .lrc 64KB · 미디어 상한 20MB → 5MB, 2026-12-28 PR #57) · `visibility` 기본 `'private'`. 경로는 서버가 `music/{uid}/{trackId}/{fileName}` 로 강제하고 `resolveAllowedCorsOrigin(request.rawRequest.headers.origin)` 결과(`CORS_ORIGINS` 문자열 완전 일치 · RegExp 일치 · 미허용/Origin 없음이면 `null`)가 허용 origin 일 때만 `origin` 옵션을 실어 `file(path).createResumableUpload({ origin, metadata: { contentType, contentLength: sizeBytes, cacheControl: 'public, max-age=31536000', metadata: { visibility, uid, trackId } } })` 로 GCS resumable 업로드 세션 URI 를 발급(2026-12-27 PR #54 — `origin` 을 넘기지 않으면 GCS 가 후속 브라우저 PUT 응답에 `Access-Control-Allow-Origin` 을 싣지 않아 iOS Safari 업로드가 CORS(`Failed to fetch`)로 실패한다 · 실서버 프로브 확인: origin 없음 PUT ACAO 없음 / `origin: 'https://githubjoshuapark.github.io'` PUT ACAO `https://githubjoshuapark.github.io` · 미허용 origin 은 절대 반사하지 않고 옵션 생략)(런타임 compute SA 에 `iam.serviceAccounts.signBlob` 이 없어 v4 signedUrl 대신 세션 URI 방식 — Callable 10MB 본문 제한 회피) → `{ ok: true, path, uploadUrl, method: 'PUT', headers: { 'Content-Type' }, contentType, visibility, maxBytes, sizeBytes }`. 클라이언트는 `uploadUrl` 로 파일 바이트를 1회 `PUT`(세션 URI 약 1주 유효 · 추가 인증 불필요 · 대상 경로·메타데이터 고정) |
| `deleteTrackMedia` | `onCall` | 《DailyMusicPlayer》 트랙 미디어 작성자 전용 삭제. `trackId` 검증 후 `tracks/{trackId}` 문서가 있으면 `authorUid == request.auth.uid` 확인(타인 트랙이면 `permission-denied` · 문서가 없어도 본인 접두사만 정리). `bucket.deleteFiles({ prefix: 'music/{uid}/{trackId}/', force: true })` → `{ ok: true, trackId, prefix }` |
| `updateTrackVisibility` | `onCall` | 《DailyMusicPlayer》 트랙 미디어 공개 범위(customMetadata.visibility) 동기화 — 🌐↔🔒 전환 시 사용. `visibility` `'public'\|'private'` 필수, `tracks/{trackId}` 문서가 없으면 `not-found`, 타인 트랙이면 `permission-denied`. `bucket.getFiles({ prefix: 'music/{uid}/{trackId}/' })` 객체 전부를 `file.setMetadata({ metadata: { visibility, uid, trackId } })` 로 병렬 갱신(404 는 updated) → `{ ok: true, trackId, visibility, updated, failed }` |
| `updateTrackMeta` | `onCall` (`region: REGION, cors: CORS_ORIGINS`) | 《DailyMusicPlayer》 곡 메타데이터(제목·아티스트·구절·팩·메모) 수정(2026-12-30). 로그인(`request.auth.uid`) 필수 — 없으면 `unauthenticated`. `trackId` 검증 → `tracks/{trackId}` 문서 조회(없으면 `not-found`) → 작성자(`data.authorUid === callerUid`) 또는 관리자(`requireAdminWithProfile` — Custom Claim `admin === true` · `email_verified === true` · `user_profile/{uid}.roles` 에 `'admin'`)만 허용(그 외 `permission-denied`). 화이트리스트 5필드만 수신·검증·정규화 — `title`(필수 · trim 1~120자) · `artist`(선택 · trim ≤80) · `verseRef`(선택 · trim ≤120) · `pack`(선택 · trim ≤60) · `memo`(선택 · trim ≤2000), 미지정 선택 필드는 `''`, 타입·길이 위반은 `invalid-argument`, `authorUid`·`visibility`·`storagePaths` 등 내부 필드는 무시. `verseKey` 는 공개 투영과 같은 `bridgeExtractVerseKey` 로 새 필드에서 재파생(`verseRef` → `artist` → `title` → `memo`, 파생 불가면 `null`) 저장. 트랜잭션으로 `revision` 원자 증가(`Number.isInteger(revision) && revision >= 1 ? revision : 1` + 1 → 최초 수정 시 `2`) · `updatedAt: FieldValue.serverTimestamp()`. 관리자가 타인 곡 수정 시 `[ADMIN AUDIT]` 로그. `onTrackWritten` 이 `meta/publicTracks.version` +1 · `count` 재집계를 자동 수행. 반환 `{ success: true, trackId, revision, verseRef, verseKey, pack, title, artist, memo }` |
| `onTrackDeleted` | `onDocumentDeleted` (`document: 'tracks/{trackId}', region: REGION`) | 트랙 문서 삭제 시(2026-12-28 PR #55) `trackId` 가 유효하면 두 정리를 `Promise.allSettled` 로 독립 실행한다 — ① Firestore `tracks/{trackId}/comments` 서브컬렉션을 `db.recursiveDelete(db.collection('tracks').doc(trackId).collection('comments'))` 로 항상 정리(`authorUid` 없어도 실행) ② `snap?.data()?.authorUid` 가 있고 경로 문자가 안전할 때만 Storage `music/{authorUid}/{trackId}/` 접두사 파일을 `bucket.deleteFiles({ prefix, force: true })` 로 정리. 하나가 실패해도 나머지는 반드시 실행하고, 실패 시 에러 내용을 포함해 throw(로그·재시도 감지). 반환 `{ ok: true, skipped: false, trackId, prefix, storageDeleted, commentsDeleted }`(Storage 를 건너뛰면 `prefix: null`·`storageDeleted: false`). `trackId` 가 없거나 경로 문자가 위험하면 skip |
| `onTrackWritten` | `onDocumentWritten` (`document: 'tracks/{trackId}', region: REGION, retry: true`) | 트랙 문서 생성·수정·삭제 시(2026-12-29) 브리지 공급원 버전 증가 + 공개 곡 수 정확 동기화 — Admin SDK 로 `meta/publicTracks` 문서에 `{ version: FieldValue.increment(1), updatedAt: FieldValue.serverTimestamp(), count }` 를 `set(..., { merge: true })` 로 씁니다(문서가 없으면 생성 → `version: 1`). `count` 는 `tracks.where('visibility','==','public').count().get()` 집계 쿼리 1회 결과(실패 시 같은 조건 `.get().size` 폴백 · 둘 다 실패하면 쓰지 않고 throw → 재시도)로 공개 곡 수와 항상 일치합니다(2026-12-29 이전엔 `count` 가 갱신되지 않아 삭제 후 실제 공개 곡 수와 불일치). 공개↔비공개 전환·메타 수정·삭제 어느 쓰기든 증가(과다 증가는 무해 · 누락 0 · `retry: true` 로 일시 실패 재시도). `getCousinPublicTracks` 가 이 `version` 을 응답에 함께 내려 사촌 앱 캐시(`tracks_meta`) 무효화 판단에 씁니다. 실패 시 에러 내용을 포함해 throw(로그·재시도 감지) |
| `getCousinPublicTracks` | `onRequest` (`region: REGION, secrets: [DMP_BRIDGE_KEY], memory: '256MiB', timeoutSeconds: 30` · CORS 옵션 없음) | 사촌 앱 《DailyBibleTouch60》 연동 브리지(2026-12-29 · 같은 날 확장) — 서버-대-서버 전용. `x-bridge-key` 헤더를 시크릿 `DMP_BRIDGE_KEY` 와 길이 사전 체크 + SHA-256 digest `crypto.timingSafeEqual` 로 비교(불일치 · 누락 · 시크릿 미설정 모두 같은 `401 { ok:false, error:'unauthorized' }` · 원인 미노출 · `Cache-Control: no-store`). `GET` 또는 `POST`(그 외 405 + `Allow: GET, POST`). Firestore `tracks` 에서 `where('visibility','==','public')` + `orderBy('createdAt','desc')` + `limit(500)`(`COUSIN_PUBLIC_TRACKS_LIMIT = 500` — 371구절 기준 1년 365곡+ 에서도 예전 구절 곡이 밀려나지 않도록 50 → 500) 조회 후 서버에서 다시 `data.visibility === 'public'` 필터 → 공개 투영 14필드 `{ id, title, artist, verseRef, verseKey, pack, durationSec, isDark, mimeType, hasJacket, hasLyrics, createdAt, updatedAt, revision }`(화이트리스트 투영 — `authorUid`·`uid`·`email`·`storagePaths`·`audioUrl`·`jacketUrl`·`lrcUrl`·`lrc`·`memo` 원문 미포함). `revision` 은 곡별 메타 수정 버전으로 `updateTrackMeta` 가 원자 증가(정수 ≥1 이면 그대로, 미지정 기존 곡·잘못된 값은 `1`). `verseKey` 는 명시 `data.verseKey` 우선, 없으면 `verseRef` → `artist` → `title` → `memo` 에서 영문 표준 키(`1cor-2-12` · `1john-5-13` · `1cor-3-16` · `john-1-12` · `rev-3-20` 등 · 66권 영문·한국어 별칭표 `COUSIN_BOOK_ALIASES`) 파생. 선택형 검색어 `q`(nullable) — `GET ?q=...` 또는 `POST { "q": "..." }`(본문은 파싱된 객체·문자열·스트림 모두 수용 · 최대 8KB · trim 후 최대 120자 `COUSIN_QUERY_MAX` · 빈 문자열/`null`/미지정이면 전체 공개 최신순): `q` 에서 표준 `verseKey` 가 파생되면 `track.verseKey === qKey` 우선 일치 + 공백·구두점 제거 소문자 haystack(`verseKey`·`verseRef`·`pack`·`title`·`artist`) `includes` 검사(`1Cor2:12` ↔ `1 Corinthians 2:12` ↔ `1cor-2-12` ↔ `고전 2:12` 상호 매칭 · `안쪽` 같은 제목 부분 일치). 응답 `200 { version, tracks: [...] }`(`tracks` 키 유지 · 하위 호환) + `Cache-Control: private, no-cache`(version 비교 즉시 반영 — `getCousinTrackMedia` 는 `private, max-age=300` 유지). `version` 은 `meta/publicTracks.version`(정수 · 없거나 읽기 오류면 공개 트랙 `id:updatedAt` sha256 앞 16자 `tracks-…` 폴백 · 공개 곡 0건이면 `"0"`). `verseRef`/`pack` 은 명시 필드(`verseRef` · `pack`/`packId`) 우선, 없으면 `artist` → `title`/`memo` 패턴 추출(예: `1 Corinthians 2:12` · `tms60-26`) |
| `getCousinTrackMedia` | `onRequest` (같은 옵션) | 같은 `x-bridge-key` 검증 · `GET` 만(그 외 405). 쿼리 `?trackId=...&kind=audio|jacket|lyrics` — `trackId` `^[A-Za-z0-9_-]{4,64}$` · `kind` 화이트리스트 위반 → `400 { ok:false, error:'invalid_track_id'|'invalid_kind' }`. `tracks/{trackId}` 문서가 없거나 `visibility !== 'public'` → 404, `storagePaths.{media|jacket|lrc}` 가 `music/{authorUid}/{trackId}/{fileName}` 형식(`..` 금지 · 경로의 trackId·authorUid 불일치)이 아니면 404, 객체 없음 · 객체 `metadata.visibility === 'private'` 도 같은 `404 { ok:false, error:'not_found' }`. 객체 `getMetadata()` 로 `contentType`·`size` 를 읽어 `200 { url, expiresAt, contentType, sizeBytes }` 반환(`Cache-Control: private, max-age=300`). 런타임 SA 에 `iam.serviceAccounts.signBlob` 이 없어 v4 signed URL 을 만들 수 없으므로(`createTrackUploadUrl` 과 같은 제약) `url` 은 공개 트랙 Storage 규칙으로 토큰 없이 읽히는 Firebase Storage 공개 URL(`https://firebasestorage.googleapis.com/v0/b/{bucket}/o/{encodeURIComponent(path)}?alt=media` · DMP 클라이언트 `firebaseStorageUrl` 과 동일 · 실측 206/200)이고 `expiresAt` 은 `null` 이다. CORS 옵션을 주지 않아 임의 Origin 을 반사하지 않는다 |
| `dmpShareOg` | `onRequest` (`region: REGION, cors: true, memory: '256MiB', timeoutSeconds: 30`) | 《DailyMusicPlayer》 곡별 동적 OG 카드(2027-01-02). `GET`/`HEAD ?track={trackId}&lang=ko|en|ja`(track 미지정 시 `id` 폴백 · `^[A-Za-z0-9_-]{1,80}$` · 그 밖의 메서드는 405 + `Allow: GET, HEAD`) · `lang` 은 `ko|en|ja` 만 허용(그 외 `ko`). 형식이 맞는 trackId 로 Firestore `tracks/{trackId}` 조회 → **`visibility === 'public'` 이고 title 이 있을 때만** 곡 메타 사용: `og:type music.song` · `og:title "{title} — Daily Music Player"` · `og:description "{artist} · {verseRef} · {다국어 짧은 설명}"` · `og:image` 트랙 `jacketUrl`(HTTPS `https://` 만 허용 · 없거나 부적격이면 `https://githubjoshuapark.github.io/DailyMusicPlayer/og-image.png` 1200×630) · `og:url https://asia-northeast3-joshua-24f46.cloudfunctions.net/dmpShareOg?track={trackId}` · `twitter:card summary_large_image` · `og:site_name Daily Music Player` · `og:locale ko_KR|en_US|ja_JP`. 비공개 · 미존재 · 조회 오류 · 빈/잘못된 trackId 는 앱 기본 OG(`og:type website` · 앱 홈으로 이동)로 폴백하며 제목·가사·자켓을 절대 노출하지 않는다. 응답은 항상 HTTP 200 `text/html; charset=utf-8` · `Cache-Control public, max-age=300, s-maxage=600`(폴백은 `public, max-age=60`) · `X-Content-Type-Options nosniff`. 사람 브라우저는 `<meta http-equiv="refresh">` + `<script>location.replace</script>` + 클릭 가능한 `<a>` 로 `https://githubjoshuapark.github.io/DailyMusicPlayer/?track={encodeURIComponent(trackId)}` 이동(크롤러는 OG 메타를 읽는다). 모든 동적 문자열은 `escapeOgHtml` 로 이스케이프하고 리다이렉트 URL 은 `encodeURIComponent(trackId)` 만 사용한다(XSS 차단 · Host 헤더 미사용). 로컬 단위 테스트 25건 PASS. 배포 후 DMP 프론트 공유 링크·`public/og-image.png` 자산 연결 필요 |

- **사촌 앱 연동 브리지(2026-12-29)**: 위 `getCousinPublicTracks` · `getCousinTrackMedia` 는 《DailyBibleTouch60》 서버가 `x-bridge-key: <DMP_BRIDGE_KEY>` 로만 호출하는 서버-대-서버 전용 함수다. 시크릿 이름은 `DMP_BRIDGE_KEY` 하나이며 값은 GCP Secret Manager 에만 둔다(소스·문서·테스트·커밋에 절대 남기지 않는다 · 소유자가 직접 등록). 오류 응답은 `{ ok:false, error }` 코드만 쓰고 내부 사유·시크릿·요청 키를 노출하지 않는다(401 `unauthorized` · 400 `invalid_track_id`/`invalid_kind` · 404 `not_found` · 405 `method_not_allowed` · 500 `internal_error`). 로컬 단위 테스트 25건 PASS(가짜 키 401 · 누락 401 · 시크릿 미설정 401 · private/없음 404 · public 정상 응답 · trackId 인젝션 400 · 공개 투영 내부 필드 0건 · 쿼리 조건/2차 필터 · CORS 반사 0). 2026-12-29 확장: `getCousinPublicTracks` 에 선택형 `?q=`(정규화 like `%q%` · 최대 120자) · `verseKey` 13필드 투영 · `limit 500` · `{ version, tracks }` 응답(`meta/publicTracks.version` · `Cache-Control: private, no-cache`)과 `onTrackWritten` 트리거를 추가. 로컬 단위 테스트 30건 PASS(q 없음/`""`/`null` 전체 · `1 Corinthians 2:12`↔`1Cor2:12`↔`1cor-2-12`↔`고전 2:12` 상호 매칭 · `안쪽` 제목 일치 · 120자 잘림 · 401/405/500 · 내부 필드 0건 · version 정수/폴백 해시 · `onTrackWritten` increment·merge·`retry: true`·오류 throw) + 기존 DMP 회귀 40/40 PASS 유지. 2026-12-29 `onTrackWritten` `count` 동기화 수정: 공개 곡 5건일 때 `version` increment + `count: 5` 저장 · 집계 쿼리 실패 시 `.get().size` 폴백 · 둘 다 실패 시 무쓰기 throw · 공개 0건 `count: 0` · `readCousinPublicTracksVersion` 회귀 PASS.
- **곡 메타데이터 수정 `updateTrackMeta` + 곡별 `revision` 투영 (2026-12-30)**: 《DailyMusicPlayer》 곡 편집 시트가 호출하는 `updateTrackMeta` Callable 을 추가했습니다 — 로그인 필수(`unauthenticated`) · `trackId` 검증 · `tracks/{trackId}` 없으면 `not-found` · 작성자(`authorUid === callerUid`) 또는 관리자(`requireAdminWithProfile` Claim `admin === true` + `email_verified === true` + `user_profile.roles` `'admin'`)만 허용 · 화이트리스트 5필드(`title` 필수 1~120 · `artist` ≤80 · `verseRef` ≤120 · `pack` ≤60 · `memo` ≤2000 · trim)만 수신하고 내부 필드는 무시 · `verseKey` 는 공개 투영과 같은 `bridgeExtractVerseKey` 로 재파생 · 트랜잭션으로 `revision` 원자 증가(기존 곡 미지정 → 최초 수정 시 `2`) · `updatedAt` serverTimestamp · 관리자 대행 시 `[ADMIN AUDIT]` 로그 · 쓰기 잠금(Firestore/Storage Rules `allow write: if false`)은 그대로 유지하고 Callable 이 유일한 쓰기 경로. `getCousinPublicTracks` 공개 투영은 `revision` 을 더해 14필드(내부 필드 누출 0건). 로컬 단위 테스트 24건 `node --test` PASS + 기존 DMP 회귀 40/40 PASS.
- **관리자 전용 사용자 관리 · 트랙 삭제 · 트랙 공개 범위 대행 (2026-12-29 · HQ PR)**: `functions/index.js` 에 `requireAdminWithProfile`(기존 `requireAdmin` — `request.auth != null` · `email_verified === true` · Custom Claim `token.admin === true` **AND** Firestore `user_profile/{callerUid}.roles` 에 `'admin'` 포함) 이중 검증을 쓰는 관리자 Callable 을 추가했습니다. ① `listUsersByAdmin` — Auth 전체 사용자(`auth.listUsers(1000)` 페이지 루프) + Firestore `user_profile` 전체 문서 병합, `syncStatus`(`matched`/`auth_only`/`profile_only`) · `isAdmin` · `isSelf` · 요약 KPI(`authCount`·`profileCount`·`matchedCount`·`authOnlyCount`·`profileOnlyCount`·`adminCount`), 정렬 본인→관리자→최근 로그인순. 날짜 병합은 Auth 우선(2026-12-29 수정) — `joinedDt` 는 `Auth.creationTime` 이 있으면 유지하고 없을 때만 `user_profile.joinedDt` 사용, `latestLoginDt` 는 `Auth.lastSignInTime` 과 `user_profile.latestLoginDt` 중 더 최신 시각(`Date.parse` 비교)을 채택(`node --test` 7건 PASS · 기존 회귀 40건 PASS 유지). ② `deleteUserAccountByAdmin` — `{ uid, confirmEmail? }`, 본인 삭제 `failed-precondition` · 대상이 admin(Claim 또는 `user_profile.roles`) `permission-denied` · `confirmEmail` 불일치 `invalid-argument` · Storage `essays/{uid}/`·`music/{uid}/` → Firestore `essays`/`tracks`(+`comments`, `recursiveDelete`) → 타인 글·곡의 `comments`(collectionGroup 조회 우선 · `comments.authorUid` COLLECTION_GROUP 인덱스 부재 시 부모 `essays`·`tracks` 순회 폴백, 400개 청크 배치) → `pbsc/{uid}`(`recursiveDelete`) → `user_profile/{uid}` → Auth `deleteUser`(user-not-found 안전 통과), 단계별 카운트 반환 + `[ADMIN AUDIT]` 로그. RTDB 는 `joshua-24f46` 에 사용자별 노드가 없어(공개 읽기 전용 `/i18n` 뿐) 삭제 대상 0건. ③ `deleteSongAndEtcByAdmin` — `{ trackId }`, 트랙 문서 없으면 `not-found`, Storage `music/{authorUid}/{trackId}/`(프리픽스 밖 `storagePaths` 는 안전 가드로 무시) → 댓글 수 집계 → `tracks/{trackId}` `recursiveDelete` → `{ success: true, deletedTrackId, authorUid, title, counts: { storageFiles, comments, trackDeleted } }`. ④ `updateTrackVisibility` 확장 — 소유자 동작·반환 하위 호환 유지, 소유자가 아니어도 관리자 이중 검증 통과 시 대행 허용(Storage `music/{authorUid}/{trackId}/` metadata + Firestore `tracks/{trackId}.visibility` 를 Admin SDK 로 함께 갱신, Storage 일부 실패 시 Firestore 미변경 `trackUpdated:false`, `[ADMIN AUDIT]` 로그 · `meta/publicTracks` 는 `onTrackWritten` 이 자동 증가). 단위 테스트 24건 PASS + 실측 통합(임시 `hq-admin-wipe-test-*@example.com` 계정 완전 삭제 잔여 0건 · 임시 트랙 완전 삭제 잔여 0건 · 임시 비공개곡 관리자 private↔public 전환 · 기존 5계정·essays 6·tracks 6·기존 Storage 무변경) ALL PASS. ⑤ `firebase/firestore.rules` `tracks/{trackId}`·`comments` `allow read` 와 `firebase/storage.rules` `music/{uid}/{trackId}/{fileName}` `allow read` 에만 관리자(`email_verified === true && admin === true`) 읽기 허용 추가 — 쓰기·수정·삭제 규칙은 완화하지 않음(`allow write: if false` 유지). `firebase/firestore.indexes.json` `fieldOverrides` 에 `comments.authorUid` COLLECTION_GROUP ASC 인덱스 정의 추가(기존 워크플로우는 rules 만 자동 배포 · 인덱스 생성 전까지 함수는 폴백 동작). ⑥ 대시보드 프론트엔드 — 더보기 시트 `🛡️ 사용자 관리`(로그인 + `isAdmin` + `user_profile.roles` admin 이중 확인 시에만) → `AdminUsersView`(KPI 4 · 검색 · 동기화 배지 · admin/본인 `보호됨` 잠금 · 2단계 이메일 확인 삭제 모달 · i18n ko/en 43키 v3 RTDB 반영).

- `firebase/storage.rules` 의 `essays/{uid}/{postId}/{fileName}` 은 `allow write: if false`(Step 4-c)로 잠겨 있어 이 Functions 4종(`uploadEssayImage` · `deleteEssayImages` · `updateEssayImageVisibility` · `onEssayDeleted`)이 글 사진의 유일한 쓰기·수정·삭제 경로다(클라이언트 직접 Storage 쓰기 불가). 《DailyMusicPlayer》 `music/{uid}/{trackId}/{fileName}` 도 `allow write: if false`(PR #52)로, Functions 4종(`createTrackUploadUrl` · `deleteTrackMedia` · `updateTrackVisibility` · `onTrackDeleted`)만 쓰기·수정·삭제 경로다.
- 상수: `ADMIN_CLAIMS = { admin: true, roles: ['user', 'admin'] }` · `REGION = 'asia-northeast3'`. 최초 부트스트랩 대상 이메일은 소스 상수 없이 Cloud Functions 환경변수 `ADMIN_EMAIL` 에서만 읽는다(`bootstrapAdminEmail()`). 글 사진 상수: `ESSAY_IMAGE_ROOT = 'essays'` · `ESSAY_IMAGE_MAX_BYTES = 2 * 1024 * 1024` · `ESSAY_DELETE_MAX_PATHS = 20` · `ESSAY_VISIBILITY_MAX_PATHS = 20` · `ESSAY_IMAGE_CONTENT_TYPES = ['image/webp', 'image/jpeg', 'image/png']` · `ESSAY_VISIBILITY_VALUES = ['public', 'private']` + `postId`·`fileName`·base64 정규식. 《DailyMusicPlayer》 상수: `TRACK_MEDIA_ROOT = 'music'` · `TRACK_MEDIA_MAX_BYTES = 5 * 1024 * 1024`(2026-12-28 PR #57 · 20MB → 5MB) · `TRACK_IMAGE_MAX_BYTES = 2 * 1024 * 1024` · `TRACK_TEXT_MAX_BYTES = 64 * 1024` · `TRACK_EXT_BY_CONTENT_TYPE` · `TRACK_VISIBILITY_VALUES = ['public', 'private']` + `TRACK_ID_RE`·`TRACK_FILE_NAME_RE`·`TRACK_PATH_SEGMENT_RE`.
- 로컬 검증: `node --check functions/index.js` + 스텁 모듈 단위 테스트(`requireAdmin` — 미인증·미인증 메일·비Admin·admin claim 정상 등, `requireSyncAdminCaller` — admin claim 보유·`ADMIN_EMAIL` 환경변수 부트스트랩·비Admin 거부, `adminHealth`·`syncAdminClaim` 신규·멱등·기존 claim 보존) PASS. 2026-12-22 글 사진 3종 추가 후 테스트 27건 PASS — 인증 가드(미로그인·이메일 미인증 → `permission-denied`) · 타인 uid 경로/`..` 경로 삭제 거부 · postId·fileName·contentType·visibility·base64·1바이트~2MB 크기 검증 · 정상 업로드(서버 강제 경로 · `save` 옵션 · 반환값) · 정상/부분 실패 삭제(`ignoreNotFound: true`) · `onEssayDeleted` 접두사 `deleteFiles({ prefix, force: true })`·skip · 기존 Admin 가드 회귀. 2026-12-22 Step 4 선행 `updateEssayImageVisibility` 추가 후 36건 PASS — 추가 9건: 미로그인·이메일 미인증 가드 · visibility 누락/오류 · paths 비배열/0개/21개/비문자열/빈 항목 · 타인 uid·혼합 배열·`..`·파일명 없음 전체 거부 · `setMetadata({ metadata: { visibility, postId, uid } })`·반환값 · 20개 허용 · 부분 실패 · 404 updated 처리. 2026-12-27 PR #52 《DailyMusicPlayer》 tracks Functions 4종 추가 후 28건 PASS(신규 하네스 · 엔드포인트 메타 · 인증 가드 · trackId·fileName·contentType↔확장자·sizeBytes 경계(5MB/2MB/64KB)·visibility 검증 · 정상 세션 발급(서버 강제 경로·`createResumableUpload` metadata·반환값) · `deleteTrackMedia` 소유권·`deleteFiles` · `updateTrackVisibility` not-found/permission-denied/부분 실패/404 · `onTrackDeleted` skip). 2026-12-27 PR #54 `createTrackUploadUrl` origin 전달 수정 후 33건 PASS — 추가 5건: 허용 `https://githubjoshuapark.github.io` origin 전달 · `http://localhost:*`/`http://127.0.0.1:*` origin 전달 · 미허용 origin(`https://evil.example` 등) 옵션 생략·반사 0 · Origin 없음/rawRequest 없음/비문자열 옵션 생략 · `resolveAllowedCorsOrigin` 매칭 매트릭스 + 기존 글 사진 회귀 36건 PASS 유지. 2026-12-28 PR #55 `onTrackDeleted` comments 서브컬렉션 정리 후 39건 PASS — 추가 6건: 정상(Storage `deleteFiles` + `tracks/{trackId}/comments` `recursiveDelete`) · `authorUid` 없음(Storage skip · comments 만 실행 · `snap.id` 폴백) · `trackId` 없음/위험 문자 skip(둘 다 미호출) · `authorUid` 위험 문자(Storage 만 skip · comments 실행) · Storage 실패 시 comments 실행 후 throw · comments 실패 시 Storage 실행 후 throw · 둘 다 실패 시 두 에러 메시지 포함 throw. 2026-12-28 PR #57 `createTrackUploadUrl` 미디어 용량 제한 20MB → 5MB 하향 후 40건 PASS — 추가 1건: 미디어 경계 `5MB` 정확히 허용(오디오·비디오) · `5MB + 1B` 거부 · 기존 상한 `20MB` 거부 · `TRACK_MEDIA_MAX_BYTES`·`maxBytes` 5MB 반환(자켓 2MB·.lrc 64KB 경계 유지). 테스트 하네스·`node_modules/` 는 저장소 밖/`.gitignore` 대상. 2026-12-29 브리지 확장(`?q=` · `verseKey` · `limit 500` · `{ version, tracks }` · `onTrackWritten`) 후 새 단위 하네스 30건 PASS + 기존 DMP 회귀 40건 PASS 유지(테스트 하네스는 저장소 밖 임시 · 후처리 삭제).

**Custom Claim (라이브 상태 2026-12-19)**

- 관리자 계정(uid `GxYJK9QReLYWOZitfF7i5iLonmH2`)에 `{"admin": true, "roles": ["user", "admin"]}` 실제 설정·재조회 PASS. 앱의 `user_profile/{uid}.roles` 와 서버 Functions·Firestore 규칙 모두 **ID 토큰의 custom claim(`admin: true`)** 만 본다(2026-12-19 이메일 비교 제거).

```bash
python3 scripts/firebase_set_admin_claim.py --get --email admin@example.com
python3 scripts/firebase_set_admin_claim.py --set --dry-run --email admin@example.com
python3 scripts/firebase_set_admin_claim.py --set --email admin@example.com
python3 scripts/firebase_set_admin_claim.py --verify --email admin@example.com
# 또는 환경변수: ADMIN_EMAIL=admin@example.com python3 scripts/firebase_set_admin_claim.py --get
```

**Storage CORS (라이브 상태 2026-12-19)**

- 버킷 `joshua-24f46.firebasestorage.app` 에 `origin: ['https://githubjoshuapark.github.io', 'http://localhost:*', 'http://127.0.0.1:*']` · `method: [GET, HEAD, OPTIONS]` · `responseHeader: [Content-Type, Content-Length, Accept-Ranges, Range, Cache-Control, ETag]` · `maxAgeSeconds: 3600` 적용 · `--verify` PASS.

```bash
python3 scripts/firebase_storage_cors.py --get
python3 scripts/firebase_storage_cors.py --set --dry-run
python3 scripts/firebase_storage_cors.py --set
python3 scripts/firebase_storage_cors.py --verify
```

**Functions 배포 — GitHub Actions(자동) · 로컬 맥(수동)**

- **자동(권장)**: `main` 에 `functions/**`·`firebase.json`·`.firebaserc`·워크플로우가 푸시되면 `.github/workflows/deploy-functions.yml` 이 배포한다. **처음 1회 저장소 소유자가** GitHub 저장소 → **Settings → Secrets and variables → Actions → New repository secret** 에서 Name `FIREBASE_SERVICE_ACCOUNT_JOSHUA_24F46`, Value 에 서비스 계정 키 JSON(`joshua-24f46-adminsdk.json`) 내용 전체를 등록한다(소유자 전용 메뉴이므로 에이전트는 열지 않는다). 시크릿이 없으면 배포 단계만 건너뛰고 `::warning::` + Step Summary 안내를 남긴다. 수동 실행은 Actions 탭 → `Deploy Firebase Functions` → `Run workflow`.
- **보안 규칙 3종 자동 배포(2026-12-20)**: 같은 시크릿·Node 22·`google-github-actions/auth@v2` 패턴으로 `deploy-firestore-rules.yml`(Firestore) · `deploy-storage-rules.yml`(Storage) · `deploy-rtdb-rules.yml`(RTDB)가 각각 독립 워크플로우로 돈다 — 트리거 `paths`와 `concurrency` 그룹이 워크플로우마다 달라 서로 충돌하지 않는다(`cancel-in-progress: false` · `workflow_dispatch` 포함). 수동 실행은 Actions 탭 → `Deploy Firestore Rules` / `Deploy Storage Rules` / `Deploy RTDB Rules` → `Run workflow`.
- **로컬 맥(수동)**: Node 22 이상에서 `npm install -g firebase-tools` → `firebase login` → 저장소 루트에서

```bash
cd functions && npm ci && cd ..
firebase deploy --only functions --project joshua-24f46 --force
# 개별 함수: firebase deploy --only functions:adminHealth,functions:syncAdminClaim --project joshua-24f46 --force
```

- 2nd Gen Functions 배포는 **Blaze 요금제(종량제)** 와 Cloud Build · Artifact Registry API 가 필요하다. Spark(무료) 플랜이면 배포가 거절되며 이때는 Functions 골격·스크립트·워크플로우만 유지한다.
- Firebase CLI `@latest`(v16+)는 Node `>=22` 를 요구한다(워크플로우는 setup-node `22` · Functions 런타임 `nodejs22` — 2026-12-19 Node.js 20 decommission 대응). 시크릿 `FIREBASE_SERVICE_ACCOUNT_JOSHUA_24F46` 은 2026-12-19 등록 확인됨.
- 인증 키 탐색은 규칙 스크립트와 동일: `--credentials` → `GOOGLE_APPLICATION_CREDENTIALS` → `~/.config/firebase/joshua-24f46-adminsdk.json`. 키·토큰은 저장소에 커밋하지 않으며 워크플로우에는 시크릿 참조만 둔다.

---

## 6. 추가 → 검증 → 배포 워크플로우 (요약)

세부 실행은 스킬이 정본이다.

| 단계 | 무엇을 | 정본 |
|---|---|---|
| 1 | `data/dashboard.json` 수정(또는 타 프로젝트 배포 반영) | `update-dashboard-and-validate` 스킬 1~3단계 |
| 2 | `python3 scripts/validate_tokens.py` 0건 + JSON 파싱 확인 | 같은 스킬 4단계 |
| 3 | `npm run typecheck && npm run build` → `npm run preview`(dist) 390×844 로컬 검증 | `verify-mobile-390` 스킬 |
| 4 | `dev` 브랜치에 커밋·푸시 → **`dev → main` PR 생성**(소유자가 확인 후 머지·배포) | `01-deploy-and-verify.md` C, `verify-mobile-390` 스킬 5~6단계 |
| 5 | 원격 MD5 · 라이브 HTTP 200 · 390×844 라이브 검증 | `verify-mobile-390` 스킬 6단계 |
| 6 | UI 문구를 바꿨다면 i18n 후속 절차(JSON 갱신 → `--bump --embed --deploy --verify` → `validate_i18n.py --all`) | §3.6·§5.3, `00-design-ui.md` §12 |

다른 프로젝트(`DailyEnglishExpress`, `JoshuaRun`, `ThreeLinesDiary`, `DailyBibleTouch60`)를 배포했다면 그 프로젝트의 `commitsCount`·`commitSeries`·`lastUpdated`·대응 `timeline` 항목을 동기화한 뒤 이 대시보드를 재배포한다(같은 스킬 2·7단계).

### 6.1 브랜치·PR·배포 워크플로우 (Headquarter · 2026-12-19~)

이 저장소는 Firebase `Joshua`(`joshua-24f46`)를 공용으로 사용하는 프로젝트들(《Pickle Projects Dashboard》 · 《Daily Express》 `DailyEnglishExpress` · 《세 줄 일기》 `ThreeLinesDiary`)의 백엔드(Functions · Firestore/Storage/RTDB 보안 규칙 · 운영·동기화 스크립트 · 공통 복사용 `assets/` 모듈)를 총괄 관리하는 **Headquarter(중앙 허브)** 다. 작업은 `DailyBibleTouch60`과 같은 `dev` → PR → `main` 흐름으로 진행한다(규칙 정본: `.agents/rules/01-deploy-and-verify.md` C).

| 단계 | 누가 | 무엇을 |
|---|---|---|
| 1. 작업 | 에이전트 | 항상 **`dev` 브랜치**에서만 작업하고 `git push origin dev` 한다. **`main` 직접 커밋·푸시 금지.** 셸 푸시가 막히면 GitHub 웹 업로드도 `https://github.com/GithubJoshuaPark/pickle-prjs-dash-board/upload/dev`(하위 폴더 `/upload/dev/data` 등)로 **`dev`에만** 올린다 — `/upload/main`은 쓰지 않는다 |
| 2. PR | 에이전트 | 작업 완료 후 **`dev → main` Pull Request 생성**까지 올린다. `gh pr create --base main --head dev …`, 막히면 브라우저 `https://github.com/GithubJoshuaPark/pickle-prjs-dash-board/compare/main...dev`. PR 본문에 변경 파일·커밋 해시·검증 결과(raw MD5 · HTTP 200)를 적는다 |
| 3. 머지·배포 | 소유자(Joshua) | PR을 확인한 뒤 `main`으로 머지한다. 머지되면 GitHub Actions `Deploy to GitHub Pages`(`.github/workflows/deploy-pages.yml`)가 `npm ci` → `npm run typecheck` → `npm run build` → `upload-pages-artifact@v3`(`path: dist`) → `deploy-pages@v4`로 Pages 에 배포하고, `functions/**`·`firebase/**`·`firebase.json`·`.firebaserc`·워크플로우 파일이 바뀐 경우 해당 Firebase 워크플로우(`Deploy Firebase Functions` · `Deploy Firestore Rules` · `Deploy Storage Rules` · `Deploy RTDB Rules`)가 함께 돈다. **에이전트는 PR을 머지하지 않고 배포도 하지 않는다** |
| 4. 역머지 | 에이전트 | 소유자가 배포 완료를 알리면 `git fetch origin && git checkout dev && git merge origin/main && git push origin dev`로 `main → dev`를 머지해 다음 작업을 준비한다 |

- 검증 시점: `dev`에 올린 직후에는 `raw.githubusercontent.com/GithubJoshuaPark/pickle-prjs-dash-board/dev/<path>`로 HTTP 200·MD5를 확인하고, `main` 기준 raw·라이브 Pages는 머지·배포 뒤에 확인한다(§6 5단계, 규칙 E).
- Pages Source 가 **GitHub Actions** 로 설정돼 있어야 `deploy-pages.yml` 이 배포에 성공한다(기존 main 브랜치 배포 설정이면 소유자가 Settings → Pages → Source 를 GitHub Actions 로 바꾼다 — 소유자 메뉴는 열지 않는다).
- `main`은 항상 배포 가능한 상태로 둔다(변경은 PR로만 들어온다). `commitsCount`는 실제 `main` 커밋 수를 센다.

---

## 7. 로컬 실행 명령 (git clone 직후)

```bash
git clone https://github.com/GithubJoshuaPark/pickle-prjs-dash-board.git
cd pickle-prjs-dash-board
git checkout dev   # 작업 브랜치는 dev (main 은 배포 전용 — 직접 커밋 금지, §6.1)

# ── 대시보드 앱 (React 19 + Vite 6 + TypeScript · Node 22) ──
npm ci && npm run dev        # Vite 개발 서버 → http://localhost:5173/pickle-prjs-dash-board/
npm run typecheck && npm run build   # tsc --noEmit(0 errors) + vite build → dist/
npm run preview              # dist/ 미리보기 → http://localhost:4173/pickle-prjs-dash-board/

# 명사형 토큰화 검증 (기본 경로: data/dashboard.json)
python3 scripts/validate_tokens.py

# UI i18n 검증 (3개 프로젝트)
python3 scripts/validate_i18n.py --all

# Firebase 보안 규칙 관리 (선택 — google-auth 필요, 서비스 계정 키는 저장소 밖에 둔다)
pip install google-auth
python3 scripts/firebase_firestore_rules.py --diff      # firebase/firestore.rules vs 라이브
python3 scripts/firebase_firestore_rules.py --dry-run   # 배포 전 검증(라이브 변경 없음)
# python3 scripts/firebase_firestore_rules.py --deploy --yes   # 실제 반영
# python3 scripts/firebase_storage_rules.py  --diff|--dry-run|--deploy --yes
# python3 scripts/firebase_rtdb_rules.py     --diff|--dry-run|--deploy --yes

# Custom Claim(admin) · Storage CORS (같은 서비스 계정 키 사용)
python3 scripts/firebase_set_admin_claim.py --get --email admin@example.com
python3 scripts/firebase_set_admin_claim.py --set --email admin@example.com
python3 scripts/firebase_storage_cors.py --verify
python3 scripts/firebase_storage_cors.py --set --dry-run

# Firebase Functions (2nd Gen · Admin 가드) — 문법 확인 · 배포(로컬 맥 · firebase-tools · Blaze 플랜 필요)
node --check functions/index.js
# (cd functions && npm ci) && firebase deploy --only functions --project joshua-24f46 --force
```

- Node 22 이상(CI·`deploy-pages.yml` 은 Node 22 · `cache: npm` · `npm ci`). Python 스크립트는 표준 라이브러리만 쓴다(`google-auth` 는 Firebase 규칙 관리에만 필요).
- `index.html` · `src/**` 가 정본 소스이고 `dist/` 는 빌드 산출물이다(`.gitignore`). 화면을 고치면 `src/` 를 수정하고 `npm run typecheck && npm run build` 를 통과시킨 뒤 커밋한다.
- `data/*.json` 을 고치면 `public/data/` 의 같은 파일도 같은 내용으로 맞춘다. `data/pickle-prjs-dash-board_i18n.json` 은 `useRtdbI18n.ts` 가 빌드 번들로 import 하므로 `npm run build` 재빌드가 내장 사본 갱신에 해당한다(`--embed` 대상 아님).
- i18n 참조 스캔 대상은 `index.html` + `src/**/*.{ts,tsx}` 다(`scripts/validate_i18n.py` `PROJECTS['pickle-prjs-dash-board'].scan`, `embed_html` 은 빈 목록).
- 로컬에서 GitHub API는 CORS 없이 동작하지만 레이트 리밋(인증 없음, IP당 시간당 60회)에 걸리면 상단 동기화 문구가 `캐시 데이터 표시 중`으로 바뀐다.
- 검증 스크립트·스크린샷은 저장소 밖(`/tmp` 또는 워크스페이스 임시 폴더)에 두고 커밋하지 않는다.

---

## 8. 알려진 제약 · 주의

- **`main` 직접 커밋 금지**: 모든 작업은 `dev`에서 하고 `dev → main` PR로만 `main`에 반영한다(§6.1, `.agents/rules/01-deploy-and-verify.md` C). PR 머지·배포는 소유자 몫이다.
- **커밋 수는 추정하지 말 것**: `commitsCount`는 GitHub API의 실제 `main` 커밋 수로 맞춘다(스킬 2단계 레시피). 손으로 적으면 실제와 어긋난 적이 있다.
- **빈 저장소 필터**: `syncGitHubLive`가 받아 온 저장소 중 `r.size === 0`인 저장소(`Joshua-run-by-gemini` 등)는 커밋 조회를 건너뛴다. 이 규칙(`if (!r.size) continue;`)을 제거하지 않는다.
- **`DailyBibleTouch60`은 비공개**: `visibility: "private"`을 유지해야 카드 테두리·자물쇠·Git 버튼 숨김이 적용된다.
- **PWA 아이콘/스플래시 교체**: 홈 화면에 추가한 앱은 기존 아이콘을 지우고 다시 추가해야 새 아이콘이 보인다(사용자 안내 문구).
- **인증 관련 제약**: Google 팝업은 라이브에서 Google 계정 화면까지 정상 동작(로컬 127.0.0.1 은 승인 도메인 밖이라 실패). 팝업 사용 중 Chrome COOP 콘솔 한 줄은 SDK 내부 동작이다. `user_profile/{uid}` 쓰기는 보안 규칙 게시 전까지 `permission-denied`로만 기록된다. auth 세션(IndexedDB)은 `🧹 로컬 캐시 초기화` 대상이 아니다.
- **문서 이중 관리 금지**: 디자인·배포 규칙을 이 문서에 다시 적지 않는다. `.agents/rules/`가 정본이고 이 문서는 링크만 건다.
- **Firebase 규칙 관리 제약**: 서비스 계정은 Firebase Rules API `projects.test`(`firebaserules.rulesets.test`) 권한이 없어 `--dry-run` 의 원격 구문 검증이 `SKIP` 으로 표시된다(로컬 구조 점검으로 대체). 실제 구문 오류는 `--deploy` 의 새 ruleset 생성 단계에서 400으로 막히고 release 는 바뀌지 않는다. RTDB 규칙 파일은 `//` 주석을 포함한 콘솔 원문을 그대로 보존한다.
- **Pages Source = GitHub Actions**: `.github/workflows/deploy-pages.yml` 은 `upload-pages-artifact@v3` → `deploy-pages@v4` 로 `dist/` 를 배포한다. 저장소 Settings → Pages → Source 가 **GitHub Actions** 로 되어 있어야 반영되며, 소유자 메뉴이므로 에이전트는 열지 않는다.
- **`data/` ↔ `public/data/` 동기**: 루트 `data/*.json` 이 정본이고 `public/data/*.json` 은 dist 정적 사본이다 — 둘이 다르면 RTDB/Firestore 미적재 시 옛 내용이 보인다.
- **Firebase Functions 배포 제약**: Functions 소스는 `functions/**`·`firebase.json`·`.firebaserc`·워크플로우 파일이 `main` 에 푸시될 때만 GitHub Actions 가 배포한다. 저장소 시크릿 `FIREBASE_SERVICE_ACCOUNT_JOSHUA_24F46` 이 없으면 배포를 건너뛰고 안내 로그만 남긴다. 2nd Gen 은 Blaze 요금제가 필요하고, Custom Claim 은 설정 후 클라이언트 토큰 갱신(`getIdToken(true)`/재로그인)이 있어야 토큰에 실린다.
