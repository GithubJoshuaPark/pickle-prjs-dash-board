# 01 · 배포·검증 전역규칙 (Pickle Projects Dashboard)

> **이 문서의 성격**: 어겨서는 안 되는 **규칙**이다. 실제 명령·스크립트·합격 기준은 `.agents/skills/verify-mobile-390/SKILL.md`, 배포 대상 파일·URL·키는 [`../../AGENTS.md`](../../AGENTS.md)에 있다.
> 적용 시점: 무엇이든 `dev`에 올리기 전후, `dev → main` PR을 만들 때, 소유자가 머지·배포한 뒤, 또는 다른 프로젝트 배포를 이 대시보드에 반영할 때 **항상**.
> 저장소 역할: `pickle-prjs-dash-board`는 Firebase `Joshua`(`joshua-24f46`)를 공용으로 쓰는 프로젝트들(《Pickle Projects Dashboard》 · 《Daily Express》 `DailyEnglishExpress` · 《세 줄 일기》 `ThreeLinesDiary`)의 백엔드(Functions · Firestore/Storage/RTDB 보안 규칙 · 운영·동기화 스크립트 · 공통 복사용 `assets/` 모듈)를 총괄 관리하는 **Headquarter(중앙 허브)** 다 (2026-12-19~).

---

## A. 절대 금지 (위반하면 작업을 멈추고 사용자에게 보고)

- [ ] **GitHub 원격 저장소의 소유자 전용 메뉴는 절대 열지 않는다.** `Settings`, `Environments`, `Secrets`, `Pages` 설정 화면, `Collaborators`, `Branches` 보호 규칙, Actions 설정 — URL 직접 입력·클릭·스크린샷 확인 모두 금지다. Pages 활성화나 저장소 설정 변경이 필요하면 **직접 하지 말고 사용자에게 요청**한다(무료 플랜은 Private 저장소 Pages 불가, iOS GitHub 앱에는 Settings→Pages 메뉴가 없어 Safari로 열어야 한다는 점을 함께 전달).
- [ ] **`dev → main` PR을 스스로 머지하지 않는다.** 머지 및 배포는 소유자(Joshua)가 한다. 역머지(`main → dev`)는 소유자가 배포 완료를 알렸을 때 한다.
- [ ] 허용되는 원격 조작은 **`dev` 브랜치 파일 업로드/커밋·푸시**와 **`dev → main` PR 생성**, 공개 URL·`raw.githubusercontent.com`·공개 GitHub API 읽기뿐이다. **`main`에 직접 커밋·푸시·업로드하지 않는다**(`main`은 소유자 머지로만 바뀐다). (이 환경의 `git`/`gh`는 사용자의 GitHub 연결로 이미 로그인돼 있다.)
- [ ] `tmp/`·임시 검증 스크립트·디버그 산출물·스크린샷·`__pycache__`를 저장소에 커밋하지 않는다. 검증 스크립트와 스크린샷은 `/tmp/…`에 만들고 커밋 대상에 넣지 않는다.
- [ ] API 키·토큰·비밀번호·쿠키·개인 계정 정보를 어떤 파일에도 넣지 않는다.
- [ ] 서버의 **절대경로**(홈 디렉터리·작업 폴더 루트를 가리키는 `/Users/…`, `/home/…` 같은 경로)를 코드·문서·스크립트에 남기지 않는다. 모든 스크립트는 `Path(__file__).resolve()` 기준 상대 경로로 동작해야 한다.
- [ ] `LICENSE`(MIT, `Copyright (c) 2026 Joshua Park`)를 지우거나 바꾸지 않는다. 공개 저장소는 fork/clone이 자유롭고 원본 `main`은 보호된다는 전제를 유지한다.
- [ ] 대상 4개 프로젝트의 파일을 **다른 저장소 하위 폴더에 중복으로 올리지 않는다**(과거에 `index.html`·`dashboard.json`이 프로젝트 폴더 아래에 사본으로 생긴 사고가 있었다). 저장소 루트 기준으로 경로를 확인하고 올린다.
- [ ] `DailyBibleTouch60`(Private) 등 다른 저장소는 이 작업에서 수정하지 않는다. 대시보드 `data/dashboard.json`의 해당 프로젝트 항목만 갱신한다.

---

## B. 0단계 — 모든 화면 작업의 기본 필수 사항

- [ ] **공유 미리보기**: `og:title`, `og:description`, `og:image`(`…/assets/og-thumbnail.png`, **1200×630 가로형**), `og:url`, `twitter:card=summary_large_image`, `twitter:image` 유지. OG 이미지의 `og:url`·`og:image`는 배포 URL 절대 주소다.
- [ ] **홈 화면 아이콘 세트**: `apple-touch-icon.png`(180×180), `icon-192.png`, `icon-512.png`, `favicon-32.png`, `manifest.webmanifest`, `apple-mobile-web-app-title`, `theme-color`. 아이콘·썸네일에 숫자/고정 텍스트 금지(3D 파스텔 캐릭터 일러스트 계열 유지).
- [ ] **PWA 스플래시**: iOS 네이티브 런치 이미지 12종(`assets/splash/`, 6해상도 × light/dark)과 앱 내 `#pwaSplash` 2단 스플래시를 유지한다.
- [ ] **서비스 워커(자동 스탬프)**: `public/sw.js` → `dist/sw.js`, `CACHE_NAME` 은 `vite.config.ts` 의 `sw-cache-version` 플러그인이 빌드 시 **`dashboard-sw-YYYYMMDD-HHmmss-shortSha`**(UTC + git short SHA, 실패 시 `local`)로 자동 주입한다 — **수동 범프 불필요**(`public/sw.js` 기본값 `dashboard-sw-dev`, CI `ci-vite.yml` 이 정규식으로 검증 · 치환 대상이 없으면 빌드 에러). `activate` 는 현재 `CACHE_NAME` 외 `dashboard-sw-*` 캐시만 삭제한다(같은 오리진의 `tld-*` · `daily-express-sw-*` 캐시는 절대 삭제 금지). 새 정적 자산은 `CORE_ASSETS` 에도 추가하고, `🧹 로컬 캐시 초기화`는 `dashboard-sw-*` 캐시만 삭제 · 이 앱 스코프 SW 등록만 해제 · `?_cb=` 캐시 우회를 유지한다.
- [ ] **UI i18n 후속 절차(2026-12-19~)**: UI 문구를 바꿨다면 `data/pickle-prjs-dash-board_i18n.json` 갱신(ko/en) → `python3 scripts/sync_rtdb_i18n.py --project pickle-prjs-dash-board --validate --bump --deploy --verify` → `public/data/` 사본 맞추고 `npm run build` → `python3 scripts/validate_i18n.py --all` PASS를 확인한다(Dashboard 는 React 번들 import 라 `--embed` 대상 아님). 자세한 규칙은 `00-design-ui.md` §12·`AGENTS.md` §3.6·§5.3.
- [ ] **Firestore 캐시 정합성**: `assets/firebase-data-cache.js`(Firestore `dashboard/current`)와 `pickle-dash:data-cache-v1` 캐시가 동작하고, `data/dashboard.json`을 고쳤으면 `python3 scripts/sync_firebase_dashboard.py`로 Firestore에도 반영한다(인증 없으면 건너뛰고 보고). 필요한 규칙: `match /dashboard/{docId} { allow read: if true; allow write: if false; }`(기존 `essays`·`user_profile` 규칙 유지).
- [ ] **극단적 UI 단순화·390×844·라이트/다크·`--app-font` 상속·`PrjBtnStyle`·`🧹 로컬캐시 초기화` 사용자 데이터 보존**: `.agents/rules/00-design-ui.md` 체크리스트 통과.
- [ ] **모션/터치**: 더블 탭 확대 방지(`user-scalable=no`, `touch-action: manipulation`), `prefers-reduced-motion`에서 장식 모션만 축소, iOS `AudioContext.resume()` 재시도.
- [ ] **명사형 토큰화**: `data/dashboard.json`을 건드렸으면 `python3 scripts/validate_tokens.py` 0건.

---

## C. 브랜치·PR·배포·역머지 워크플로우 (`dev` → `main`, 2026-12-19~)

이 저장소는 `joshua-24f46`을 공용으로 쓰는 프로젝트들의 백엔드를 총괄하는 **Headquarter(중앙 허브)** 다. `DailyBibleTouch60`과 같은 `dev → PR → main` 워크플로우를 따른다.

1. **작업 브랜치 = `dev`**: `git fetch origin && git checkout -B dev origin/dev`. 항상 `dev`에서만 작업·커밋한다. **`main` 직접 커밋·푸시는 금지**다.
2. **푸시**: `git add` → `git commit`(무엇을 왜 바꿨는지) → `git push origin dev`. 셸 푸시가 403 등으로 막히면 GitHub 웹 업로드(`https://github.com/GithubJoshuaPark/pickle-prjs-dash-board/upload/dev`)로 **`dev`에만** 올린다. 하위 폴더는 `/upload/dev/data`처럼 경로를 붙인다. 웹 업로드는 한 번에 100개 파일 제한. `/upload/main`은 쓰지 않는다.
3. **PR 생성**: `gh pr create --base main --head dev --title "…" --body-file …`. 막히면 브라우저로 `https://github.com/GithubJoshuaPark/pickle-prjs-dash-board/compare/main...dev`를 열어 PR을 만든다. PR 본문에 변경 파일·커밋 해시·검증 결과(raw MD5 · HTTP 200)를 적는다.
4. **머지·배포(소유자 Joshua)**: 소유자가 PR을 확인한 뒤 `main`으로 머지한다. 머지되면 GitHub Actions `Deploy to GitHub Pages`(`.github/workflows/deploy-pages.yml`: `npm ci` → `npm run typecheck` → `npm run build` → `configure-pages@v5` → `upload-pages-artifact@v3`(`path: dist`) → `deploy-pages@v4`)가 `dist/`를 Pages에 배포하고, `functions/**`·`firebase/**`·`firebase.json`·`.firebaserc`·워크플로우 파일이 바뀌었다면 해당 Firebase 자원 워크플로우(`Deploy Firebase Functions` · `Deploy Firestore Rules` · `Deploy Storage Rules` · `Deploy RTDB Rules`)가 함께 자동 배포한다. Pages Source가 **GitHub Actions**로 되어 있어야 `deploy-pages.yml`이 반영된다(소유자 설정 · 에이전트는 열지 않는다). **에이전트는 PR을 머지하지 않고 배포도 하지 않는다.**
5. **역머지(`main → dev`)**: 소유자가 배포 완료를 알리면 `git fetch origin && git checkout dev && git merge origin/main && git push origin dev`로 `origin/main`을 `dev`에 머지해 다음 작업을 준비한다.
6. **검증 시점**: `dev`에 올린 직후에는 `raw.githubusercontent.com/GithubJoshuaPark/pickle-prjs-dash-board/dev/<path>`의 HTTP 200·MD5를 확인한다. `main` 기준 raw·라이브 Pages·Firebase 배포(Functions · 규칙 3종)는 소유자 머지 뒤에 확인한다(아래 E).

### C-1. 새 공개 저장소 표준 1~4단계 (신규 저장소일 때만 — 이 저장소는 해당 없음)

1. **1단계 (사용자)**: 새 공개 저장소 생성·URL 전달.
2. **2단계 (에이전트)**: 앱 내 GitHub 연동/로그인 카드 없이, 브라우저에서 Google 로그인 화면을 바로 사용자에게 넘긴다(세션이 살아 있으면 바로 진행).
3. **3단계 (사용자)**: Google 로그인 후 `"I done"`(또는 완료 의사)을 알린다.
4. **4단계 (에이전트)**: `README.md`(목적·구조·실행·배포)를 최신 상태로 갖춰 변경 파일을 올린다(이 저장소는 2단계 푸시의 `dev` 경로). 소유자 메뉴는 열지 않는다. Pages가 꺼져 있으면 사용자에게 요청한다. 공개 URL **HTTP 200**, 핵심 기능, **콘솔 에러 0건**, **로컬-원격 MD5 일치**를 확인한다(아래 E). `data/dashboard.json`을 최신화한다(아래 D). 재배포 직후 옛 화면이 보이면 탭 또는 홈 화면 앱을 완전히 닫았다 다시 열도록 안내한다.

> `main` 반영 후 `raw.githubusercontent.com`이나 Pages가 몇 분간 404/구버전을 줄 수 있다. 404 한 번을 실패로 판단하지 말고 20~40초 간격으로 2~3회 이상 재확인한다. 커밋 SHA로 고정한 raw URL은 더 빨리 200이 된다.

---

## D. 대시보드 동기화 (필수)

- [ ] **다른 프로젝트를 배포했을 때**: 그 프로젝트의 `projects[]` 항목에서 `commitsCount`(실제 `main` 커밋 수), `commitSeries`, `lastUpdated`, `updatedAt`, 필요 시 `goalProgress`·`highlights`를 갱신하고, `timeline[]` 맨 앞에 새 항목(`tl-MMDD-슬러그`, `category: "project"`, `projectId`)을 추가한다. `meta.updatedAt`도 갱신한다.
- [ ] **이 대시보드 자체를 배포할 때**: 위 변경이 포함됐다면 `pickle-prjs-dash-board` 프로젝트의 `commitsCount`도 실제 커밋 수로 맞춘다(푸시 후 GitHub API로 재확인).
- [ ] `commitsCount`는 **손으로 추정하지 않는다.** GitHub API/`git rev-list`로 실제 `main` 커밋 수를 센다(레시피: `../skills/update-dashboard-and-validate/SKILL.md` 2단계).
- [ ] 동기화 후 `python3 scripts/validate_tokens.py` 0건 → 대시보드 `index.html`/`data/dashboard.json`을 다시 배포 → 라이브에서 새 내용 확인.
- [ ] 이 대시보드를 갱신하는 일은 "다른 프로젝트 배포"의 마지막 단계다. 빠뜨리면 프로젝트 상태가 실제와 어긋난다.

---

## E. 이중 검증 기준 (로컬 + 라이브)

- [ ] **로컬**: `npm run typecheck && npm run build` → `npm run preview`(→ `http://localhost:4173/pickle-prjs-dash-board/`, 개발 중에는 `npm run dev` → `http://localhost:5173/pickle-prjs-dash-board/`)를 390×844 Playwright로 열어 라이트/다크, 요약/시계열 탭, 상세 시트, 더보기 시트, 콘솔 에러 0, 로컬 404 0, 가로 넘침 0px을 확인한다(→ `../skills/verify-mobile-390/SKILL.md`).
- [ ] **원격 파일**: 배포한 주요 파일마다 `raw.githubusercontent.com/GithubJoshuaPark/pickle-prjs-dash-board/main/<path>`이 HTTP 200이고 로컬 파일과 **MD5가 일치**하는지 확인한다. `dev` 단계에서는 같은 경로의 `dev/<path>`로 먼저 확인할 수 있다. 최소 대상: `index.html`, `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `src/**`, `public/**`, `.github/workflows/deploy-pages.yml`, `.github/workflows/deploy-functions.yml`, `.github/workflows/deploy-firestore-rules.yml`, `.github/workflows/deploy-storage-rules.yml`, `.github/workflows/deploy-rtdb-rules.yml`, `data/dashboard.json`, `scripts/validate_i18n.py`, `scripts/sync_rtdb_i18n.py`, `scripts/validate_tokens.py`, `AGENTS.md`, `CLAUDE.md`, `README.md`, `.agents/rules/*.md`, `.agents/skills/**/SKILL.md`.
- [ ] **라이브**: `https://githubjoshuapark.github.io/pickle-prjs-dash-board/` HTTP 200, 응답 HTML의 MD5가 로컬 `dist/index.html`과 일치(또는 Pages 반영 후 일치 · 해시가 붙은 `assets/index-*.js`·`css` 도 확인), 그 URL을 390×844 Playwright로 열어 핵심 동작 + 콘솔 에러 0.
- [ ] 확인 결과(HTTP 코드, 바이트 수, MD5, 스크린샷 경로, 실패 시 원인)를 최종 보고에 남긴다. 도구 한계로 확인하지 못한 것은 숨기지 않고 그대로 적는다.

---

## F. 복사용 배포 체크리스트

```text
[배포 전]
- [ ] 작업 브랜치가 `dev`인가? (`git branch --show-current` → `dev` · `main` 직접 커밋 금지)
- [ ] 변경 파일 목록이 저장소 루트 기준 올바른 경로인가? (하위 폴더 사본 없음)
- [ ] git status에 tmp/·검증 스크립트·스크린샷·__pycache__·비밀 정보가 없는가?
- [ ] AGENTS.md·README.md·.agents/* 가 이번 변경과 일치하게 갱신됐는가?
- [ ] data/dashboard.json을 건드렸다면: python3 scripts/validate_tokens.py → 0건
- [ ] 0단계: OG/아이콘/manifest/테마/--app-font/PrjBtnStyle/🧹로컬캐시 보존 확인
- [ ] data/*.json 을 고쳤다면 public/data/ 사본도 같은 내용인가?
- [ ] npm run typecheck && npm run build 통과 · npm run preview 390×844 Playwright: 콘솔 에러 0 · 로컬 404 0 · 가로 넘침 0px · 라이트/다크 통과
- [ ] i18n: `python3 scripts/validate_i18n.py --all` PASS · `sync_rtdb_i18n.py --all --diff` 동일 · `--verify` HTTP 200

[배포 = dev 푸시 + PR]
- [ ] git add → commit(무엇을 왜 바꿨는지) → git push origin dev  (또는 /upload/dev)
- [ ] gh pr create --base main --head dev …  (또는 compare/main...dev) → PR URL·번호 기록 — 머지는 소유자가 한다
- [ ] 커밋 해시 기록

[머지·배포 후 — 소유자가 머지·배포 완료를 알렸을 때]
- [ ] git fetch origin && git merge origin/main && git push origin dev  (main → dev 역머지)
- [ ] raw.githubusercontent.com/<계정>/<repo>/main/<path> HTTP 200 · MD5 일치 (주요 파일 전부)
- [ ] GitHub Actions Deploy to GitHub Pages success (Pages Source = GitHub Actions) 확인
- [ ] https://githubjoshuapark.github.io/<repo>/ HTTP 200 · MD5 일치
- [ ] 라이브 URL 390×844: 핵심 동작 · 콘솔 에러 0 · 넘침 0
- [ ] data/dashboard.json 동기화(commitsCount=실제 main 커밋 수, timeline 추가, meta.updatedAt) → validate 0건 → 재배포
- [ ] 소유자 메뉴(Settings/Environments/Pages 등)를 한 번도 열지 않았는가?
- [ ] 최종 보고: 변경 파일, 커밋 해시, HTTP/MD5 결과, 미확인 사항
```
