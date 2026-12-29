# 🚀 Pickle Projects Dashboard (`pickle-prjs-dash-board`)

Joshua님의 **지식 증강 → 경험·직관 기반 프로젝트 생성·고도화 → 도파민 충전과 누림** 여정을 한눈에 확인하는 개인용 모바일 우선 대시보드입니다.

- **공개 URL**: https://githubjoshuapark.github.io/pickle-prjs-dash-board/
- **저장소**: https://github.com/GithubJoshuaPark/pickle-prjs-dash-board (작업 `dev` → `dev → main` PR → 소유자 머지·배포)
- **라이선스**: MIT (`LICENSE`) — 소스는 누구나 열람·fork·clone 할 수 있습니다.

---

## 1. 핵심 기능

- **요약 (Summary)**
  - 상단 **KPI 알약 1줄**: `여정 일수(D+N)` · `프로젝트 (N)` · `누적 커밋`
  - **프로젝트 1줄 카드 목록** + 좋아요 ❤️ 필터. `visibility: "private"` 프로젝트(`DailyBibleTouch60`)는 빨강 테두리와 🔒 배지로 표시
  - `▶ 일정 · 주간 통계` 접힘: **Apple 캘린더 일정 카드**(`#calCard`) · **7일 주간 학습 통계**(`#weeklyChartCard`)
  - `▶ 학습 · Task` 접힘: `지식 · 학습 내역`(분류 필터, 5건 페이지네이션) · `진행 Task`(상태 필터, 5건 페이지네이션)
- **시계열 (Timeline)**: 2026-12-03부터 현재까지의 프로젝트·학습 마일스톤과 **GitHub 실시간 커밋**(10분 TTL)을 필터(`전체` / `프로젝트` / `학습·묵상` / `실시간 커밋` / `❤️ 좋아요`)로 조회. 10건 페이지네이션
- **프로젝트 상세 시트**: `summary`, 최근 7일 커밋 추이 SVG + 목표 진척 바(`goalProgress`), 핵심 구현(상위 3개 + 더보기), 다음 고도화 포인트, `공개 페이지 열기`, 공개 프로젝트에만 보이는 GitHub `Git` 버튼, 좋아요, 인식표 키 복사(`[PKL:PRJ:id] 제목`)
- **더보기 시트**: UI 언어 `한 / En`, 글씨체(`FontSelect`), 글자 크기(`PickleFontSize`), 테마(☀️/🌙), 대시보드 링크 복사, `📲 앱 설치 안내`(홈 화면 추가 안내 시트 — iOS·Android 브라우저별 순서 · `🔗 현재 주소 복사` · `beforeinstallprompt` 원클릭 설치 · standalone 배지, PR #25), GitHub 실시간 커밋 새로고침, dashboard.json 내려받기, `🧹 로컬 캐시 초기화`(스냅샷·라이브 캐시만 삭제, 설정·좋아요·글씨체·로그인 세션은 보존), 맨 아래 **계정 1줄 블록**(비로그인: `🔐 로그인 / 회원가입` / 로그인: 이메일 + `admin` 배지 + `로그아웃` — 실수로 로그아웃이 눌리지 않도록 시트 맨 아래)
- **로그인 / 회원가입 (Firebase Auth, 2026-12-19)**: 바텀 시트 하나에 `로그인 | 회원가입` 세그먼트 · `Google로 계속하기`(공식 4색 G) · 이메일/비밀번호 · `비밀번호를 잊으셨나요?` 재설정 뷰. **Google 로그인은 로그인·회원가입 탭 어느 쪽에서 눌러도 성공 즉시 로그인 완료**(세션 유지 · 인증 메일 없음 · `user_profile/{uid}`에 `isEmailVerified:true` · `joinedDt`(최초 생성) · `latestLoginDt` · `roles` 기록). **이메일/비밀번호 회원가입**은 `user_profile/{uid}`에 `{ isEmailVerified:false, joinedDt, roles, email, updatedAt }` 생성 → 인증 메일 발송 → 즉시 `signOut` 후 **로그인 탭으로 전환** + 안내 토스트. 미인증 이메일 로그인은 즉시 `signOut` + 유리 토스트 **`이메일 인증 필요`** + `인증 메일 다시 보내기`, 인증 완료면 `isEmailVerified:true` · `latestLoginDt` 기록 후 로그인 완료. `roles`는 ID 토큰 Custom Claim `admin === true`면 `['user','admin']`, 아니면 `['user']`(로그인 시 `getIdTokenResult().claims.admin`). Google 팝업은 차단 시 리디렉트로 폴백하고, 팝업이 Google 계정 화면으로 넘어간 뒤 닫혀도(COOP) 포커스 복귀·상한 감지로 취소 처리합니다
- **인앱 브라우저 가드 (`assets/inapp-browser-guard.js`, `window.InAppBrowserGuard`, 2026-12-19)**: 카카오톡·NAVER·Instagram·Facebook·LINE·Android WebView 처럼 Google 로그인이 403 `disallowed_useragent` 로 막히는 인앱 브라우저가 감지되면 로그인 모달 상단에 안내 배너를 띄웁니다(`renderBanner`, 액션 버튼 행 `.inapp-guard-actions` 가운데 정렬) — Android `🌐 외부 브라우저로 열기`(`kakaotalk://web/openExternal?url=…` 또는 `intent://…` Chrome) · `🔗 링크 복사`, iOS `🔗 링크 복사` + `우측 하단 ··· → Safari로 열기` 안내. 인앱에서는 Google 버튼이 403 대신 토스트로 막히고 이메일/비밀번호 로그인은 그대로 됩니다. 프로젝트 ID·DOM 에 묶이지 않은 범용 API(`detect` · `buildExternalUrl` · `openExternal` · `copyUrl` · `renderBanner`)라 다른 프로젝트에 파일 하나만 복사해 씁니다
- **공통 유리 토스트 (`assets/pickle-toast.js`, `window.PickleToast`)**: `PrjBtnStyle` 결의 반투명 유리(`backdrop-filter`) + 상태별 아이콘(`info` / `success` / `warning` / `error`) + 라이트/다크 자동 대응 + 하단 safe-area. 기존 토스트 호출은 모두 `PickleToast.show()`로 통합되어 다른 프로젝트에서도 그대로 재사용합니다
- **WebP 이미지 압축 (`assets/image-compress.js`, `window.PickleImageCompress`, 2026-12-19)**: 브라우저 순수 JS(의존성 0). `compressImage(file, opts)` / `compressImages(files, opts)` — 기본 `maxDim 1600` · `mimeType image/webp` · `quality 0.82` · `maxBytes 350KB` · `minQuality 0.55`, 목표 용량을 넘으면 품질을 단계 하향하고 WebP 미지원 브라우저는 `image/jpeg` 로 폴백합니다. 반환은 `{ blob, fileName, mimeType, width, height, originalBytes, compressedBytes, ratio }`. 파일 하나만 복사해 다른 프로젝트에서 그대로 씁니다
- **기기 IndexedDB 이미지 캐시 (`assets/image-cache.js`, `window.PickleImageCache`, 2026-12-19)**: 같은 기기에서 이미 받은 사진 Blob 을 IndexedDB(`configure({dbName, storeName, maxEntries})`)에 보관해 재방문 시 네트워크 다운로드 0으로 `URL.createObjectURL(blob)` 을 돌려줍니다. `put` · `get` · `resolve(key, fetcher, meta)` · `remove`/`removeMany` · `clear` · `stats` · `revoke`. IndexedDB 불가 환경은 메모리 Map 폴백. 《세 줄 일기》는 `tld_image_cache_v1` 로 사용합니다
- **이모지 데코레이터 (`assets/emoji-decorator.js`, `window.PickleEmojiDecorator` · `window.getStringAndReturnStringWithImoziesAsManyAsPossible`, 2026-12-20)**: 의존성 0 공통 모듈 — 한/영/일 키워드 사전 1,579개(일상·신앙·가족·업무·집수리·감정·날씨·음식·취미 등 10분류)로 문장에 어울리는 이모지를 풍성하게 붙입니다. `density: 'max'`(기본 · 풍성하게) / `'balanced'`(적당히), 이미 같은 이모지가 바로 옆에 있으면 중복 삽입하지 않고 줄 끝에 감정·분위기 이모지를 보강합니다. `openPopup({targetEl, onApply, title, lang})`은 390px 우선 극단적 단순 팝업(입력 textarea prefill → 즉시 미리보기 → `풍성하게/적당히` 토글 1개 → `적용`/`취소`, 라이트/다크 자동 `data-theme`/`body.dark`/`prefers-color-scheme`, `overflow-x: hidden`, `touch-action: pan-y`)이고 `적용` 시 `targetEl.value` 반영 + `input`·`change` 이벤트를 발생시켜 자동 저장까지 잇습니다. `attachTrigger(el, opts)`로 버튼에 바로 붙일 수 있습니다. 《세 줄 일기》의 유리판 카드 `✨` 버튼·`write.html` `✨ 이모지` 버튼이 이 모듈을 씁니다(두 저장소 동일 MD5). 파일 하나만 복사해 다른 프로젝트에서 그대로 씁니다
- **사전 토큰화 검색 · 코사인 유사도 (`assets/text-similarity.js`, `window.PickleTextSimilarity`, 2026-12-20)**: 의존성 0 공통 모듈 — 한국어 조사·어미 경량 정리 + 한글 2글자 바이그램 + 영문 소문자 + 숫자 토큰화, 역인덱스(`token → Map<id, tf>`) TF-IDF 검색(`search`, 키워드·날짜), 1건 증분 `upsert`/`remove`, 공통 토큰 후보만 추리는 `findSimilar(targetId, {topK, minScore})` 코사인 유사도. 《세 줄 일기》가 지난 일기 1,000건+ 점진 로딩·검색·닮은 기록 칩과 《여백의 기록》 `이어서 읽기 · 비슷한 여백`에 사용합니다(두 저장소 동일 MD5). 파일 하나만 복사해 다른 프로젝트에서 그대로 씁니다
- **모바일 & PWA**: 390px 모바일 우선 설계, 더블 탭 확대 방지, 홈 화면 아이콘 4종, iOS 네이티브 스플래시 12종(light/dark × 6해상도) + 앱 내 2단 스플래시, `PrjBtnStyle` 투명 유리 버튼
- **Firebase 데이터 캐시(2026-12-19)**: `localStorage` `pickle-dash:data-cache-v1`(즉시 렌더) → Firestore `dashboard/current` (metaKey 비교·1회 읽기) → 실패/미적재 시 `data/dashboard.json` 정적 폴백. 적재는 `scripts/sync_firebase_dashboard.py`(`--dry-run` 지원 · contentHash 같으면 건너뜀)
- **UI i18n (2026-12-19)**: UI 문구 정본은 `data/pickle-prjs-dash-board_i18n.json`(ko/en 116키 · version 2)이고 `assets/rtdb-i18n.js`가 ① 기기 `localStorage` 캐시(`pickle-prjs-dash-board_i18n_v1`) 동기 로드 → ② Firebase RTDB `/i18n/pickle-prjs-dash-board` 버전 비교 후 최신 strings → ③ `./data/pickle-prjs-dash-board_i18n.json` 정적 폴백 → ④ 빌드 번들 사본(`useRtdbI18n.ts`가 `data/pickle-prjs-dash-board_i18n.json`을 import) 순으로 적용한다. 검증·RTDB 동기화 스크립트 `scripts/validate_i18n.py`·`scripts/sync_rtdb_i18n.py`(요청하신 `--validate`·`--bump`·`--diff`·`--deploy`·`--verify`·`--embed`)는 3개 프로젝트 공용이며 `DailyEnglishExpress`·`ThreeLinesDiary`에도 같은 사본이 있습니다.
- **Firebase 보안 규칙 관리(2026-12-19)**: `firebase/` 의 3개 파일(Firestore · Storage · RTDB 라이브 규칙 백업)과 `scripts/firebase_*_rules.py` 3종(`--get` / `--pull` / `--diff` / `--dry-run` / `--deploy --yes`). 자세한 사용법은 아래 §6
- **Firebase Functions(Admin 가드 · 《세 줄 일기》 글 사진) · Custom Claim · Storage CORS(2026-12-19 · 2026-12-22)**: `functions/` 2nd Gen Callable `adminHealth` · `syncAdminClaim`(리전 `asia-northeast3`, `admin: true` Custom Claim 전용 `requireAdmin` 가드 · 런타임 `nodejs22`) + 《세 줄 일기》(《여백의 기록》) 긴 글 인라인 사진 `uploadEssayImage` · `deleteEssayImages` · `updateEssayImageVisibility`(이메일 인증 사용자 · 경로/소유권 서버 강제) + `firebase/storage.rules` 글 사진 클라이언트 직접 쓰기 전면 차단(`allow write: if false` · Step 4-c, Functions 경유 일원화) + Firestore 삭제 트리거 `onEssayDeleted`(고아 이미지 자동 정리) + `firebase.json` · `.firebaserc` + Firebase 자원별 배포 워크플로우 4종(`deploy-functions.yml` Functions · `deploy-firestore-rules.yml` · `deploy-storage-rules.yml` · `deploy-rtdb-rules.yml` — main 푸시 시 자동 배포) + `scripts/firebase_set_admin_claim.py`(claim `--get` / `--set` / `--verify`) · `scripts/firebase_storage_cors.py`(CORS `--get` / `--set` / `--verify`). 자세한 사용법은 아래 §7

---

## 2. 아키텍처 & 데이터 흐름

```mermaid
flowchart LR
  U[사용자 브라우저] -->|즉시 렌더| LS[(localStorage pickle-dash:data-cache-v1)]
  U -->|1회 읽기 · metaKey 비교| FS[(Firestore dashboard/current)]
  U -->|정적 폴백| JSON[data/dashboard.json]
  U -->|10분 TTL 실시간 조회| GH[GitHub 공개 REST API]
  JSON -.->|sync_firebase_dashboard.py| FS
  JSON --> UI[요약 · 시계열 · 상세 시트]
  FS --> UI
  GH --> UI
```

- **React 19 + Vite 6 + TypeScript** 앱입니다(2026-12-20 Step 5에서 라이브 전환 완료). 정본 소스는 유일한 Vite 엔트리 `index.html`(`<div id="root">` + `/src/main.tsx` · OG/Twitter·PWA 메타 · 첫 페인트 테마 스크립트)과 `src/**`(`App.tsx` · `components/` · `hooks/` · `styles/` · `types/` · `config/`)입니다. `npm run build`가 `dist/`(`index.html` + `assets/index-<hash>.js` · `css` + `public/` 정적 자산 미러)를 만들고, `.github/workflows/deploy-pages.yml`이 `dist/`를 GitHub Pages로 배포합니다. **자동 스탬프 Service Worker**(`public/sw.js` → `dist/sw.js`)가 `dashboard-sw-YYYYMMDD-HHmmss-shortSha` 캐시 이름으로 앱 셸·정적 자산을 캐시합니다(`CACHE_NAME` 은 빌드 시 `vite.config.ts` 의 `sw-cache-version` 플러그인이 자동 주입 · 수동 범프 불필요 · `activate` 는 `dashboard-sw-*` 캐시만 정리). 데이터 캐시는 `localStorage` → Firestore `dashboard/current` → 정적 폴백입니다. 루트 `assets/`(공통 복사용 모듈 카탈로그)·`data/`(정본 JSON)은 다른 프로젝트를 위해 보존합니다.
- 모든 데이터는 `data/dashboard.json` 한 파일(`meta` · `projects` · `learning` · `tasks` · `timeline` · `calendarEvents` · `weeklyLearning`)에 모읍니다.
- 상세 스키마·DOM ID·`localStorage` 키는 [`AGENTS.md`](AGENTS.md)가 정본입니다.

---

## 3. 디렉터리 구조

```text
pickle-prjs-dash-board/
├── index.html                 # ★ 유일한 Vite 엔트리 (OG/Twitter · PWA 메타 · iOS 스플래시 12종 · 첫 페인트 테마 스크립트 + #root + /src/main.tsx)
├── package.json               # React 19 · Vite 6 · TypeScript 5.7 · scripts dev/build/typecheck/preview
├── package-lock.json          # npm ci 잠금 (CI · deploy-pages.yml)
├── tsconfig.json              # strict · jsx react-jsx · noEmit · include ["src"]
├── vite.config.ts             # base '/pickle-prjs-dash-board/' · build.outDir 'dist'
├── src/                       # ★ React + TypeScript 소스
│   ├── main.tsx               # createRoot(#root) · 스타일 import (dashboard→font-size→prj-btn→font-select→pwa-install→styles)
│   ├── App.tsx                # 탭·검색·좋아요·GitHub 라이브 커밋·접힘·시트·토스트 조합
│   ├── components/            # Header · HeroKpis · ProjectsSection · DetailSheet · TimelineSection · ExtraLists · CalendarChart · WeeklyChart · MoreSheet · AuthModal · InAppGuard · KeyCopyToast · PwaSplash · PwaInstallSheet · FontSelectModal · FontSizeToggle
│   ├── hooks/                 # useAuth · useDashboardData · useFontSelect · useFontSize · useKeyCopy · usePrjBtnStyle · usePwaInstall · useRtdbI18n · useTheme
│   ├── styles/                # dashboard.css · font-size.css · prj-btn.css · font-select.css · pwa-install.css
│   ├── types/                 # dashboard.ts · globals.d.ts
│   ├── config/firebase.ts     # 공개 웹 설정(joshua-24f46) · Firestore REST · RTDB /i18n 주소
│   └── styles.css             # Gaegu 기본 --app-font
├── public/                    # Vite 정적 자산 — 빌드 시 dist/ 로 그대로 복사
│   ├── sw.js                  # Service Worker (CACHE_NAME 은 빌드 시 'dashboard-sw-YYYYMMDD-HHmmss-shortSha' 자동 주입 · 기본값 dashboard-sw-dev)
│   ├── assets/                # 루트 assets/ 미러 (공통 모듈 13종 + og-thumbnail.png + splash/ 12종)
│   └── data/                  # 루트 data/ 미러 (dashboard.json · pickle-prjs-dash-board_i18n.json)
├── firebase.json              # Firebase CLI 설정 (functions · firestore · storage · database 규칙 경로)
├── .firebaserc                # 기본 프로젝트 joshua-24f46
├── functions/                 # Firebase Functions 2nd Gen (nodejs22 · asia-northeast3)
│   ├── index.js               # requireAdmin · adminHealth · syncAdminClaim · uploadEssayImage · deleteEssayImages · updateEssayImageVisibility · onEssayDeleted
│   ├── package.json           # firebase-admin ^12.7.0 · firebase-functions ^6
│   ├── package-lock.json      # npm ci 잠금
│   └── .gitignore             # node_modules/ · 로그 · .env 제외
├── .github/workflows/
│   ├── ci-vite.yml            # dev push · main PR → Node 22 npm ci → typecheck → build (검증 전용)
│   ├── deploy-pages.yml       # main push · workflow_dispatch → npm ci → typecheck → build → Pages artifact(dist) 배포
│   ├── deploy-functions.yml   # main 푸시(functions/** · firebase.json · .firebaserc · 워크플로우) 시 Functions 자동 배포
│   ├── deploy-firestore-rules.yml  # main 푸시(firebase/firestore.rules · firebase.json · .firebaserc · 워크플로우) 시 Firestore 규칙 자동 배포
│   ├── deploy-storage-rules.yml    # main 푸시(firebase/storage.rules · firebase.json · .firebaserc · 워크플로우) 시 Storage 규칙 자동 배포
│   └── deploy-rtdb-rules.yml       # main 푸시(firebase/database.rules.json · firebase.json · .firebaserc · 워크플로우) 시 RTDB 규칙 자동 배포
├── data/                      # ★ 정본 데이터 (보존 · public/data/ 와 같은 내용 유지)
│   ├── dashboard.json         # 프로젝트·학습·Task·타임라인 통합 데이터
│   └── pickle-prjs-dash-board_i18n.json  # UI i18n 정본 (ko/en 116키 · version 2)
├── firebase/
│   ├── firestore.rules        # Firestore 라이브 보안 규칙 그대로 (백업 · 배포 원본)
│   ├── storage.rules          # Storage 라이브 보안 규칙 그대로 (백업 · 배포 원본)
│   └── database.rules.json    # RTDB 라이브 보안 규칙 그대로 (백업 · 배포 원본)
├── scripts/
│   ├── validate_tokens.py     # 명사형 토큰화 검증·정규화 (표준 라이브러리)
│   ├── sync_firebase_dashboard.py  # dashboard.json → Firestore dashboard/current
│   ├── firebase_rules_common.py    # Firebase 규칙 공통 모듈
│   ├── firebase_firestore_rules.py # Firestore 규칙 관리 CLI
│   ├── firebase_storage_rules.py   # Storage 규칙 관리 CLI
│   ├── firebase_rtdb_rules.py      # RTDB 규칙 관리 CLI
│   ├── firebase_set_admin_claim.py # Auth Custom Claim 관리 CLI (--get / --set / --verify)
│   ├── firebase_storage_cors.py    # Storage 버킷 CORS 관리 CLI (--get / --set / --verify)
│   ├── validate_i18n.py       # 3개 프로젝트 i18n 검증 (--all / --project <id> / --file)
│   └── sync_rtdb_i18n.py      # i18n → RTDB /i18n/{projectId} (--validate / --bump / --diff / --deploy / --verify / --embed)
├── assets/                    # ★ 보존 — 다른 프로젝트가 참조하는 공통 복사용 모듈 카탈로그
│   ├── og-thumbnail.png       # 1200x630 OpenGraph 공유 썸네일
│   ├── firebase-data-cache.js · rtdb-i18n.js · firebase-auth.js · pickle-toast.js · inapp-browser-guard.js
│   ├── image-compress.js · image-cache.js · text-similarity.js · emoji-decorator.js
│   ├── font-select.js · font-size-toggle.js · prj-btn-style.js
│   └── splash/                # iOS 네이티브 런치 이미지 12종 (light/dark)
├── apple-touch-icon.png · icon-192.png · icon-512.png · favicon-32.png · manifest.webmanifest   # 루트 보존 사본 (dist 는 public/ 사용)
├── LICENSE                    # MIT
├── AGENTS.md                  # 로컬 LLM 에이전트 정본 지침서
├── CLAUDE.md                  # AGENTS.md 연결 문서
└── .agents/                   # 규칙(rules) · 실행 레시피(skills)
```

---

## 4. 실행 · 검증 · 배포

```bash
git clone https://github.com/GithubJoshuaPark/pickle-prjs-dash-board.git
cd pickle-prjs-dash-board
git checkout dev   # 작업 브랜치는 dev (main 은 배포 전용)

# 대시보드 앱 (React 19 + Vite 6 + TypeScript · Node 22)
npm ci && npm run dev                # Vite 개발 서버 → http://localhost:5173/pickle-prjs-dash-board/
npm run typecheck && npm run build   # tsc --noEmit (0 errors) + vite build → dist/
npm run preview                      # dist/ 미리보기 → http://localhost:4173/pickle-prjs-dash-board/

# 명사형 토큰화 검증 (0건이어야 통과)
python3 scripts/validate_tokens.py

# UI i18n 검증
python3 scripts/validate_i18n.py --all
```

### 4.1 개발 · 배포 워크플로우 (Headquarter · `dev` → `main`, 2026-12-19~)

이 저장소는 Firebase `Joshua`(`joshua-24f46`)를 공용으로 쓰는 프로젝트들(《Pickle Projects Dashboard》 · 《Daily Express》 `DailyEnglishExpress` · 《세 줄 일기》 `ThreeLinesDiary`)의 백엔드(Functions · Firestore/Storage/RTDB 보안 규칙 · 운영·동기화 스크립트 · 공통 복사용 `assets/` 모듈)를 총괄 관리하는 **Headquarter(중앙 허브)** 입니다.

1. **작업**: 에이전트는 항상 `dev` 브랜치에서만 작업하고 `git push origin dev` 합니다. `main` 직접 커밋·푸시는 금지입니다.
2. **PR**: 작업이 끝나면 `dev → main` Pull Request를 생성합니다(`gh pr create --base main --head dev` 또는 `compare/main...dev`).
3. **머지·배포**: 소유자(Joshua)가 PR을 확인해 `main`으로 머지하면 GitHub Actions `Deploy to GitHub Pages`(`.github/workflows/deploy-pages.yml`)가 `npm ci` → `npm run typecheck` → `npm run build` → `upload-pages-artifact@v3`(`path: dist`) → `deploy-pages@v4`로 배포합니다. `functions/**`·`firebase/**`·`firebase.json`·`.firebaserc`·워크플로우가 바뀐 경우 해당 Firebase 자원 워크플로우(`Deploy Firebase Functions` · `Deploy Firestore Rules` · `Deploy Storage Rules` · `Deploy RTDB Rules`)도 함께 자동 배포합니다.
4. **역머지**: 소유자가 배포 완료를 알리면 `origin/main`을 `dev`로 머지(`main → dev`)해 다음 작업을 준비합니다.

```bash
git fetch origin && git checkout -B dev origin/dev   # 작업 시작
git push origin dev                                   # dev에만 푸시
gh pr create --base main --head dev                   # dev → main PR (머지는 소유자)
# 소유자 머지·배포 완료 알림 뒤
git fetch origin && git merge origin/main && git push origin dev   # main → dev 역머지
```

- 데이터를 고친 뒤에는 `python3 scripts/validate_tokens.py`(자동 정리가 필요하면 `--fix`)를 반드시 실행합니다.
- Firebase `dashboard/current`에도 반영하려면 `pip install google-cloud-firestore` 후 `python3 scripts/sync_firebase_dashboard.py`(`--dry-run`으로 먼저 확인, 인증은 `gcloud auth application-default login` 또는 `--credentials`). Firestore에 시드하지 않았거나 읽기 규칙이 없으면 앱은 자동으로 `data/dashboard.json` 정적 폴백으로 동작합니다.
- 배포는 `.github/workflows/deploy-pages.yml`이 `main` 푸시마다 `dist/`를 GitHub Pages 아티팩트로 올리는 방식입니다. 저장소 **Settings → Pages → Source**가 **GitHub Actions**로 설정돼 있어야 반영되며(소유자 메뉴 · 에이전트는 열지 않습니다), `main`은 소유자가 PR을 머지할 때만 바뀝니다. 머지 후 `data/dashboard.json`이 갱신되거나 새 커밋이 저장소에 올라가면 대시보드 접속 시 자동으로 최신 상태가 반영됩니다.
- `data/*.json`을 고치면 `public/data/`의 같은 파일도 같은 내용으로 맞춥니다(정본은 루트 `data/`, `dist`는 `public/data/` 미러).
- 배포·검증 절차와 디자인 원칙은 `.agents/rules/`와 `.agents/skills/`에 있습니다. 에이전트는 `AGENTS.md`부터 읽습니다.

### 4.2 React 19 + Vite 6 + TypeScript 전환 완료 (Step 1~5 · 2026-12-20)

《Pickle Projects Dashboard》는 2026-12-20 Step 1~5로 **React 19 + Vite 6 + TypeScript** 앱으로 전환을 마쳤습니다. 정본 소스는 `index.html`(유일한 Vite 엔트리) + `src/**`이고, `package.json`(`dev`/`build`/`typecheck`/`preview`) · `package-lock.json` · `tsconfig.json` · `vite.config.ts`(`base: '/pickle-prjs-dash-board/'` · `build.outDir: 'dist'`)가 빌드를 담당합니다. `.github/workflows/ci-vite.yml`은 `dev` push와 `main` 대상 PR마다 Node 22(`cache: npm`) → `npm ci` → `npm run typecheck` → `npm run build` → `test -f dist/index.html` · `dist/sw.js` CACHE_NAME 자동 주입 정규식 검증을 실행하는 검증 전용 CI이고, `.github/workflows/deploy-pages.yml`은 `main` push/`workflow_dispatch`마다 `npm ci` → `npm run typecheck` → `npm run build` → `actions/configure-pages@v5` → `actions/upload-pages-artifact@v3`(`path: dist`) → `actions/deploy-pages@v4`로 GitHub Pages에 배포합니다. `node_modules/` · `dist/` · `.vite/`는 `.gitignore`로 제외합니다.

**Step 2 (2026-12-20 · PR #11)** — 라이브 앱 파일은 그대로 두고 ① `src/types/dashboard.ts`(`data/dashboard.json` · RTDB i18n · `assets/firebase-auth.js` · Firestore 캐시 실제 구조와 일치하는 타입) ② `src/styles/dashboard.css`(기존 `css/dashboard.css` 1,501줄 바이트 그대로 이관, `src/main.tsx`에서 import) ③ `src/config/firebase.ts`(공개 웹 설정 · Firestore REST · RTDB `/i18n` 주소) ④ 핵심 훅 5종 `src/hooks/`(`useTheme` · `useRtdbI18n` · `useAuth` · `useDashboardData` · `useKeyCopy`) ⑤ `src/App.tsx`(5종 훅을 연결한 데이터 · 언어 · 테마 · Auth · 키 복사 상태 미리보기)를 추가했습니다. `index.vite.html`(Vite 미리보기 전용 엔트리)에는 첫 페인트 테마 스크립트와 개구쟁이(Gaegu) 글씨체 링크만 더했습니다. 로컬에서 `npm run typecheck` 0 errors · `npm run build` 성공 · 390×844 실화면(가로 넘침 0px · 콘솔 에러 0건 · 테마/언어 토글 · Firestore 데이터 · RTDB i18n · Auth ready · 키 복사 토스트) 검증을 마쳤고, `validate_tokens.py` 0건 · `validate_i18n.py --all` PASS입니다.

**Step 3 (2026-12-20 · PR #12)** — 라이브 파일(`index.html` · `css/` · `js/` · `assets/` · `data/`)은 그대로 두고, 라이브 바닐라 UI를 `src/components/` 컴포넌트로 분할 이관해 `src/App.tsx`에서 Step 2의 5종 훅과 완전히 연결했습니다. `Header`(브랜드 · 검색 토글 · 공유 · 더보기 · 요약/시계열 탭) · `HeroKpis`(KPI 알약 3종) · `ProjectsSection`(프로젝트 카드 5종 · 비공개 🔒 · 좋아요 필터 · `[PKL:PRJ:…]` 복사) · `DetailSheet`(상세 바텀시트 — 목표 진척 바 · 커밋 추이 SVG · 핵심 구현 더보기 · Git 링크 · 좋아요 · 키 복사) · `TimelineSection`(카테고리 필터 · 실시간 커밋 병합 · 10건 페이지네이션 · 키 복사) · `ExtraLists`(접이식 학습 · Task · 5건 페이지네이션 · 키 복사) · `CalendarChart` + `WeeklyChart`(접이식 Apple 캘린더 일정 · 주간 학습 바 차트) · `MoreSheet`(한/En · 글씨체/글자 크기 자리 · 테마 · 공유 · 새로고침 · JSON 내려받기 · 캐시 초기화 · 맨 아래 계정/로그인/로그아웃) · `AuthModal`(Google · 이메일 로그인/회원가입 · 인증 메일 재전송 · 비밀번호 재설정) · `InAppGuard`(인앱 브라우저 감지 · 외부 브라우저 우회 배너, 버튼 행 가운데 정렬) · `KeyCopyToast`(`#pickleToast` 공용 유리 토스트) · `components/index.ts` · `components/shared.ts` 로 구성했습니다. 로컬에서 `npm run typecheck` 0 errors · `npm run build` 성공 · 390×844 실화면에서 라이브 `index.html`과 요약·일정/주간·학습/Task·상세·시계열·더보기 섹션의 DOM/문구/개수 일치(가로 넘침 0px · 콘솔 에러 0건 · 인앱 KakaoTalk 배너의 가운데 정렬 버튼 행 · 테마/언어/검색/좋아요/페이지네이션/복사 토스트 동작)를 확인했고, `validate_tokens.py` 0건 · `validate_i18n.py --all` PASS입니다. 라이브 공통 스크립트가 주입하던 `PrjBtnStyle` 유리 버튼 스타일 · `PickleFontSize` · `FontSelect` 피커 · PWA 스플래시/매니페스트는 Step 4에서 이관합니다.

**Step 4 (2026-12-20 · PR #13)** — 라이브 파일(`index.html` · `css/` · `js/` · `assets/` · `data/`)은 그대로 두고 ① `public/`에 라이브 `index.html`이 참조하는 정적 자산 전부(`assets/` 전체 — `og-thumbnail.png` · `splash/` 12종 · 런타임에 쓰는 `firebase-auth.js` 포함, `data/dashboard.json` · `data/pickle-prjs-dash-board_i18n.json`, `manifest.webmanifest`, `icon-192.png` · `icon-512.png` · `apple-touch-icon.png` · `favicon-32.png`)를 배치하고 `index.vite.html`에 OG/Twitter 메타 · 매니페스트 · 아이콘 · iOS 스플래시 12종 링크를 라이브와 같게 넣었습니다(루트 절대 경로 — Vite가 `base`를 붙임). `#pwaSplash` 2단 스플래시는 `PwaSplash.tsx`(680ms 페이드아웃 + 380ms 제거 · 2800ms 폴백)로 옮겼습니다. ② 공통 스크립트 3종을 훅·컴포넌트·스타일로 이관했습니다 — `useFontSelect` + `FontSelectModal` + `styles/font-select.css`(`pickle-dash:font-v1` · 7종 · `--app-font`/`--font-scale` · Google Fonts URL), `useFontSize` + `FontSizeToggle`(`.more-font-slot` · `pickle-dash:font-size-step` · 0/+2/+4/+6px · `--fs-delta` 자동 스케일링 · 배지), `usePrjBtnStyle` + `styles/prj-btn.css`(`.prj-btn` 유리 버튼 · 다크 모드 `#authGoogleBtn` · 물 수제비 3중 파동 · G5 솔 음 · React `className` 재작성 후에도 클래스 유지). `scripts/validate_i18n.py`는 glob `scan`을 지원해 Dashboard의 `src/**/*.{ts,tsx}` `t('key')` 참조까지 검증합니다(기존 `index.html`·`js/dashboard-app.js` 스캔 유지). 로컬에서 `npm run typecheck` 0 errors · `npm run build` 성공 · `validate_tokens.py` 0건 · `validate_i18n.py --all` PASS · Vite dev와 `vite preview`(dist) 양쪽 390×844 실화면에서 로컬 404 0건 · 콘솔/페이지 에러 0건 · 가로 넘침 0px · 글씨체/글자 크기/유리 버튼/다크 모드/한·En/스플래시 동작과 라이브 computed style 일치를 확인했습니다.

**Step 5 (2026-12-20 · PR #14)** — 라이브 엔트리를 최종 전환했습니다. ① `index.html`을 `index.vite.html` 내용으로 교체(제목 `Pickle Dashboard — Knowledge, Projects & Momentum`)하고 `index.vite.html` 삭제, `vite.config.ts`의 `rollupOptions.input` 제거. ② 바닐라 전용 파일 `css/dashboard.css` · `js/dashboard-app.js` · `js/dashboard-ui-init.js` 삭제 — `public/` 전체, 루트 `data/` · `assets/`, `scripts/`, `firebase/`, `functions/`, `.github/workflows/deploy-functions.yml`은 보존. ③ `.github/workflows/deploy-pages.yml` 추가와 `package-lock.json` 커밋, `ci-vite.yml` `npm ci` 정렬. ④ `scripts/validate_i18n.py` Dashboard 스캔 = `index.html` · `src/**/*.{ts,tsx}`(내장 사본 검사는 빈 목록 — 번들 import). ⑤ `npm run typecheck` 0 errors · `npm run build`(`dist/index.html`) · `vite preview` 390×844 Playwright(404 0 · 콘솔 에러 0 · 가로 넘침 0px · 핵심 인터랙션 정상) · `validate_tokens.py` 0건 · `validate_i18n.py --all` PASS.

**PR #25 (2026-12-21 · 📲 더보기 PWA 앱 설치 안내)** — 《세 줄 일기》 PR #19의 공용 `PwaInstallSheet`(`src/components/PwaInstallSheet.tsx` · `src/styles/pwa-install.css`)를 복사·연동했습니다. `usePwaInstall` 훅이 `beforeinstallprompt` 캡처(`canNativeInstall` · `promptNativeInstall()`)와 시트 열림 상태를 맡고, 더보기 시트 `📲 앱 설치 안내`(`#menuPwaInstall` · `data-testid="more-pwa-install"`)를 탭하면 더보기를 닫고 `#pwaInstallBackdrop.open`을 엽니다 — `🍎 iOS`↔`🤖 Android` 탭, `🔗 현재 주소 복사`, `beforeinstallprompt` 원클릭 설치, standalone 배지, Esc·배경 클릭 닫기. `pwa-install.css`에 대시보드 팔레트(`--soft`→`--muted`·`--press`→`--accent-soft`)와 바텀시트 밀착(`.pwa-backdrop` `padding: 0`) 호환을 추가했고 `PrjBtnStyle` selector에서 `.pwa-close`·`.pwa-tab`·`.pwa-native-btn`·`.pwa-copy-btn`을 제외했습니다. i18n은 대시보드의 `ko | en` 정책대로 `strings.ko`·`strings.en`에 `morePwaInstall`·`close`·`pwa*` 36키를 더해 116키×2 · version 2로 올리고 RTDB `/i18n/pickle-prjs-dash-board`에 동기화했습니다(컴포넌트 내장 ko/en/ja 폴백은 유지). 검증: `npm run typecheck` 0 errors · `npm run build` 성공 · `validate_i18n.py --all` PASS · `vite preview` 390×844 Playwright 57/57 PASS(콘솔·페이지·HTTP 에러 0 · 가로 넘침 0px · 라이트/다크 · 한↔En · `downloads/dash-pwa-install-ios-390.png`).

**Step 1 (2026-12-22 · PR #26 · 🚀 Headquarter 《세 줄 일기》 글 사진 Functions)** — 《세 줄 일기》(《여백의 기록》) 긴 글 인라인 사진의 서버 경유 업로드·작성자 전용 비동기 삭제·고아 이미지 자동 정리를 위해 `functions/index.js` 에 2nd Gen Functions 3종을 추가했습니다. ① `uploadEssayImage`(`onCall` · `asia-northeast3` · `cors: CORS_ORIGINS` · `memory: '256MiB'` · `timeoutSeconds: 60`) — `requireVerifiedUser`(로그인 + `email_verified === true`) 가드, `postId`(`^[A-Za-z0-9_-]{4,80}$`) · `fileName`(`^[A-Za-z0-9._-]{1,120}\.(webp|jpg|jpeg|png)$`) · `contentType`(`image/webp|image/jpeg|image/png`) · `dataBase64`(base64 디코딩 후 1바이트~2MB) · `visibility`(`'public'|'private'`, 기본 `'private'`) 검증, 저장 경로를 `essays/{request.auth.uid}/{postId}/{fileName}` 로 서버 강제, `file(path).save(buffer, { resumable: false, metadata: { contentType, cacheControl: 'public, max-age=31536000', metadata: { visibility, postId, uid } } })` → `{ ok: true, path, sizeBytes, contentType }`. ② `deleteEssayImages`(`onCall`) — 같은 인증 가드, `paths` 문자열 배열(최대 20개) + 각 path `essays/{uid}/` 접두사·`..` 금지(위반 `permission-denied`), `file(path).delete({ ignoreNotFound: true })` 병렬 삭제 → `{ ok: true, deleted, failed }`. ③ `onEssayDeleted`(`onDocumentDeleted` · `essays/{essayId}`) — `snap?.data()?.authorUid` 가 있으면 `bucket.deleteFiles({ prefix: 'essays/{authorUid}/{essayId}/', force: true })` 로 고아 이미지 0건 안전망(없거나 위험 문자면 skip). ④ `exports.__test` 에 새 헬퍼·핸들러·함수 노출(비열거). ⑤ `firebase/storage.rules` 는 이번 단계에서 건드리지 않았습니다(Step 4 클라이언트 전환 후 잠금). 검증: `node --check functions/index.js` · 로컬 스텁 단위 테스트 27건 PASS · `npm run typecheck` 0 errors · `npm run build` 성공 · `AGENTS.md`·`README.md` 현행화.

**Step 4 선행 (2026-12-22 · PR #27 · 🔒 Headquarter 글 사진 공개 범위 Function — storage.rules 잠금 준비)** — `firebase/storage.rules`를 `allow write: if false;`로 바로 잠그기 전에, 《세 줄 일기》 클라이언트(`src/lib/essayStore.ts`의 `updateEssayImageVisibility`)가 글 사진 🌐↔🔒 전환 때 아직 Storage SDK `updateMetadata`를 직접 호출하는 것을 확인했습니다(잠그면 🔒→🌐 사진 깨짐 · 🌐→🔒 사진이 계속 공개로 남는 프라이버시 누수). Functions 경유로 일원화하기 위해 `functions/index.js`에 2nd Gen Callable `updateEssayImageVisibility`를 추가했습니다. ① `updateEssayImageVisibility`(`onCall({ region: REGION, cors: CORS_ORIGINS })`) — `requireVerifiedUser` 가드, `visibility`는 `'public' | 'private'`만 허용(그 외 `invalid-argument`), `paths`는 문자열 배열 1~20개(0개 · 20개 초과 · 비배열 · 비문자열/빈 항목 `invalid-argument`), 각 path가 `essays/{uid}/{postId}/{fileName}` 형식(`essays/{uid}/` 접두사 · `..` 없음 · 파일명 존재)이어야 하며 위반 시 `permission-denied`(혼합 배열도 전체 거부). 각 객체의 customMetadata를 path에서 추출한 `postId`와 함께 `file.setMetadata({ metadata: { visibility, postId, uid } })`로 병렬 갱신(이미 없는 객체 404 · object-not-found는 updated로 간주) → `{ ok: true, updated, failed }`. ② `firebase/storage.rules`는 이번 PR에서도 건드리지 않았습니다 — 《세 줄 일기》가 이 함수로 전환한 뒤 다음 PR에서 `allow write: if false;`로 잠급니다. ③ `exports.__test`에 `validateEssayVisibilityPaths`·`validateEssayVisibilityValue`·`isStorageNotFoundError`·`handleUpdateEssayImageVisibility`·`updateEssayImageVisibility` 노출(비열거). 검증: `node --check functions/index.js` · 로컬 스텁 단위 테스트 36건 PASS(신규 9건) · `npm run typecheck` 0 errors · `npm run build` 성공 · `AGENTS.md`·`README.md` 현행화.

**Step 4-c (2026-12-22 · PR #28 · 🔒 Headquarter storage.rules 최종 잠금 — 글 사진 클라이언트 직접 쓰기 전면 차단)** — 《세 줄 일기》 PR #22(Step 4-b)로 클라이언트의 Storage SDK 직접 쓰기·`updateMetadata` 호출이 모두 제거되고 Functions 경로로 전환된 것을 확인한 뒤, `firebase/storage.rules`의 `match /essays/{uid}/{postId}/{fileName}`을 `allow write: if false;`로 최종 잠갔습니다. ① 클라이언트 직접 생성·수정·삭제를 전면 차단하고 — 기존 작성자 본인 조건부 `allow write, delete`(최대 2MB · `image/webp|jpeg|png`) 규칙을 제거 — Admin SDK 기반 Functions `uploadEssayImage` · `deleteEssayImages` · `updateEssayImageVisibility` · `onEssayDeleted` 만 쓰기·수정·삭제할 수 있습니다. ② 읽기 규칙은 그대로 유지합니다 — 로그인한 작성자 본인(`request.auth.uid == uid`) 또는 `resource.metadata.get('visibility', '') == 'public'`. ③ `daily-express/{allPaths=**}` 공개 읽기 전용 · `/{allPaths=**}` 전면 거부도 그대로입니다. ④ 규칙 주석과 본 문서 §6 Storage 라이브 규칙·§7 Functions 문단을 잠금 완료 상태로 현행화했습니다. 검증: `npm run typecheck` 0 errors · `npm run build` 성공 · raw `dev` HTTP 200 + MD5 일치 · CI `CI · Vite + React + TS` success. 머지 시 `Deploy Storage Rules` 워크플로우가 `main` 푸시로 `joshua-24f46` Storage 규칙을 자동 배포합니다.

**PR #30 (2026-12-22 · ⚡ Dashboard 자동 스탬프 Service Worker 도입)** — 《세 줄 일기》 PR #28 · 《Daily Express》 PR #12와 같은 패턴으로 **자동 캐시 버전 Service Worker**를 도입했습니다. ① `public/sw.js` 신규 — `CACHE_NAME = 'dashboard-sw-dev'` · `PREFIX = 'dashboard-sw-'`. `install`: 앱 셸 최소 프리캐시(`./`, `./index.html`, `./manifest.webmanifest`, 아이콘, `data/dashboard.json`, `data/pickle-prjs-dash-board_i18n.json`) + Vite 해시 번들(`/assets/index-<hash>.js|css`) — `Promise.allSettled` + `self.skipWaiting()`. `activate`: `k !== CACHE_NAME && k.startsWith('dashboard-sw-')` 캐시만 삭제(다른 앱 `tld-*` · `daily-express-sw-*` 캐시 보존) + `self.clients.claim()`. `fetch`: GET · same-origin 만, `sw.js` · `/api/` · 외부 요청(Firebase SDK · Firestore · RTDB · Storage · GitHub API · 웹폰트) 통과, `data/*.json` · HTML 네비게이션은 Network-First, 정적 JS/CSS/이미지/폰트는 Cache-First. ② `src/main.tsx` — 프로덕션(`import.meta.env.PROD`)에서만 `${import.meta.env.BASE_URL}sw.js`(`scope: BASE_URL` · `updateViaCache: 'none'`) 등록. ③ `vite.config.ts` — `sw-cache-version` 플러그인이 `dist/sw.js` 의 `CACHE_NAME` 을 `dashboard-sw-YYYYMMDD-HHmmss-shortSha` 로 자동 치환(치환 대상이 없으면 빌드 에러). ④ `.github/workflows/ci-vite.yml` — `Verify Service Worker cache version (auto-injected)` 스텝 추가. ⑤ `App.tsx` `handleMenuClearCache` — `dashboard-sw-*` 캐시만 삭제 · 이 앱 스코프 SW 등록만 해제 · `?_cb=` 새로고침. ⑥ `AGENTS.md` · `README.md` · `.agents/rules/00-design-ui.md` · `01-deploy-and-verify.md` 현행화. 검증: `npm run typecheck` 0 errors · `npm run build` PASS(`CACHE_NAME = 'dashboard-sw-20261221-231108-4b450bc'` · `dashboard-sw-dev` 0건) · `vite preview` 390×844 Playwright PASS(SW 등록·활성화 · `dashboard-sw-…` 캐시 1개 · 재로드 정상 · 다른 앱 캐시 보존 · 콘솔 에러 0 · 가로 넘침 0px).

```bash
npm ci && npm run dev                # Vite 개발 서버 → http://localhost:5173/pickle-prjs-dash-board/
npm run typecheck && npm run build   # tsc --noEmit (0 errors) + vite build → dist/
npm run preview                      # dist/ 미리보기 → http://localhost:4173/pickle-prjs-dash-board/
```

---

## 5. Firestore 보안 규칙 (2026-12-19 일원화 · 정본 `firebase/firestore.rules`)

라이브 Firestore 규칙은 `firebase/firestore.rules` 가 정본이고 `scripts/firebase_firestore_rules.py --dry-run` → `--deploy --yes` 로 배포합니다(Firebase 콘솔을 직접 열지 않습니다). 2026-12-19 《여백의 기록》 Auth 모달·`authorUid` 소유권 전환과 함께 정리했습니다.

- **`user_profile/{uid}` 단일 통합 블록** — 예전 ThreeLinesDiary PIN 프로필(`nickname`·`pinHash`·`salt`, `allow read: if true`) 중복 블록은 제거됐습니다. 대시보드 Auth 문서는 **본인만 읽기**(이메일·역할 공개 읽기 금지), `isAuthShape` 로 본인·`email`·`roles` 위조 금지, 삭제 규칙 없음. 기존 PIN 프로필 문서가 남아 있는 경우에만 `isDiaryProfile && !isAuthDoc` 로 생성·수정이 허용됩니다(새 코드는 쓰지 않음).
- **`essays/{essayId}`** — `allow read: if (resource.data.visibility != 'private') || (request.auth != null && request.auth.uid == resource.data.authorUid)`(🌐 공개는 누구나 · 🔒 비공개는 로그인한 작성자 본인만) · `create`: 로그인 + `isValidEssay`(`authorUid == auth.uid`, `trackId == 'simpleEssay'`, 길이 제한, `visibility in ['public','private']`, `id == essayId`) · `update`: 작성자 본인 + `authorUid` 유지 + `isValidEssay` · `delete`: 작성자 본인.
- **`pbsc/{uid}` (《세 줄 일기》 Personal BSC, 2026-12-28 HQ PR #58)** — 로그인한 본인(`request.auth != null && request.auth.uid == uid`)만 읽기·쓰기(타 사용자·비로그인 전면 차단). `pbsc/{uid}`(루트 `schemaVersion` int · 선택 `activePeriodKey`·`updatedAt`) 아래 `templates/{templateId}` · `containers/{periodKey}` → `objectives/{objectiveId}` · `reviews/{reviewKey}` 5개 경로만 명시 허용하고 알 수 없는 임의 서브컬렉션은 기본 deny. 선택 필드 타입·크기 가드(`title` ≤120 · `themeLine` ≤300 · `reflection` ≤2000 · `linkedBucketIds` list ≤50 등)만 두고 복합 인덱스는 불필요합니다.
- **`expressions` · `dashboard`** — 공개 읽기 전용(`read: true` · `write: false`).

```rules
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // 《여백의 기록》 긴 글(essays) — 2026-12-19 Firebase Auth · authorUid 소유권 일원화
    //  · 🌐 모두보기(visibility != 'private') : 누구나 읽기
    //  · 🔒 나만보기(visibility == 'private') : 로그인한 작성자 본인만 읽기
    //  · 쓰기(create/update/delete) : 로그인한 작성자 본인(authorUid == auth.uid)만
    match /essays/{essayId} {
      function isValidEssay(d) {
        return d.id == essayId
          && d.trackId == 'simpleEssay'
          && d.body is string && d.body.size() <= 20000
          && d.title is string && d.title.size() <= 120
          && d.author is string && d.author.size() <= 30
          && d.authorUid is string && d.authorUid == request.auth.uid
          && d.visibility in ['public', 'private'];
      }
      allow read: if (resource.data.visibility != 'private')
        || (request.auth != null && request.auth.uid == resource.data.authorUid);
      allow create: if request.auth != null
        && isValidEssay(request.resource.data);
      allow update: if request.auth != null
        && resource.data.authorUid == request.auth.uid
        && request.resource.data.authorUid == request.auth.uid
        && isValidEssay(request.resource.data);
      allow delete: if request.auth != null
        && resource.data.authorUid == request.auth.uid;
    }

    // 사용자 프로필 = Firebase Auth 계정 문서(user_profile/{uid}) — 단일 통합 규칙
    //  · 본인만 읽고 쓴다(이메일·역할 같은 계정 정보 공개 읽기 금지)
    //  · 예전 ThreeLinesDiary PIN 프로필(nickname·pinHash·salt) 중복 블록은 제거됐다
    match /user_profile/{uid} {
      function isSelf() {
        return request.auth != null && request.auth.uid == uid;
      }
      function expectedRoles() {
        return request.auth.token.admin == true ? ['user', 'admin'] : ['user'];
      }
      function isAuthShape(d) {
        return d.keys().hasAll(['isEmailVerified', 'joinedDt', 'roles', 'email', 'updatedAt'])
          && d.isEmailVerified is bool
          && d.joinedDt is timestamp
          && d.updatedAt is timestamp
          && d.email is string
          && d.email == request.auth.token.email
          && d.roles is list
          && d.roles == expectedRoles();
      }
      allow read: if isSelf();
      allow create: if isSelf() && isAuthShape(request.resource.data);
      allow update: if isSelf()
        && isAuthShape(request.resource.data)
        && request.resource.data.email == resource.data.email
        && request.resource.data.roles == resource.data.roles
        && request.resource.data.joinedDt == resource.data.joinedDt;
    }

    match /expressions/{docId} { allow read: if true; allow write: if false; }
    match /dashboard/{docId}   { allow read: if true; allow write: if false; }
  }
}
```

- 규칙이 반영되기 전에도 앱 동작은 정상입니다 — 로그인/가입 자체는 되고 `user_profile/{uid}` 저장만 `permission-denied`로 기록됩니다(`DashFirebaseAuth.summary().profileStatus`).
- **Google 팝업 로그인**: 라이브(github.io)에서 팝업이 `accounts.google.com` Google 계정 화면까지 정상으로 열리는 것을 확인했습니다(추가 콘솔 설정 불필요). 로컬 `127.0.0.1`·`localhost`는 API 키 referer 제한 밖이라 실 SDK 로그인이 403(`auth/permission-denied-on-the-service`)이 나므로, 흐름 검증은 gstatic SDK 모의 모듈 또는 라이브에서 합니다.
- **인앱 브라우저**: 카카오톡 등 인앱에서는 Google OAuth 가 403 `disallowed_useragent` 로 막히므로 `assets/inapp-browser-guard.js` 배너로 외부 브라우저 열기/링크 복사를 안내하고, 인앱에서 Google 버튼은 토스트로 막습니다(이메일/비밀번호 로그인은 가능).

---

## 6. Firebase 보안 규칙 관리 (`firebase/` · `scripts/firebase_*_rules.py`, 2026-12-19)

Firebase `joshua-24f46` 의 **Firestore · Storage · RTDB** 보안 규칙을 이 저장소에서 함께 관리합니다. `firebase/` 의 3개 파일은 현재 **라이브 규칙을 그대로 내려받은 백업이자 배포 원본**입니다.

| 대상 | 로컬 파일 | 스크립트 | 라이브 대상 |
|---|---|---|---|
| Firestore | `firebase/firestore.rules` | `scripts/firebase_firestore_rules.py` | release `projects/joshua-24f46/releases/cloud.firestore` (Firebase Rules API) |
| Storage | `firebase/storage.rules` | `scripts/firebase_storage_rules.py` | release `projects/joshua-24f46/releases/firebase.storage/joshua-24f46.firebasestorage.app` (Firebase Rules API) |
| RTDB | `firebase/database.rules.json` | `scripts/firebase_rtdb_rules.py` | `https://joshua-24f46-default-rtdb.asia-southeast1.firebasedatabase.app/.settings/rules.json` |

```bash
pip install google-auth                                   # 최초 1회 (표준 라이브러리 + google-auth)
export GOOGLE_APPLICATION_CREDENTIALS=~/.config/firebase/joshua-24f46-adminsdk.json
# 또는 매번 --credentials /path/to/joshua-24f46-adminsdk.json

python3 scripts/firebase_firestore_rules.py --get          # 현재 라이브 규칙 stdout 출력
python3 scripts/firebase_firestore_rules.py --pull         # 라이브 → firebase/firestore.rules
python3 scripts/firebase_firestore_rules.py --diff         # 로컬 vs 라이브 unified diff (같으면 exit 0)
python3 scripts/firebase_firestore_rules.py --dry-run      # 배포 전 검증(라이브 변경 없음)
python3 scripts/firebase_firestore_rules.py --deploy --yes # 새 ruleset 생성 → release 반영 → 재조회 확인
```

- Storage · RTDB 는 각각 `scripts/firebase_storage_rules.py`, `scripts/firebase_rtdb_rules.py` 로 똑같이 씁니다(`firebase/storage.rules`, `firebase/database.rules.json`).
- **Storage 라이브 규칙(2026-12-19 제정 · 2026-12-22 Step 4-c 잠금)**: `daily-express/{allPaths=**}` 공개 읽기 전용 유지 + 《여백의 기록》 긴 글 사진 `essays/{uid}/{postId}/{fileName}` — `allow write: if false` 로 클라이언트 직접 생성·수정·삭제를 전면 차단하고, Admin SDK 기반 Functions(`uploadEssayImage` · `deleteEssayImages` · `updateEssayImageVisibility` · `onEssayDeleted`)만 쓰기·수정·삭제합니다(이메일 인증 · 소유권 · 최대 2MB · `image/webp|jpeg|png` · 경로 형식은 Functions 가 서버에서 검증). 읽기는 작성자 본인 또는 객체 `metadata.visibility == 'public'` 입니다. 교차 서비스 `firestore.get(...)` 은 공개 읽기가 403 으로 막혀(작성자 본인 읽기만 200) 앱이 업로드/전환 시 싣는 `customMetadata.visibility` 로 대체했습니다. 그 밖의 경로는 전부 거부입니다. 《세 줄 일기》 PR #22(Step 4-b)로 클라이언트의 Storage SDK 직접 쓰기·`updateMetadata` 호출이 모두 제거된 것을 확인하고 잠갔습니다. 2026-12-27 PR #52로 《DailyMusicPlayer》 `music/{uid}/{trackId}/{fileName}`을 추가했습니다 — `allow write: if false`(Functions `createTrackUploadUrl` · `deleteTrackMedia` · `updateTrackVisibility` · `onTrackDeleted` 만 쓰기·수정·삭제), `allow read`는 로그인한 작성자 본인(`request.auth.uid == uid`) 또는 `resource.metadata.get('visibility', 'public') != 'private'`(메타데이터 없는 객체는 공개로 간주)입니다.
- 공통 코드는 `scripts/firebase_rules_common.py` 에 있고, 인증 키 탐색 순서는 `--credentials` → `GOOGLE_APPLICATION_CREDENTIALS` → `~/.config/firebase/joshua-24f46-adminsdk.json` 입니다. **서비스 계정 키는 저장소에 커밋하지 않습니다.**
- `--deploy` 는 `--yes` 가 없으면 diff 만 보여 주고 반영하지 않습니다(exit 2). 로컬 파일이 라이브와 같으면 새 ruleset을 만들지 않고 종료합니다.
- `--dry-run`: Firestore/Storage 는 로컬 구조 점검(`rules_version` · `service` · 중괄호 균형) + 라이브 diff + `projects.test` 구문 검증 시도(현재 서비스 계정은 `firebaserules.rulesets.test` 권한이 없어 `SKIP`), RTDB 는 JSON(주석 허용) 점검 + `PUT ?dryRun=true` 검증입니다.
- `firebase/database.rules.json` 은 콘솔 형식 그대로 `//` 주석을 포함합니다(라이브 응답 그대로 보존).
- 위 §5 의 `user_profile` 규칙 스니펫은 설명용이며, 실제 라이브 Firestore 규칙의 정본은 `firebase/firestore.rules` 입니다.

---

## 7. Firebase Functions(Admin 가드 · 《세 줄 일기》 글 사진 · 《DailyMusicPlayer》 음악) · Custom Claim · Storage CORS (2026-12-19 · 2026-12-22 · 2026-12-27)

Firebase `joshua-24f46` 의 **2nd Gen Functions** — Admin 전용 골격과 **Custom Claim** · **Storage CORS** 관리 스크립트, 그리고 《세 줄 일기》(《여백의 기록》) 긴 글 인라인 사진용 `uploadEssayImage` · `deleteEssayImages` · `updateEssayImageVisibility` · `onEssayDeleted`, 《DailyMusicPlayer》 트랙 미디어용 `createTrackUploadUrl` · `deleteTrackMedia` · `updateTrackVisibility` · `onTrackDeleted` 입니다. Functions 는 ID 토큰의 Custom Claim `admin: true`(+ `email_verified === true`)만 통과시키는 서버 측 가드(`requireAdmin`)를 쓰고, 글 사진 함수는 이메일 인증 사용자면 누구나 쓸 수 있으며 경로·삭제 소유권을 서버가 `request.auth.uid` 로 강제합니다. 소스에 개인 이메일 하드코딩은 없습니다.

| 함수 (`functions/index.js`) | 종류 | 동작 |
|---|---|---|
| `adminHealth` | `onCall` | Admin 인증 상태 · claim · 서버 시각 반환 (`requireAdmin` 가드) |
| `syncAdminClaim` | `onCall` | `admin: true` claim 보유자(또는 환경변수 `ADMIN_EMAIL` 로 지정된 이메일 본인 — 최초 부트스트랩)가 호출하면 `{ admin: true, roles: ['user', 'admin'] }` custom claim 보장(기존 다른 claim 유지) |
| `uploadEssayImage` | `onCall` (`memory: '256MiB'` · `timeoutSeconds: 60`) | `requireVerifiedUser`(로그인 + `email_verified === true`) 가드. `postId`(`^[A-Za-z0-9_-]{4,80}$`) · `fileName`(`^[A-Za-z0-9._-]{1,120}\.(webp\|jpg\|jpeg\|png)$`) · `contentType`(`image/webp\|image/jpeg\|image/png`) · `dataBase64`(디코딩 후 1바이트~2MB) · `visibility`(`'public'`/`'private'`, 기본 `'private'`) 검증 → 저장 경로를 `essays/{request.auth.uid}/{postId}/{fileName}` 로 서버 강제 → `file(path).save(buffer, { resumable: false, metadata: { contentType, cacheControl: 'public, max-age=31536000', metadata: { visibility, postId, uid } } })` → `{ ok: true, path, sizeBytes, contentType }` |
| `deleteEssayImages` | `onCall` | 같은 인증 가드. `paths` 문자열 배열(최대 20개)이고 각 path 가 `essays/{request.auth.uid}/` 접두사 · `..` 없음이어야 함(위반 시 `permission-denied`) → `file(path).delete({ ignoreNotFound: true })` 병렬 삭제 → `{ ok: true, deleted, failed }` |
| `updateEssayImageVisibility` | `onCall` | 같은 인증 가드. `visibility` `'public'`/`'private'` 만 허용 · `paths` 문자열 배열 1~20개(0개·20개 초과·비배열·비문자열/빈 항목 `invalid-argument`) · 각 path `essays/{request.auth.uid}/{postId}/{fileName}` 형식(`..` 없음·파일명 존재, 위반 시 `permission-denied`, 혼합 배열 전체 거부) → path 에서 추출한 `postId` 와 함께 `file(path).setMetadata({ metadata: { visibility, postId, uid } })` 병렬 갱신(404·object-not-found 는 updated) → `{ ok: true, updated, failed }` |
| `onEssayDeleted` | `onDocumentDeleted` (`essays/{essayId}`) | 글 문서 삭제 시 `snap?.data()?.authorUid` 가 있으면 `bucket.deleteFiles({ prefix: 'essays/{authorUid}/{essayId}/', force: true })` 로 고아 이미지 자동 정리(없거나 경로 문자가 위험하면 skip) |
| `createTrackUploadUrl` | `onCall` (`memory: '256MiB'` · `timeoutSeconds: 60`) | 《DailyMusicPlayer》 트랙 미디어 업로드 세션 발급(PR #52). 같은 인증 가드. `trackId`(`^[A-Za-z0-9_-]{4,80}$`) · `fileName`(`^[A-Za-z0-9._-]{1,120}$`, `..` 금지) · `contentType`↔확장자(`audio/mpeg·audio/mp3`→mp3 · `audio/mp4·audio/x-m4a`→m4a · `video/mp4`→mp4 · `video/webm`→webm · `image/webp|jpeg|png` · `text/plain`→lrc) · `sizeBytes` 1~상한(미디어 5MB · 자켓 2MB · .lrc 64KB · 미디어 상한 20MB → 5MB, 2026-12-28 PR #57) · `visibility`(기본 `'private'`) 검증 → 서버가 `music/{uid}/{trackId}/{fileName}` 경로로 `file(path).createResumableUpload({ origin, metadata: { contentType, contentLength: sizeBytes, cacheControl: 'public, max-age=31536000', metadata: { visibility, uid, trackId } } })` 세션 발급. `origin` 은 `request.rawRequest.headers.origin` 을 `CORS_ORIGINS` 와 대조하는 `resolveAllowedCorsOrigin` 결과가 허용 origin 일 때만 싣고 미허용·Origin 없음이면 옵션을 생략합니다(PR #54 — `origin` 을 넘기지 않으면 GCS 가 후속 브라우저 PUT 응답에 `Access-Control-Allow-Origin` 을 싣지 않아 iOS Safari 업로드가 CORS 로 실패). → `{ ok: true, path, uploadUrl, method: 'PUT', headers: { 'Content-Type' }, contentType, visibility, maxBytes, sizeBytes }`. 런타임 compute SA 에 `iam.serviceAccounts.signBlob` 이 없어 v4 signedUrl 대신 세션 URI 를 씁니다(파일 바이트는 클라이언트가 `uploadUrl` 로 1회 `PUT` · Callable 10MB 본문 제한 회피) |
| `deleteTrackMedia` | `onCall` | 같은 인증 가드. `trackId` 검증 후 `tracks/{trackId}` 문서가 있으면 `authorUid == request.auth.uid` 확인(타인 트랙 `permission-denied`) → `bucket.deleteFiles({ prefix: 'music/{uid}/{trackId}/', force: true })` → `{ ok: true, trackId, prefix }` |
| `updateTrackVisibility` | `onCall` | 같은 인증 가드. `visibility` `'public'`/`'private'` 필수 · `tracks/{trackId}` 문서 없으면 `not-found` · 타인 트랙 `permission-denied` → `bucket.getFiles({ prefix: 'music/{uid}/{trackId}/' })` 객체 전부 `file.setMetadata({ metadata: { visibility, uid, trackId } })` 병렬 갱신(404 는 updated) → `{ ok: true, trackId, visibility, updated, failed }` |
| `updateTrackMeta` | `onCall` (`region: REGION, cors: CORS_ORIGINS`) | 《DailyMusicPlayer》 곡 메타데이터(제목·아티스트·구절·팩·메모) 수정(2026-12-30). 로그인(`request.auth.uid`) 필수(`unauthenticated`) · `trackId` 검증 · `tracks/{trackId}` 없으면 `not-found` · 작성자(`authorUid === callerUid`) 또는 관리자(`requireAdminWithProfile`)만 허용(`permission-denied`). 화이트리스트 5필드만 수신·trim 정규화 — `title`(필수 1~120) · `artist`(≤80) · `verseRef`(≤120) · `pack`(≤60) · `memo`(≤2000) · 그 외 필드는 무시 · `verseKey` 재파생(`bridgeExtractVerseKey`) · 트랜잭션 `revision` 원자 증가(최초 수정 시 `2`) · `updatedAt` serverTimestamp · 관리자 대행 `[ADMIN AUDIT]` 로그 · 반환 `{ success: true, trackId, revision, verseRef, verseKey, pack, title, artist, memo }` |
| `onTrackDeleted` | `onDocumentDeleted` (`tracks/{trackId}`) | 트랙 문서 삭제 시(2026-12-28 PR #55) `trackId` 가 유효하면 ① Firestore `tracks/{trackId}/comments` 서브컬렉션을 `db.recursiveDelete(...)` 로 항상 정리(`authorUid` 없어도 실행) ② `snap?.data()?.authorUid` 가 있고 경로 문자가 안전할 때만 `bucket.deleteFiles({ prefix: 'music/{authorUid}/{trackId}/', force: true })` 로 고아 미디어 자동 정리 — 두 작업은 `Promise.allSettled` 로 독립 실행해 하나가 실패해도 나머지는 실행하고, 실패 시 에러 내용을 포함해 throw. `trackId` 가 없거나 경로 문자가 위험하면 skip |
| `onTrackWritten` | `onDocumentWritten` (`tracks/{trackId}` · `retry: true`) | 트랙 문서 생성·수정·삭제 시(2026-12-29) `meta/publicTracks` 에 `{ version: FieldValue.increment(1), updatedAt: FieldValue.serverTimestamp(), count }` 를 `set(..., { merge: true })` 로 써서 브리지 공급원 버전을 올리고 공개 곡 수를 정확히 동기화합니다. `count` 는 `tracks.where('visibility','==','public').count().get()` 집계 쿼리 1회 결과(실패 시 같은 조건 `.get().size` 폴백 · 둘 다 실패하면 throw → 재시도)로 실제 공개 곡 수와 항상 일치합니다. `getCousinPublicTracks` 응답의 `version` 이 이 값이며 사촌 앱 캐시 무효화 판단에 쓰입니다 |
| `getCousinPublicTracks` | `onRequest` (`secrets: [DMP_BRIDGE_KEY]` · `timeoutSeconds: 30` · CORS 옵션 없음) | 사촌 앱 《DailyBibleTouch60》 연동 브리지(2026-12-29 · 같은 날 확장) — 서버-대-서버 전용. `x-bridge-key` 헤더 == 시크릿 `DMP_BRIDGE_KEY` 를 길이 사전 체크 + SHA-256 digest `crypto.timingSafeEqual` 로 검증(불일치·누락·시크릿 미설정 → `401 { ok:false, error:'unauthorized' }` · 상세 원인 미노출). `GET`/`POST` → Firestore `tracks` 에서 `visibility == 'public'` 최신순(`createdAt desc`) 최대 500건 + 서버 2차 `data.visibility === 'public'` 필터 → 공개 투영 14필드 `{ id, title, artist, verseRef, verseKey, pack, durationSec, isDark, mimeType, hasJacket, hasLyrics, createdAt, updatedAt, revision }`(화이트리스트만 · 소유자 내부 필드 미포함 · `revision` 은 정수 ≥1 이면 그대로, 미지정 기존 곡은 `1`). `verseKey` 는 명시 `data.verseKey` 우선, 없으면 `verseRef` → `artist` → `title` → `memo` 에서 영문 표준 키(`1cor-2-12` · `1john-5-13` · `john-1-12` · `rev-3-20` 등) 파생. 선택형 `q`(nullable · `GET ?q=...` 또는 `POST { "q": "..." }` · trim 후 최대 120자 · 빈 값/`null`/미지정이면 전체): 표준 `verseKey` 일치 우선 + 공백·구두점 제거 소문자 haystack(`verseKey`·`verseRef`·`pack`·`title`·`artist`) 부분 일치(`1Cor2:12` ↔ `1 Corinthians 2:12` ↔ `1cor-2-12` ↔ `고전 2:12`). 응답 `200 { version, tracks }`(`version` = `meta/publicTracks.version` 정수 · 없으면 `id:updatedAt` 해시 폴백 · 공개 곡 0건이면 `"0"`) · `Cache-Control: private, no-cache` |
| `getCousinTrackMedia` | `onRequest` (같은 옵션) | 같은 키 검증 · `GET ?trackId=...&kind=audio|jacket|lyrics` — `trackId` `^[A-Za-z0-9_-]{4,64}$` · `kind` 화이트리스트 위반 400. 트랙 문서 없음/비공개 · `storagePaths.{media|jacket|lrc}` 형식(`music/{authorUid}/{trackId}/{fileName}`) 불일치 · 객체 없음 · 객체 `metadata.visibility === 'private'` → 모두 같은 404. 객체 `getMetadata()` 로 `contentType`·`size` 를 읽어 `{ url, expiresAt: null, contentType, sizeBytes }` 반환(`Cache-Control: private, max-age=300`). 런타임 SA 에 `signBlob` 권한이 없어 v4 signed URL 대신 공개 Storage 규칙으로 읽히는 Firebase Storage 공개 URL(DMP 클라이언트 `firebaseStorageUrl` 과 동일)을 돌려줍니다 |

- **사촌 앱 연동 브리지(2026-12-29)**: `getCousinPublicTracks` · `getCousinTrackMedia` 는 《DailyBibleTouch60》 서버가 `x-bridge-key: <DMP_BRIDGE_KEY>` 로만 호출하는 서버-대-서버 전용 함수입니다. 시크릿 이름은 **`DMP_BRIDGE_KEY`** 하나이며 값은 GCP Secret Manager에만 둡니다(소스·문서·테스트·커밋에 값 금지 · 소유자가 직접 등록). 오류 응답은 `{ ok:false, error }` 코드만 반환하고 내부 사유·시크릿·요청 키를 노출하지 않습니다(401 `unauthorized` · 400 `invalid_track_id`/`invalid_kind` · 404 `not_found` · 405 `method_not_allowed` · 500 `internal_error`). CORS 옵션을 주지 않아 임의 Origin을 반사하지 않습니다. 2026-12-29 확장: 선택형 `?q=` 검색(최대 120자 · 정규화 like `%q%`) · `verseKey` 13필드 투영 · `limit 500` · `{ version, tracks }` 응답 · `onTrackWritten` 트리거 추가(로컬 단위 30건 + DMP 회귀 40건 PASS). 2026-12-29 `onTrackWritten` `count` 동기화 수정 — 공개 곡 5건일 때 `version` increment + `count: 5` 저장 · 집계 쿼리 실패 시 `.get().size` 폴백 · 둘 다 실패 시 무쓰기 throw · 공개 0건 `count: 0` · `readCousinPublicTracksVersion` 회귀 PASS.
- **곡 메타데이터 수정 `updateTrackMeta` + 곡별 `revision` 투영 (2026-12-30)**: 《DailyMusicPlayer》 곡 편집 시트가 호출하는 `updateTrackMeta` Callable 을 추가했습니다 — 로그인 필수(`unauthenticated`) · `trackId` 검증 · `tracks/{trackId}` 없으면 `not-found` · 작성자(`authorUid === callerUid`) 또는 관리자(`requireAdminWithProfile` Claim `admin === true` + `email_verified === true` + `user_profile.roles` `'admin'`)만 허용 · 화이트리스트 5필드(`title` 필수 1~120 · `artist` ≤80 · `verseRef` ≤120 · `pack` ≤60 · `memo` ≤2000 · trim)만 수신하고 내부 필드는 무시 · `verseKey` 는 공개 투영과 같은 `bridgeExtractVerseKey` 로 재파생 · 트랜잭션으로 `revision` 원자 증가(기존 곡 미지정 → 최초 수정 시 `2`) · `updatedAt` serverTimestamp · 관리자 대행 시 `[ADMIN AUDIT]` 로그 · Firestore/Storage Rules 쓰기 잠금은 그대로 유지하고 Callable 이 유일한 쓰기 경로. `getCousinPublicTracks` 공개 투영은 `revision` 을 더해 14필드(내부 필드 누출 0건). 로컬 단위 테스트 24건 `node --test` PASS + 기존 DMP 회귀 40/40 PASS.
- **관리자 전용 사용자 관리 · 트랙 삭제 · 트랙 공개 범위 대행 (2026-12-29 · HQ PR)**: `functions/index.js` 에 `requireAdminWithProfile`(기존 `requireAdmin` — `request.auth != null` · `email_verified === true` · Custom Claim `token.admin === true` **AND** Firestore `user_profile/{callerUid}.roles` 에 `'admin'` 포함) 이중 검증을 쓰는 관리자 Callable 을 추가했습니다. ① `listUsersByAdmin` — Auth 전체 사용자(`auth.listUsers(1000)` 페이지 루프) + Firestore `user_profile` 전체 문서 병합, `syncStatus`(`matched`/`auth_only`/`profile_only`) · `isAdmin` · `isSelf` · 요약 KPI(`authCount`·`profileCount`·`matchedCount`·`authOnlyCount`·`profileOnlyCount`·`adminCount`), 정렬 본인→관리자→최근 로그인순. 날짜 병합은 Auth 우선(2026-12-29 수정) — `joinedDt` 는 `Auth.creationTime` 이 있으면 유지하고 없을 때만 `user_profile.joinedDt` 사용, `latestLoginDt` 는 `Auth.lastSignInTime` 과 `user_profile.latestLoginDt` 중 더 최신 시각(`Date.parse` 비교)을 채택(`node --test` 7건 PASS · 기존 회귀 40건 PASS 유지). ② `deleteUserAccountByAdmin` — `{ uid, confirmEmail? }`, 본인 삭제 `failed-precondition` · 대상이 admin(Claim 또는 `user_profile.roles`) `permission-denied` · `confirmEmail` 불일치 `invalid-argument` · Storage `essays/{uid}/`·`music/{uid}/` → Firestore `essays`/`tracks`(+`comments`, `recursiveDelete`) → 타인 글·곡의 `comments`(collectionGroup 조회 우선 · `comments.authorUid` COLLECTION_GROUP 인덱스 부재 시 부모 `essays`·`tracks` 순회 폴백, 400개 청크 배치) → `pbsc/{uid}`(`recursiveDelete`) → `user_profile/{uid}` → Auth `deleteUser`(user-not-found 안전 통과), 단계별 카운트 반환 + `[ADMIN AUDIT]` 로그. RTDB 는 `joshua-24f46` 에 사용자별 노드가 없어(공개 읽기 전용 `/i18n` 뿐) 삭제 대상 0건. ③ `deleteSongAndEtcByAdmin` — `{ trackId }`, 트랙 문서 없으면 `not-found`, Storage `music/{authorUid}/{trackId}/`(프리픽스 밖 `storagePaths` 는 안전 가드로 무시) → 댓글 수 집계 → `tracks/{trackId}` `recursiveDelete` → `{ success: true, deletedTrackId, authorUid, title, counts: { storageFiles, comments, trackDeleted } }`. ④ `updateTrackVisibility` 확장 — 소유자 동작·반환 하위 호환 유지, 소유자가 아니어도 관리자 이중 검증 통과 시 대행 허용(Storage `music/{authorUid}/{trackId}/` metadata + Firestore `tracks/{trackId}.visibility` 를 Admin SDK 로 함께 갱신, Storage 일부 실패 시 Firestore 미변경 `trackUpdated:false`, `[ADMIN AUDIT]` 로그 · `meta/publicTracks` 는 `onTrackWritten` 이 자동 증가). 단위 테스트 24건 PASS + 실측 통합(임시 `hq-admin-wipe-test-*@example.com` 계정 완전 삭제 잔여 0건 · 임시 트랙 완전 삭제 잔여 0건 · 임시 비공개곡 관리자 private↔public 전환 · 기존 5계정·essays 6·tracks 6·기존 Storage 무변경) ALL PASS. ⑤ `firebase/firestore.rules` `tracks/{trackId}`·`comments` `allow read` 와 `firebase/storage.rules` `music/{uid}/{trackId}/{fileName}` `allow read` 에만 관리자(`email_verified === true && admin === true`) 읽기 허용 추가 — 쓰기·수정·삭제 규칙은 완화하지 않음(`allow write: if false` 유지). `firebase/firestore.indexes.json` `fieldOverrides` 에 `comments.authorUid` COLLECTION_GROUP ASC 인덱스 정의 추가(기존 워크플로우는 rules 만 자동 배포 · 인덱스 생성 전까지 함수는 폴백 동작). ⑥ 대시보드 프론트엔드 — 더보기 시트 `🛡️ 사용자 관리`(로그인 + `isAdmin` + `user_profile.roles` admin 이중 확인 시에만) → `AdminUsersView`(KPI 4 · 검색 · 동기화 배지 · admin/본인 `보호됨` 잠금 · 2단계 이메일 확인 삭제 모달 · i18n ko/en 43키 v3 RTDB 반영).

- `firebase/storage.rules`의 `essays/{uid}/{postId}/{fileName}`은 `allow write: if false`(Step 4-c)로 잠겨 있어, 이 Functions 4종(`uploadEssayImage` · `deleteEssayImages` · `updateEssayImageVisibility` · `onEssayDeleted`)이 글 사진의 유일한 쓰기·수정·삭제 경로입니다(클라이언트 직접 Storage 쓰기 불가). 《DailyMusicPlayer》 `music/{uid}/{trackId}/{fileName}`도 `allow write: if false`(PR #52)로, Functions 4종(`createTrackUploadUrl` · `deleteTrackMedia` · `updateTrackVisibility` · `onTrackDeleted`)만 쓰기·수정·삭제 경로입니다.
- `requireAdmin(request)`: `request.auth != null` · `email_verified === true` · `admin === true`(Custom Claim) 검증, 실패 시 `HttpsError('permission-denied', …)`. 이메일 비교 없음.
- `requireVerifiedUser(request)`: 글 사진 공통 가드 — `request.auth != null` · `email_verified === true` · uid 존재 검증, 실패 시 `HttpsError('permission-denied', …)`. 업로드는 `invalid-argument`(입력 형식·크기), 삭제·공개 범위 갱신의 소유권 위반은 `permission-denied` 로 거부합니다.
- 리전 `asia-northeast3` · CORS `https://githubjoshuapark.github.io` + `http://localhost:*`/`http://127.0.0.1:*` 만 허용. `firebase.json` 이 `functions`(source `functions` · runtime `nodejs22`)와 `firebase/firestore.rules` · `firebase/storage.rules` · `firebase/database.rules.json` 을 연결합니다.
- 로컬 문법·단위 확인: `node --check functions/index.js` + 스텁 모듈 단위 테스트(2026-12-22 글 사진 3종 + `updateEssayImageVisibility` 포함 36건 PASS: 인증 가드 · 타인 uid/`..` 삭제 거부 · 크기/확장자 검증 · 정상 업로드/삭제 모의 호출 · 공개 범위 검증/부분 실패/404 처리 · `onEssayDeleted` · 기존 Admin 가드 회귀. 2026-12-27 PR #52 tracks Functions 4종 추가 후 28건 PASS: 엔드포인트 메타 · 인증 가드 · trackId/fileName/contentType↔확장자/sizeBytes 경계(5MB·2MB·64KB)/visibility 검증 · 정상 세션 발급 · `deleteTrackMedia` 소유권 · `updateTrackVisibility` not-found/permission-denied/부분 실패/404 · `onTrackDeleted` skip. 2026-12-27 PR #54 `createTrackUploadUrl` origin 전달 수정 후 33건 PASS — 추가 5건: 허용 `https://githubjoshuapark.github.io` origin 전달 · `http://localhost:*`/`http://127.0.0.1:*` origin 전달 · 미허용 origin 옵션 생략·반사 0 · Origin 없음/비문자열 옵션 생략 · `resolveAllowedCorsOrigin` 매칭 매트릭스. 2026-12-28 PR #55 `onTrackDeleted` comments 서브컬렉션 정리 후 39건 PASS — 추가 6건: 정상(Storage + `tracks/{trackId}/comments` `recursiveDelete`) · `authorUid` 없음(comments 만) · `trackId` 없음/위험 문자 skip · `authorUid` 위험 문자(Storage 만 skip) · Storage 실패 시 comments 실행 후 throw · comments 실패 시 Storage 실행 후 throw · 둘 다 실패 throw). 2026-12-28 PR #57 `createTrackUploadUrl` 미디어 용량 제한 20MB → 5MB 하향 후 40건 PASS — 추가 1건: 미디어 경계 5MB 정확히 허용(오디오·비디오) · 5MB + 1B 거부 · 기존 상한 20MB 거부 · `TRACK_MEDIA_MAX_BYTES`·`maxBytes` 5MB 반환(자켓 2MB·.lrc 64KB 경계 유지). 테스트 하네스와 `node_modules/` 는 저장소에 올리지 않음. 2026-12-29 브리지 확장(`?q=` · `verseKey` · `limit 500` · `{ version, tracks }` · `onTrackWritten`) 후 새 단위 하네스 30건 PASS + 기존 DMP 회귀 40건 PASS 유지(테스트 하네스는 저장소에 올리지 않음).

### 7.1 GitHub Actions 자동 배포 (권장)

`.github/workflows/deploy-functions.yml` 이 `main` 에 `functions/**` · `firebase.json` · `.firebaserc` · 워크플로우 파일이 푸시될 때(또는 Actions 탭 → `Run workflow`) Node 22(Firebase CLI `@latest` 요구 `>=22`, Functions 런타임은 `nodejs22`) → `npm ci` → `google-github-actions/auth@v2` → `npx firebase-tools@latest deploy --only functions --project joshua-24f46 --non-interactive --force` 를 실행합니다.

같은 시크릿(`FIREBASE_SERVICE_ACCOUNT_JOSHUA_24F46`) · Node 22 · `google-github-actions/auth@v2` 패턴으로 **보안 규칙 3종**도 자원별 독립 워크플로우로 자동 배포합니다(2026-12-20 · 총 4개 워크플로우). 각 워크플로우는 해당 규칙 파일 · `firebase.json` · `.firebaserc` · 자기 워크플로우 파일이 `main` 에 푸시될 때만 트리거되고, `concurrency` 그룹이 서로 달라 병렬 배포가 충돌하지 않습니다(`cancel-in-progress: false` · `workflow_dispatch` 포함).

| 워크플로우 | `paths` | 배포 대상 (`--only`) | `concurrency` 그룹 |
|---|---|---|---|
| `deploy-functions.yml` (`Deploy Firebase Functions`) | `functions/**` · `firebase.json` · `.firebaserc` · 워크플로우 | `functions` | `deploy-functions-joshua-24f46` |
| `deploy-firestore-rules.yml` (`Deploy Firestore Rules`) | `firebase/firestore.rules` · `firebase.json` · `.firebaserc` · 워크플로우 | `firestore:rules` | `deploy-firestore-rules-joshua-24f46` |
| `deploy-storage-rules.yml` (`Deploy Storage Rules`) | `firebase/storage.rules` · `firebase.json` · `.firebaserc` · 워크플로우 | `storage` | `deploy-storage-rules-joshua-24f46` |
| `deploy-rtdb-rules.yml` (`Deploy RTDB Rules`) | `firebase/database.rules.json` · `firebase.json` · `.firebaserc` · 워크플로우 | `database` | `deploy-rtdb-rules-joshua-24f46` |

배포 명령의 공통 형태는 `npx --yes firebase-tools@latest deploy --only <대상> --project joshua-24f46 --non-interactive --force` 이며, 시크릿이 없으면 각 워크플로우가 `::warning::` + Step Summary 안내만 남기고 실패하지 않습니다. 수동 실행은 Actions 탭 → 해당 워크플로우 → `Run workflow`.

**처음 1회 — 저장소 소유자가 시크릿 등록(1단계)**:

1. GitHub 저장소 → **Settings → Secrets and variables → Actions → New repository secret**
2. **Name**: `FIREBASE_SERVICE_ACCOUNT_JOSHUA_24F46`
3. **Value**: Firebase 서비스 계정 키 JSON(`joshua-24f46-adminsdk.json`) 파일 내용 전체를 붙여 넣고 **Add secret**

- 시크릿이 없으면 워크플로우는 실패하지 않고 배포 단계만 건너뛴 뒤 `::warning::` 과 Step Summary 에 등록 안내를 남깁니다. 등록 후 Actions 탭 → **Deploy Firebase Functions** → **Run workflow** 로 바로 실행하거나 다음 `main` 푸시를 기다립니다.
- `Settings → Secrets` 는 소유자 전용 메뉴이므로 에이전트는 열지 않습니다. 키·토큰 값은 저장소 어느 파일에도 넣지 않습니다.
- 2nd Gen Functions 배포에는 **Blaze 요금제(종량제)** 와 Cloud Build · Artifact Registry API 가 필요합니다.

### 7.2 로컬 맥에서 수동 배포

```bash
# Node 22 이상 (firebase-tools 최신 버전 요구)
npm install -g firebase-tools
firebase login
cd functions && npm ci && cd ..
firebase deploy --only functions --project joshua-24f46 --force
# 개별 함수: firebase deploy --only functions:adminHealth,functions:syncAdminClaim --project joshua-24f46 --force
```

### 7.3 Custom Claim · Storage CORS 스크립트

```bash
pip install google-auth
export GOOGLE_APPLICATION_CREDENTIALS=~/.config/firebase/joshua-24f46-adminsdk.json

# Auth Custom Claim — --email(또는 ADMIN_EMAIL) → {"admin": true, "roles": ["user", "admin"]}
python3 scripts/firebase_set_admin_claim.py --get --email admin@example.com
python3 scripts/firebase_set_admin_claim.py --set --dry-run --email admin@example.com
python3 scripts/firebase_set_admin_claim.py --set --email admin@example.com
python3 scripts/firebase_set_admin_claim.py --verify --email admin@example.com

# Storage CORS — 버킷 joshua-24f46.firebasestorage.app
python3 scripts/firebase_storage_cors.py --get
python3 scripts/firebase_storage_cors.py --set --dry-run
python3 scripts/firebase_storage_cors.py --set
python3 scripts/firebase_storage_cors.py --verify
```

- CORS 기본값: `origin` `https://githubjoshuapark.github.io` · `http://localhost:*` · `http://127.0.0.1:*`, `method` `GET`/`HEAD`/`OPTIONS`, `responseHeader` `Content-Type` · `Content-Length` · `Accept-Ranges` · `Range` · `Cache-Control` · `ETag`, `maxAgeSeconds` 3600. `--set` 은 이미 같으면 변경하지 않습니다.
- 라이브 상태(2026-12-19): 관리자 계정 custom claim `{"admin": true, "roles": ["user", "admin"]}` 설정 · `--verify` PASS, Storage CORS 기본값 적용 · `--verify` PASS. Custom Claim 은 설정 후 클라이언트가 `getIdToken(true)` 또는 재로그인으로 토큰을 갱신해야 반영됩니다.
- 인증 키 탐색 순서는 §6 과 동일합니다: `--credentials` → `GOOGLE_APPLICATION_CREDENTIALS` → `~/.config/firebase/joshua-24f46-adminsdk.json`.
