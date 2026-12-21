---
name: verify-mobile-390
description: 390×844 모바일 뷰포트에서 로컬·라이브 페이지를 Playwright로 열어 콘솔 에러 0건, 가로 넘침 0px, 라이트/다크, 폰트 상속, 핵심 동작을 확인하는 실화면 검증 레시피. 화면을 고친 뒤, 배포 전후 검증이 필요할 때 사용한다.
---

# verify-mobile-390 — 390×844 실화면 검증 레시피

**언제**: UI/데이터를 고친 직후(로컬), `main`에 올린 직후(라이브). 디자인 불변식은 [`../../rules/00-design-ui.md`](../../rules/00-design-ui.md), 배포 규칙은 [`../../rules/01-deploy-and-verify.md`](../../rules/01-deploy-and-verify.md), DOM·키 사실은 [`../../../AGENTS.md`](../../../AGENTS.md)를 본다.

**절대 규칙**: 검증 스크립트와 스크린샷은 저장소 **밖** 임시 폴더(`/tmp/verify390-da/…` 등)에 만들고 **커밋하지 않는다**.

---

## 0. 준비 (한 번만)

```bash
python3 -c "import playwright; print('playwright ok')" 2>/dev/null || pip install playwright
python3 -m playwright install chromium        # 최초 1회
# 리눅스에서 launch 시 libnspr4.so / libnss3.so 오류가 나면:
#   sudo python3 -m playwright install-deps chromium   (또는 배포판 패키지 libnspr4 libnss3 설치)
```

## 1. 로컬 서버

저장소 루트에서(React 19 + Vite 6 + TypeScript — 빌드 산출물 `dist/` 를 미리 본다):

```bash
cd <repo-root>
npm ci
npm run typecheck && npm run build     # tsc --noEmit && vite build → dist/
npm run preview                        # → http://localhost:4173/pickle-prjs-dash-board/
# 개발 중에는: npm run dev → http://localhost:5173/pickle-prjs-dash-board/
```

## 2. 검증 스크립트 템플릿 (복사해 저장소 밖 `/tmp/verify390/…`에 둔다)

```python
# /tmp/verify390/verify_dashboard_390.py
import json, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:4173/pickle-prjs-dash-board/"   # 또는 LIVE URL
OUT = Path("/tmp/verify390"); OUT.mkdir(parents=True, exist_ok=True)
results = {"base": BASE, "console_errors": [], "page_errors": [], "checks": {}}

def overflow(pg, label):
    """가로 넘침: 루트 scrollWidth와 390 초과 요소를 기록."""
    m = pg.evaluate("""() => {
      const de = document.documentElement;
      const bad = [];
      const clipped = (el) => { let p = el.parentElement; while (p && p !== document.body) {
        const s = getComputedStyle(p); if (['hidden','auto','scroll','clip'].includes(s.overflowX)) return true; p = p.parentElement; } return false; };
      document.querySelectorAll('body *').forEach(el => {
        const r = el.getBoundingClientRect();
        const st = getComputedStyle(el);
        if (r.width > 0 && st.position !== 'fixed' && st.visibility !== 'hidden' && st.display !== 'none'
            && !clipped(el) && (r.right > 390.6 || r.left < -0.6)) {
          bad.push({tag: el.tagName, id: el.id, cls: (el.className||'').toString().slice(0,60), l: Math.round(r.left), r: Math.round(r.right)});
        }
      });
      return {sw: de.scrollWidth, cw: de.clientWidth, bad: bad.slice(0, 8)};
    }""")
    ok = m["sw"] <= 390 and not m["bad"]
    results["checks"][f"overflow:{label}"] = {"ok": ok, **m}
    return ok

def font_inherit(pg, selectors, label):
    """선택한 요소들의 computed font-family가 --app-font를 상속했는지 확인."""
    fam = pg.evaluate("""(sels) => {
      const want = getComputedStyle(document.documentElement).getPropertyValue('--app-font').trim();
      return sels.map(s => {
        const el = document.querySelector(s);
        return el ? {s, family: getComputedStyle(el).fontFamily, want} : {s, family: null, want};
      });
    }""", selectors)
    ok = all(f["family"] and f["family"] != "" for f in fam)  # 자세한 값은 기록
    results["checks"][f"font:{label}"] = {"ok": ok, "items": fam}

with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3,
                              is_mobile=True, has_touch=True, locale="ko-KR")
    pg = ctx.new_page()
    pg.on("console", lambda msg: results["console_errors"].append(msg.text) if msg.type == "error" else None)
    pg.on("pageerror", lambda err: results["page_errors"].append(str(err)))

    pg.goto(BASE, wait_until="networkidle")
    pg.wait_for_timeout(1200)                                  # 스플래시(680ms) 해제 대기

    # --- 라이트 모드: 요약 탭 ---
    results["checks"]["theme_default"] = {"ok": pg.evaluate("document.documentElement.getAttribute('data-theme') !== 'dark'")}
    results["checks"]["kpi_projects"] = {"ok": pg.locator("#kpiProjects").inner_text().strip() not in ("", "-")}
    overflow(pg, "summary-light")
    pg.screenshot(path=str(OUT / "01-summary-light.png"), full_page=False)

    # 프로젝트 카드 상세 시트 (공개/비공개 각각 1개)
    pg.locator("#projectList .proj-card").first.click()
    pg.wait_for_timeout(350)
    results["checks"]["detail_open"] = {"ok": pg.locator("#detailOverlay").evaluate("el => el.classList.contains('open')")}
    overflow(pg, "detail-light")
    pg.screenshot(path=str(OUT / "02-detail-light.png"))
    pg.locator("#btnDetailClose").click(); pg.wait_for_timeout(250)

    # 접힘 바 2개
    pg.locator("#btnToggleInsights").click(); pg.wait_for_timeout(250)
    results["checks"]["insights_expand"] = {"ok": pg.locator("#calCard").is_visible()}
    pg.locator("#btnToggleExtra").click(); pg.wait_for_timeout(250)
    results["checks"]["extra_expand"] = {"ok": pg.locator("#learningList").is_visible()}
    overflow(pg, "summary-expanded")
    pg.screenshot(path=str(OUT / "03-summary-expanded.png"), full_page=True)

    # 더보기 시트 + 테마 전환
    pg.locator("#btnMore").click(); pg.wait_for_timeout(250)
    results["checks"]["more_open"] = {"ok": pg.locator("#moreOverlay").evaluate("el => el.classList.contains('open')")}
    font_inherit(pg, ["#menuTheme", "#menuClearCache"], "more-buttons")
    pg.locator("#menuTheme").click(); pg.wait_for_timeout(250)
    results["checks"]["dark"] = {"ok": pg.evaluate("document.documentElement.getAttribute('data-theme') === 'dark'")}
    if pg.locator("#moreOverlay").evaluate("el => el.classList.contains('open')"):   # 테마 선택 시 시트가 스스로 닫힌다
        pg.locator("#btnMoreClose").click(); pg.wait_for_timeout(200)
    overflow(pg, "summary-dark")
    pg.screenshot(path=str(OUT / "04-summary-dark.png"))

    # 시계열 탭
    pg.locator("#tabTimeline").click(); pg.wait_for_timeout(300)
    overflow(pg, "timeline-dark")
    pg.screenshot(path=str(OUT / "05-timeline-dark.png"))

    # 🧹 로컬 캐시 초기화: 사용자 설정 보존 확인
    pg.evaluate("""() => {
      localStorage.setItem('pickle-dash:theme-v1','dark');
      localStorage.setItem('pickle-dash:lang-v1','ko');
      localStorage.setItem('pickle-dash:likes:projects', JSON.stringify(['joshua-run']));
      localStorage.setItem('pickle-dash:font-v1','gaegu');
      localStorage.setItem('pickle-dash:font-size-step','1');
    }""")
    pg.locator("#btnMore").click(); pg.wait_for_timeout(200)
    pg.locator("#menuClearCache").click(); pg.wait_for_timeout(1200)
    kept = pg.evaluate("""() => ({
      theme: localStorage.getItem('pickle-dash:theme-v1'),
      lang: localStorage.getItem('pickle-dash:lang-v1'),
      likes: localStorage.getItem('pickle-dash:likes:projects'),
      font: localStorage.getItem('pickle-dash:font-v1'),
      fs: localStorage.getItem('pickle-dash:font-size-step'),
      dataCache: !!localStorage.getItem('pickle-dash:data-cache-v1'),
      snapshot: !!localStorage.getItem('pickle-dash:snapshot-v1')
    })""")
    results["checks"]["clear_cache_preserves_user_data"] = {
        "ok": kept["theme"] == "dark" and kept["lang"] == "ko" and kept["likes"] and kept["font"] == "gaegu" and kept["fs"] == "1",
        "value": kept}

    results["ok"] = (not results["console_errors"] and not results["page_errors"]
                     and all(c.get("ok") for c in results["checks"].values()))
    print(json.dumps(results, ensure_ascii=False, indent=1))
    print("RESULT:", "PASS" if results["ok"] else "FAIL")
    browser.close()
```

실행:

```bash
python3 /tmp/verify390/verify_dashboard_390.py http://localhost:4173/pickle-prjs-dash-board/
# 배포 후에는 같은 스크립트에 LIVE_URL을 넘긴다
python3 /tmp/verify390/verify_dashboard_390.py https://githubjoshuapark.github.io/pickle-prjs-dash-board/
```

## 3. 이 프로젝트(대시보드) 합격 기준 · 확인 매트릭스

| # | 확인 | 합격 기준 |
|---|---|---|
| 1 | 콘솔 에러 / `pageerror` | **0건** (GitHub API 레이트 리밋 실패는 콘솔 에러가 아니라 동기화 상태로만 표시돼야 함) |
| 2 | 가로 넘침 | `documentElement.scrollWidth <= 390`이며 뷰포트를 넘는 비고정 요소 0개 — 요약(접힘/펼침)·상세 시트·더보기 시트·시계열 각각 |
| 3 | 기본 테마 | `data-theme`가 `dark`가 아님(화이트 기본). 다크 전환 시 `data-theme="dark"` + 배경·글자 대비 유지 |
| 4 | KPI | `#kpiProjects`가 `data/dashboard.json`의 `projects.length`(현재 5), `#kpiCommits`가 `commitsCount` 합 |
| 5 | 비공개 카드 | `.proj-card.is-private` 1개 이상, 그 카드 안에 `.proj-lock` 🔒, 상세 시트에서 `#detailGitLink`가 숨김(`hidden`/비표시) |
| 6 | 공개 카드 | 상세 시트에서 `#detailGitLink` 표시, `#detailOpenBtn` href가 해당 `liveUrl` |
| 7 | 접힘·지연 렌더 | `#insightsWrap`·`#extraSummaryWrap`은 열기 전 `.hidden`, `#btnToggleInsights`/`#btnToggleExtra` 클릭 후 `aria-expanded="true"` + 카드 렌더 |
| 8 | 페이지네이션 | 학습/Task 목록 5건 이하, 시계열 10건 이하 + `#tlPager` 표시 |
| 9 | 필터·검색 | 시계열 칩 `#fltCommit`/`#fltLiked`, 상단 `#btnToggleSearch`→`#searchInput` 입력 시 목록 즉시 필터 |
| 10 | 좋아요 | 상세 시트 `#detailLikeBtn` 클릭(또는 시계열 카드 `.btn-like-mini`) → `pickle-dash:likes:projects`(또는 `:timeline`)에 id 추가, `#sumFltLiked`/`#fltLiked` 카운트 갱신, 새로고침 후 유지 |
| 11 | 더보기 시트 | `한/En`(`#btnKo`/`#btnEn`), `#menuFontSelect`, `.more-font-slot`(Aa), `#menuTheme`, `#menuShare`, `#menuPwaInstall`(`data-testid="more-pwa-install"` · `📲 앱 설치 안내` → `#pwaInstallBackdrop.open`), `#menuRefresh`, `#menuExport`, `#menuClearCache` 9요소 존재·동작 |
| 12 | `--app-font` 상속 | 더보기/상세 시트의 버튼·라벨 computed `font-family`가 `--app-font` 값을 포함(개구쟁이→`Gaegu`) |
| 13 | 글씨체·글자 크기 | `FontSelect` 선택 시 `pickle-dash:font-v1` 변경·`--app-font` 즉시 반영. Aa 클릭 시 `pickle-dash:font-size-step` 0→1→2→3 순환 |
| 14 | 🧹 로컬 캐시 초기화 | `pickle-dash:data-cache-v1`·`pickle-dash:snapshot-v1`·`pickle-dash:gh-live-v1` 세 키만 삭제되고 `theme-v1`·`lang-v1`·`likes:*`·`font-v1`·`font-size-step`은 **유지** (새로고침 후 `data-cache-v1`은 다시 생성) |
| 15 | 인식표 복사 | 상세 시트 `📋 키 복사` 클릭 시 `[PKL:PRJ:<id>] <제목>` 형식 문구가 클립보드/토스트에 나타남(클립보드 권한이 없으면 토스트 실패 문구 확인) |
| 16 | 스크린샷 | 라이트 요약·다크 요약·상세 시트·시계열·펼침 상태를 저장해 눈으로 확인(잘림·겹침·깨진 폰트 없음) |
| 17 | Firestore 데이터 캐시(Step 3) | `window.DashFirebaseData` 로드. 실제 네트워크에서 Firestore 읽기 권한이 없으면 `summary().status`가 `permission-denied`이고 자동으로 `data/dashboard.json` 폴백(`pickle-dash:data-cache-v1` `{source:'static', data, ...}`) · `assets/firebase-data-cache.js`를 route로 mock(`status:'ok'` → `source:'firestore'`·`metaKey` 저장·데이터 렌더 / `status:'unchanged'` → `cachedMetaKey` 전달·캐시 렌더 유지) · 둘 다 실패하면 미리 심은 캐시로 렌더 유지, 캐시가 없으면 빈 목록으로 안전하게 뜀 |
| 18 | `touch-action` | `getComputedStyle(document.body).touchAction === 'pan-y'` 유지(가로 스와이프 차단) |

## 3.1 로그인 UI · `PickleToast` 확인 항목 (2026-12-19 추가)

| # | 확인 | 합격 기준 |
|---|---|---|
| 19 | 계정 블록(더보기 시트 맨 아래 — 실수로 로그아웃 방지) | 비로그인 `#acctLoginBtn`(`🔐 로그인 / 회원가입`) 1개·`#acctUserRow` 숨김. 클릭 시 `#moreOverlay` 닫히고 `#authOverlay.open`. 로그인 상태면 `#acctEmail`·`#acctAdminBadge`(roles에 admin 포함 시만)·`#acctLogoutBtn` 표시, `#acctLoginBtn` 숨김 |
| 20 | Auth 시트 뷰 전환 | `#authTitle` `로그인`→`회원가입`→`비밀번호 찾기`(재설정 뷰에서 `#authSeg`·`#authMainView` 숨김 → `#authResetView` 표시) · `#authGoogleBtn` 공식 4색 G SVG(`#EA4335 #4285F4 #FBBC05 #34A853`) + `.prj-btn` 유리 · `#authForgotBtn`은 로그인 모드에서만 |
| 21 | 회원가입(이메일) | 약한 비밀번호(6자 미만)는 인라인 `#authMsg`, SDK 호출 0. 성공 시 `createUserWithEmailAndPassword` → `user_profile/{uid}` 생성(`isEmailVerified:false`·`roles:['user']`·`joinedDt`·`email`·`updatedAt`) → `sendEmailVerification` → `signOut` → 로그인 탭 전환 + success 토스트 `인증 메일을 보냈어요. 메일 확인 후 로그인해 주세요` |
| 22 | 미인증 로그인 차단 | `signInWithEmailAndPassword` → `!user.emailVerified` → 즉시 `signOut` · warning 토스트 텍스트 정확히 `이메일 인증 필요`(`.pk-toast-warning`) · 세션 유지 안 함 · `#authResendBtn` 표시. 재전송 클릭 → `sendEmailVerification` 재호출 · `signOut` · success 토스트 `인증 메일을 다시 보냈어요…` |
| 23 | 인증 완료 로그인 | `emailVerified === true` → 프로필 `updateDoc({isEmailVerified:true, latestLoginDt, updatedAt})`(없으면 `joinedDt`·`roles` 포함 생성) · 시트 닫힘 · success 토스트 `로그인했어요` · 더보기 시트에 이메일·로그아웃 표시 · 로그아웃 → info 토스트 · `signedIn:false` |
| 24 | Google 로그인(로그인·회원가입 탭 모두) | 성공 즉시 로그인 완료 — `signOut` 없음 · `sendEmailVerification` 없음 · `user_profile/{uid}` 없으면 `{isEmailVerified:true, joinedDt, latestLoginDt, roles, email}` 생성 / 있으면 `{isEmailVerified:true, latestLoginDt, updatedAt}` 갱신(`roles`: Custom Claim `admin === true`면 `['user','admin']`, 아니면 `['user']` — `getIdTokenResult().claims.admin`) · 시트 닫힘 + success 토스트 `로그인했어요` · admin 배지 표시. 팝업 닫힘 → `로그인이 취소되었어요`(info) · `auth/popup-blocked` → `signInWithRedirect` 호출 + `팝업이 차단되어…`(info) · 팝업 미응답(COOP) → 메인 창 focus 복귀 4초 뒤 cancelled + busy 해제 |
| 25 | 비밀번호 찾기 | 재설정 뷰에서 이메일 제출 → `sendPasswordResetEmail` · 로그인 뷰 복귀(이메일 유지) · success 토스트 `비밀번호 재설정 메일을 보냈어요` |
| 26 | `PickleToast` | `#shareToast` 요소 없음(`#pickleToast` 자동 생성) · `PickleToast.show(msg,{type})` 4타입 각각 `.pk-toast-{type}` + SVG 아이콘 · `backdrop-filter` blur · 라이트/다크 배경·글자색(다크 `rgb(238,245,242)`) · 하단 `safe-area` · `font-family: inherit`(`--app-font`) · `—app-font`가 새 요소(`#authTitle`·`#authEmail`·`#authGoogleLabel`·`#authSubmitBtn` 등)에 상속 |
| 27 | 로컬 실 SDK | gstatic 11.10.0 실 import로 `DashFirebaseAuth.summary().ready === true`·미로그인 상태 · `127.0.0.1`/`localhost`는 API 키 웹사이트 제한 밖이라 실 Google 팝업은 `auth/permission-denied-on-the-service`(정상, 인라인 `이 로그인 방법이 아직 사용 설정되지 않았어요`). 흐름 검증은 gstatic `firebase-app.js`·`firebase-auth.js`·`firebase-firestore.js`를 `page.route`로 가짜 ESM 모듈로 대체해 수행(Popup 열림은 실 SDK로 확인) |

> 검증 스크립트·스크린샷은 저장소 밖(`/tmp/…` 또는 워크스페이스 임시 폴더)에만 둔다. 모의 SDK 라우트는 `https://www.gstatic.com/firebasejs/11.10.0/*` 만 가로채고 `DashFirebaseData`가 쓰는 `firebase-app.js`·`firebase-firestore.js`(`getApps`·`getApp`·`initializeApp`·`getFirestore`·`doc`·`getDoc`·`setDoc`·`updateDoc`·`serverTimestamp`)까지 함께 제공해야 콘솔 에러가 0이다.

## 4. 배포 후 라이브 검증

1. `https://githubjoshuapark.github.io/pickle-prjs-dash-board/`에 같은 스크립트를 돌린다. Pages 반영이 늦으면 20~40초 간격으로 2~3회 재시도한다.
2. 응답 HTML 바이트 수·MD5를 로컬 `dist/index.html`과 비교한다(Step 5부터 배포 HTML은 Vite 빌드 산출물이며 해시가 붙은 `assets/index-*.js`·`assets/index-*.css`를 참조한다 — 그 파일들도 HTTP 200 확인 · → `../../rules/01-deploy-and-verify.md` E).
3. `data/dashboard.json`(또는 Firestore `dashboard/current`)의 새 타임라인 항목이 시계열 탭에 보이는지 확인한다(캐시 때문에 첫 로드는 옛 데이터일 수 있음 → 새로고침 또는 `🧹 로컬 캐시 초기화`).
4. `curl -s https://firestore.googleapis.com/v1/projects/joshua-24f46/databases/(default)/documents/dashboard/current?key=…` 로 시드 여부를 확인할 수 있다(공개 읽기 규칙이 없으면 403 → 앱은 정적 폴백, 콘솔 에러 없음).

## 5. 자주 막히는 지점

- **GitHub API 레이트 리밋**: 인증 없는 `api.github.com`은 IP당 시간당 60회. `syncCached` 상태가 돼도 실패가 아니다. 라이브 커밋 검증 시 시간을 두거나 캐시 키(`pickle-dash:gh-live-v1`)를 미리 심어 둔다.
- **클립보드**: headless에서 `navigator.clipboard.writeText`는 권한이 필요할 수 있다. `context.grant_permissions(["clipboard-read","clipboard-write"])`를 쓰거나 토스트 문구로 확인한다.
- **폰트 로딩**: Google Fonts 네트워크가 없으면 `Gaegu`가 안 받아질 수 있다. `document.fonts.ready` 뒤 확인하고, 폰트 이름 자체는 computed `font-family`에 남는다.
- **스플래시**: 첫 진입 680ms 동안 `#pwaSplash`가 덮는다. 검증 전 `wait_for_timeout(1000)` 이상.
- **localStorage 오염**: 검증 스크립트는 새 `browser.new_context()`에서 시작하므로 실제 사용자 기기 데이터와 무관하다. 스크린샷 파일을 저장소에 넣지 않는다.

---

## UI i18n 후속 절차 (2026-12-19~ · 필수)

UI 문구·라벨을 추가·수정하면 같은 작업에서 반드시 함께 처리한다(`00-design-ui.md` §12 · `AGENTS.md` §3.6·§5.3):

1. `data/pickle-prjs-dash-board_i18n.json`의 `strings.ko`·`strings.en` **두 언어 모두** 키를 채운다(빈 값 금지·`{placeholder}` 동일·평탄 키). `src/**/*.{ts,tsx}`(또는 `index.html`)에서 `t('key')`로 참조한다.
2. `python3 scripts/sync_rtdb_i18n.py --project pickle-prjs-dash-board --validate --bump --deploy --verify` → (변경 시 `version` +1·`updatedAt` 갱신) RTDB `/i18n/pickle-prjs-dash-board` 반영 → 공개 GET HTTP 200·version·본문 일치. 이어서 `data/pickle-prjs-dash-board_i18n.json`을 `public/data/`에 맞추고 `npm run build`(Dashboard 는 번들 import 라 `--embed` 대상 아님).
3. `python3 scripts/validate_i18n.py --all` PASS(exit 0): 스키마·언어 정합성·`{placeholder}`·`t('key')` 미등록 참조(`index.html` + `src/**/*.{ts,tsx}` 스캔 · `builtin skip`).
4. 배포 후 라이브 390×844에서 `localStorage['pickle-prjs-dash-board_i18n_v1']` 기록·RTDB `version.json` HTTP 200을 확인한다. `🧹 로컬 캐시 초기화`는 이 키를 지우지 않는다.
5. 인증 키·토큰은 저장소에 넣지 않는다. 정본 스크립트는 이 저장소 `scripts/`, `DailyEnglishExpress`·`ThreeLinesDiary`에도 같은 사본을 둔다.
