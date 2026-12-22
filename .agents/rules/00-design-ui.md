# 00 · 디자인·UI 전역규칙 (Pickle Projects Dashboard)

> **이 문서의 성격**: 반드시 지켜야 할 **규칙(MUST / MUST NOT)** 체크리스트다.
> 화면 구조·DOM ID·저장소 키·데이터 스키마 같은 **사실**은 [`../../AGENTS.md`](../../AGENTS.md), 실행 순서는 `.agents/skills/`를 본다. 여기에 사실을 다시 적지 않는다.
> 적용 시점: `index.html`·`src/**`(React 컴포넌트·훅·스타일)·`public/**`(정적 자산·`assets/`·`data/` 미러)·루트 `assets/*.js` 공통 모듈·아이콘·OG 이미지·공유 문구·화면 스크린샷을 만들거나 고칠 때 **항상**.

---

## 1. 최상위 디자인 원칙 (2026-12-19 확정 — 전 프로젝트 공통)

- [ ] **극단적 UI를 추구한다.** 한 화면의 첫 눈에 보이는 것은 "핵심 콘텐츠 + 주요 행동 하나"뿐이어야 한다. 보조 기능은 `···` 더보기·접힘(`▶`)·바텀 시트로 접는다. 정보를 추가하는 대신 접거나 합칠 방법을 먼저 찾는다.
- [ ] **중복·반복을 지양한다.** 같은 목적지·같은 기능·같은 문구를 두 곳에 두지 않는다. 이미 있는 버튼/링크/설정이면 새로 만들지 말고 그 자리를 쓴다. (예: 더보기 시트에 이미 있는 링크를 다른 시트/하단에 또 두지 않는다.)
- [ ] **모든 요소에 명확한 존재·기능의 이유와 설명력이 있어야 한다.** "왜 이 요소가 이 화면에 있는가?"에 한 문장으로 답할 수 없으면 넣지 않는다. 새 요소를 넣을 때는 ① 사용자 목적 ② 없을 때의 손해 ③ 기존 요소로 대체 불가능한 이유를 커밋 메시지나 작업 보고에 적는다.
- [ ] **심미적 아름다움도 함께 추구한다.** "단순"은 정보의 층을 걷어내라는 뜻이고 질감(투명 유리·부드러운 그림자·절제된 모션·일관된 둥근 모서리)을 빼라는 뜻이 아니다.
- [ ] **단계적 원자적 개발**: 수정 전에 원인 분석과 단계 표를 먼저 만들고, 한 단계에 한 가지 변경·검증만 한다. 사용자가 "n차 마감"을 말하면 그 시점을 버전으로 확정한다.

---

## 2. 화면 구조 불변식 (이 대시보드에서의 극단적 단순화)

- [ ] 요약 탭 첫 화면은 **`1줄 KPI 알약 3개 + 프로젝트 카드 목록 + 접힘 바 2개`**를 넘지 않는다. KPI 알약은 `여정 일수 · 프로젝트 · 누적 커밋` 3개만.
- [ ] 헤더는 `타이틀(brandTitle) + 🔍(btnToggleSearch) + 원형 공유(shareBtn) + ···(btnMore)`로 슬림하게 유지한다. 항상 보이는 보조 버튼을 늘리지 않는다.
- [ ] `일정 · 주간 통계`(`#btnToggleInsights`)와 `학습 · Task`(`#btnToggleExtra`)는 **접힌 상태가 기본**이고, 펼칠 때만 렌더한다(지연 렌더 유지).
- [ ] 프로젝트 카드는 **1줄 요약 카드**(`.proj-card`: 제목 줄 + `summary` 1줄)만 둔다. 카드에 메타·버튼을 더 얹지 않는다(상세는 상세 시트에서).
- [ ] 목록이 길어지면 나열하지 말고 **페이지네이션**(학습/Task 5건, 시계열 10건)을 유지한다. 10,000건 규모에서도 첫 화면이 가볍게 유지돼야 한다.
- [ ] 새 기능이 들어갈 자리는 이 순서를 따른다: ① 기존 시트의 같은 종류 항목 옆 ② `···` 더보기 시트의 `.menu-btn` ③ 상세 시트의 섹션. 상단 바·탭·첫 화면에 바로 노출하지 않는다.

---

## 3. 공간 절약형 순환토글 (2026-12-18~19 전역규칙)

- [ ] 선택지가 2~4개이고 공간이 모자라면 **버튼을 나열하지 말고 하나의 순환토글**로 만든다. 현재 순환/토글 패턴: 테마(☀️/🌙), UI 언어(`한`↔`En` 2분할), 좋아요 필터(🤍↔❤️), 탭(요약↔시계열), `FontSelect`(시트에서 1개 선택), `PickleFontSize`(4단계 `Aa` 도트 순환 — 더보기 시트 `#moreCtrlLabel` 옆에 현재 값 `· +2` 를 `#moreFsValue` 로 `--accent` 색 표시).
- [ ] 새 토글은 상태가 한눈에 읽혀야 한다: 현재 값 라벨/`aria-pressed`/`aria-expanded`를 반드시 갱신한다.
- [ ] 선택지를 한 번에 나열해 고르게 하지 않는다 — 버튼 하나를 먼저 두고, 누른 뒤에 갈래를 보여 준다.

---

## 4. 모바일 390×844 우선 · 터치

- [ ] **모든 판단은 390×844(iPhone 14급) 세로 화면에서 먼저** 한다. 가로 넘침 0px(`document.documentElement.scrollWidth <= 390`, 카드·시트 내부 스크롤 허용), 글자 잘림·겹침 0건.
- [ ] `viewport`는 `width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover`를 유지한다.
- [ ] 더블 탭 확대 방지: 버튼·칩에 `touch-action: manipulation`, 전역 `user-select: none`(입력 필드·키 복사 텍스트 예외) 유지.
- [ ] 터치 타깃은 최소 40×40px(가급적 44×44px). `#btnMore`, `#shareBtn`, `#detailLikeBtn`처럼 작은 원형 버튼도 예외 아님.
- [ ] `env(safe-area-inset-*)`로 하단 홈 인디케이터·노치를 피한다.

---

## 5. 화이트 기본 · 다크 모드 · 테마

- [ ] **화이트가 기본**이다. `html[data-theme="dark"]`일 때만 어두운 팔레트. 속성이 없으면 라이트로 동작해야 한다.
- [ ] 테마는 `<head>` 인라인 스크립트가 `pickle-dash:theme-v1`을 읽어 **첫 페인트 전에** `data-theme`을 적용해야 한다(깜빡임 금지).
- [ ] 새 컴포넌트는 라이트/다크 **양쪽 색**을 정의한다. 다크에서 흰 배경·검은 글자·안 보이는 테두리가 남지 않게 `html[data-theme="dark"] …` 선택자를 함께 추가한다.
- [ ] `theme-color` meta는 상태에 맞게 유지한다(라이트 `#0b8f7a`, 다크는 배경색 계열). 강조색은 하나(`--accent: #0b8f7a`)로 유지한다.

---

## 6. 타이포그래피 & `--app-font` 전면 상속

- [ ] 글씨체는 `useFontSelect` 훅 + `FontSelectModal`(`src/hooks/useFontSelect.ts` · `src/components/FontSelectModal.tsx`, `storageKey: 'pickle-dash:font-v1'`, `defaultFontId: 'gaegu'`, `cssVar: '--app-font'`)이 관리한다. 새 글씨체를 코드에 직접 박지 않는다. 공통 원본 스크립트는 루트 `assets/font-select.js`다.
- [ ] **`button`, `input`, `textarea`, `select`, `a`를 포함한 모든 텍스트 요소가 `font-family: inherit` 또는 `var(--app-font, …)`를 상속해야 한다.** iOS Safari는 버튼·입력·시트 내부가 기본 시스템 서체로 남기 쉽다 — 새 요소를 만들 때 `font-family`를 빠뜨리지 않는다.
- [ ] 글자 크기는 `useFontSize` 훅 + `FontSizeToggle`(`src/hooks/useFontSize.ts` · `src/components/FontSizeToggle.tsx`, `storageKey: 'pickle-dash:font-size-step'`, 0/+2/+4/+6px, CSS 변수 `--fs-delta`)로 조절되고 — **저장값이 없는 첫 진입의 기본값은 step 1(+2px)** 이며 저장값(`0`~`3`)이 있으면 그대로 유지한다(PR #21),, 동적 텍스트까지 자동 스케일된다(`MutationObserver`). 고정 `font-size`만 있는 새 영역은 이 스케일에서 빠지지 않았는지 확인한다. 상단 바·탭 바·미니 버튼처럼 제외된 곳은 `exclude` 배열 규칙을 따른다.
- [ ] 한글은 `word-break: keep-all`, 숫자/영문은 `font-variant-numeric` 등 가독성 규칙을 유지. 말줄임은 한 줄(`white-space: nowrap; text-overflow: ellipsis; overflow: hidden;`)로 처리한다.

---

## 7. 버튼 & `PrjBtnStyle` 공통 컴포넌트

- [ ] 모든 버튼은 `usePrjBtnStyle`(`src/hooks/usePrjBtnStyle.ts` · `src/styles/prj-btn.css`, 공통 원본 `assets/prj-btn-style.js`)의 `.prj-btn` 계열 스타일(투명 유리 `blur(16px) saturate(185%)` + 베벨 + 눌림 `.prj-pressed` `translateY(1.5px) scale(0.92)` + 0/90/180ms 3중 물 수제비 파동 + Web Audio G5 `783.99Hz` 솔 음)을 쓴다. 새 버튼을 위해 글래스 스타일을 따로 작성하지 않는다.
- [ ] `usePrjBtnStyle` 옵션(`selector: 'button:not(.pwa-close):not(.pwa-tab):not(.pwa-native-btn):not(.pwa-copy-btn), .btn-primary, .detail-git-link'`, `primarySelector: '.btn-primary'`, `iconSelector: '.btn-like-mini, .btn-key-mini, .btn-close, .search-clear, .btn-more, .btn-share'`)을 유지한다. 나중에 생기는 동적 버튼(프로젝트 카드 📋, 시계열 카드 🤍/📋, 시트의 닫기 버튼 포함)도 자동으로 향상되는지 확인한다.
- [ ] 주요 행동은 한 화면에 하나만 `primarySelector`(`.btn-primary`) 강조를 준다.
- [ ] 사운드는 사용자 제스처 뒤에만 낸다(`AudioContext` `suspended`/`interrupted`면 `resume()` 재시도). 음소거 설정이 있는 화면은 이를 존중한다.

---

## 8. `🧹 로컬 캐시 초기화` 규칙 (사용자 데이터 보존)

- [ ] 이 앱의 `#menuClearCache`("🧹 로컬 캐시 초기화")는 **사용자 설정·기록을 남기고 캐시만** 비운다. 지워도 되는 것은 `pickle-dash:data-cache-v1`(Firebase 데이터 캐시)·`pickle-dash:snapshot-v1`(정적 데이터 스냅샷)·`pickle-dash:gh-live-v1`(GitHub 라이브 캐시) **세 키뿐**이다.
- [ ] **절대 지우지 않는다**: `pickle-dash:theme-v1`, `pickle-dash:lang-v1`, `pickle-dash:likes:projects`, `pickle-dash:likes:timeline`, `pickle-dash:font-v1`, `pickle-dash:font-size-step`.
- [ ] 캐시 초기화 후에는 `location.reload()`로 최신 데이터를 다시 받는다(Firestore → `data/dashboard.json` 폴백). 확인 문구(토스트/라벨)는 `🧹 로컬 캐시 초기화`로 유지한다.
- [ ] **서비스 워커 캐시 (자동 스탬프 · PR #30)**: 이 앱은 `public/sw.js` → `dist/sw.js` 자동 스탬프 Service Worker를 쓴다 — `CACHE_NAME` 은 빌드 시 `dashboard-sw-YYYYMMDD-HHmmss-shortSha` 로 자동 주입(`public/sw.js` 기본값 `dashboard-sw-dev`)되므로 **수동 범프는 필요 없다**. `activate` 는 현재 `CACHE_NAME` 외 이전 `dashboard-sw-*` 캐시만 삭제하고, 같은 `github.io` 오리진의 다른 앱 캐시(`tld-*` · `daily-express-sw-*`)는 절대 지우지 않는다. 새 정적 자산을 추가하면 `public/sw.js` `CORE_ASSETS` 에도 넣는다. `🧹 로컬 캐시 초기화`(`#menuClearCache`)는 `dashboard-sw-*` 캐시만 삭제 + 이 앱 스코프(`BASE_URL`)의 SW 등록만 해제 + `?_cb=` 캐시 우회 새로고침을 함께 수행한다.

---

## 9. 모션 · 접근성

- [ ] 과하지 않은 순수 CSS/JS 모션(순차 등장, 카드 팝, 시트 슬라이드)만 쓴다. `prefers-reduced-motion: reduce`에서는 장식 모션만 줄이고 핵심 피드백(토스트·좋아요·저장 완료)은 유지한다.
- [ ] `@keyframes` 안에서 CSS 변수 `calc()`를 조합하지 않는다. 위치 이동은 `transform: translate3d()`·Web Animations API 우선.
- [ ] 모달/시트는 `role="dialog"`, `aria-modal="true"`, 닫기 버튼, 바깥 클릭 닫기를 갖춘다. 토글은 `aria-pressed`, 접힘은 `aria-expanded`, 토스트는 `role="status" aria-live="polite"`.

---

## 10. 데이터 표시 · 문구 불변식

- [ ] KPI 라벨은 **`프로젝트`**(En: `Projects`)이며 공개+비공개 전체 수(`projects.length`)를 센다. `공개 프로젝트`로 되돌리지 않는다.
- [ ] `visibility: "private"` 카드는 `.proj-card.is-private`(라이트 `rgba(239,68,68,0.78)` · 다크 `rgba(248,113,113,0.82)` 1.5px 빨강 테두리) + `.proj-lock` 🔒(`title`/`aria-label`: `비공개 저장소`/`Private repository`)를 유지하고, 상세 시트의 `#detailGitLink`는 숨긴다.
- [ ] 프로젝트·학습·Task·타임라인·일정 제목/요약은 **명사형 토큰화** 규칙(백틱 금지, 서술형 종결 금지, ` · ` 구분, 길이 상한)을 지킨다. `data/dashboard.json`을 고치면 `python3 scripts/validate_tokens.py` 0건이 필수다 — 실행 절차는 `../skills/update-dashboard-and-validate/SKILL.md`.
- [ ] 인식표 키 복사 형식 `[PKL:{PRJ|LRN|TSK|TL|CMT}:{id}] {제목}`을 유지한다.
- [ ] 아이콘·OG 썸네일에 **숫자·고정 텍스트를 넣지 않는다**(프로젝트 수·커밋 수는 수시로 바뀐다).

---

## 11. UI 변경 커밋 전 체크리스트 (복사해 사용)

```text
- [ ] 1. 한 화면의 핵심은 하나인가? 새로 보이는 요소가 기존 요소와 중복되지 않는가?
- [ ] 2. 새 요소의 존재 이유를 한 문장으로 설명할 수 있는가?
- [ ] 3. 접을 수 있는 것을 접었는가(접힘 바/시트/순환토글)? 390×844에서 첫 화면이 넘치지 않는가?
- [ ] 4. 라이트(기본)·다크 양쪽에서 색·테두리·대비가 정상인가?
- [ ] 5. 새 버튼/입력/시트가 PrjBtnStyle(.prj-btn)과 --app-font 상속(font-family: inherit)을 따르는가?
- [ ] 6. 글자 크기(PickleFontSize)와 글씨체(FontSelect)가 새 영역에 적용되는가?
- [ ] 7. 🧹 로컬 캐시 초기화가 사용자 설정·좋아요·언어·테마·글씨체를 지우지 않는가?
- [ ] 8. private 표시·KPI 라벨·인식표 형식 등 §10 불변식을 건드리지 않았는가? 새 UI 문구는 `data/pickle-prjs-dash-board_i18n.json`(ko·en)에 반영하고(📲 `PwaInstallSheet` 시트는 자체 스타일 버튼 4종이 유리 버튼 향상 제외 대상인지 확인) `validate_i18n.py` PASS·RTDB 반영(§12)을 마쳤는가?
- [ ] 9. data/dashboard.json을 고쳤다면 python3 scripts/validate_tokens.py 0건 · public/data/ 사본도 맞췄는가? 변경 후 `npm run typecheck && npm run build`를 통과했는가?
- [ ] 10. .agents/skills/verify-mobile-390/SKILL.md의 콘솔 에러 0 · 가로 넘침 0px · 스크린샷 확인을 통과했는가?
```

---

## 12. UI i18n 후속 규칙 (필수 · 2026-12-19)

UI 문구·라벨·토스트·aria 문구를 **추가·수정할 때는 같은 작업에서 i18n 정본·내장 사본·RTDB까지 반드시 후속 반영**한다.

- [ ] **정본은 `data/pickle-prjs-dash-board_i18n.json`** 한 파일이다. `strings.ko`·`strings.en` **두 언어 모두** 키를 채운다(빈 값 금지). `{placeholder}`는 언어 간 이름을 똑같이 맞춘다. 중첩 객체 대신 평탄한 키로 둔다.
- [ ] React 소스(`src/**/*.{ts,tsx}`)는 `useRtdbI18n`의 `t('key')`로 `I18N[lang][key]`를 읽는다. `I18N` 리터럴을 직접 만들지 않고 정본 JSON(`data/pickle-prjs-dash-board_i18n.json`)을 고친 뒤 `public/data/` 사본을 맞추고 `npm run build`로 번들을 재생성한다(Dashboard 는 `embed_html` 이 없어 `--embed` 대상이 아니다).
- [ ] 키를 추가·수정·삭제했으면 **`version`을 올린다**: `python3 scripts/sync_rtdb_i18n.py --project pickle-prjs-dash-board --bump --deploy --verify` (내용이 바뀌었을 때만 `version` +1 · `updatedAt` KST 자동 갱신 → RTDB `/i18n/pickle-prjs-dash-board` PUT → 공개 GET HTTP 200·version·본문 일치 확인). 이어서 `data/pickle-prjs-dash-board_i18n.json`을 `public/data/`에 맞추고 `npm run build`.
- [ ] `python3 scripts/validate_i18n.py --all` → `[PASS]`(exit 0): 스키마 · 언어 간 키 누락/추가 · 빈 값 · `{placeholder}` 불일치 · `t('key')` 미등록 참조(Dashboard 스캔 = `index.html` + `src/**/*.{ts,tsx}`, `builtin skip`).
- [ ] 기기 캐시 `localStorage['pickle-prjs-dash-board_i18n_v1']`는 RTDB 버전 비교로 자동 최신화되고, `🧹 로컬 캐시 초기화`는 이 키를 지우지 않는다. 배포 후 390×844 라이브 검증에서 캐시 기록·RTDB `version.json` HTTP 200을 확인한다.
- [ ] 인증 키(`joshua-24f46-adminsdk.json`)·토큰은 저장소에 절대 넣지 않는다(`GOOGLE_APPLICATION_CREDENTIALS` → `~/.config/firebase/joshua-24f46-adminsdk.json`). 스크립트는 `Path(__file__)` 기준 상대경로 — 정본은 이 저장소 `scripts/`, 각 프로젝트 `scripts/`에 같은 사본을 둔다.
- [ ] RTDB `/i18n` 규칙은 `.read: true` · `.write: false` · `.validate: "false"`(공개 읽기 전용) — `scripts/firebase_rtdb_rules.py --deploy --yes` 로만 바꾼다.
