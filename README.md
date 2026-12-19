# 🚀 Pickle Projects Dashboard (`pickle-prjs-dash-board`)

Joshua님의 **지식 증강 → 경험·직관 기반 프로젝트 생성·고도화 → 도파민 충전과 누림** 여정을 한눈에 확인하는 개인용 모바일 우선 대시보드입니다.

- **공개 URL**: https://githubjoshuapark.github.io/pickle-prjs-dash-board/
- **저장소**: https://github.com/GithubJoshuaPark/pickle-prjs-dash-board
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
- **더보기 시트**: 맨 위 **계정 1줄 블록**(비로그인: `🔐 로그인 / 회원가입` / 로그인: 이메일 + `admin` 배지 + `로그아웃`), UI 언어 `한 / En`, 글씨체(`FontSelect`), 글자 크기(`PickleFontSize`), 테마(☀️/🌙), 대시보드 링크 복사, GitHub 실시간 커밋 새로고침, dashboard.json 내려받기, `🧹 로컬 캐시 초기화`(스냅샷·라이브 캐시만 삭제, 설정·좋아요·글씨체·로그인 세션은 보존)
- **로그인 / 회원가입 (Firebase Auth, 2026-12-19)**: 바텀 시트 하나에 `로그인 | 회원가입` 세그먼트 · `Google로 계속하기`(공식 4색 G) · 이메일/비밀번호 · `비밀번호를 잊으셨나요?` 재설정 뷰. **Google 로그인은 로그인·회원가입 탭 어느 쪽에서 눌러도 성공 즉시 로그인 완료**(세션 유지 · 인증 메일 없음 · `user_profile/{uid}`에 `isEmailVerified:true` · `joinedDt`(최초 생성) · `latestLoginDt` · `roles` 기록). **이메일/비밀번호 회원가입**은 `user_profile/{uid}`에 `{ isEmailVerified:false, joinedDt, roles, email, updatedAt }` 생성 → 인증 메일 발송 → 즉시 `signOut` 후 **로그인 탭으로 전환** + 안내 토스트. 미인증 이메일 로그인은 즉시 `signOut` + 유리 토스트 **`이메일 인증 필요`** + `인증 메일 다시 보내기`, 인증 완료면 `isEmailVerified:true` · `latestLoginDt` 기록 후 로그인 완료. `roles`는 `['user']`, `soromiso@gmail.com`만 `['user','admin']`. Google 팝업은 차단 시 리디렉트로 폴백하고, 팝업이 Google 계정 화면으로 넘어간 뒤 닫혀도(COOP) 포커스 복귀·상한 감지로 취소 처리합니다
- **공통 유리 토스트 (`assets/pickle-toast.js`, `window.PickleToast`)**: `PrjBtnStyle` 결의 반투명 유리(`backdrop-filter`) + 상태별 아이콘(`info` / `success` / `warning` / `error`) + 라이트/다크 자동 대응 + 하단 safe-area. 기존 토스트 호출은 모두 `PickleToast.show()`로 통합되어 다른 프로젝트에서도 그대로 재사용합니다
- **모바일 & PWA**: 390px 모바일 우선 설계, 더블 탭 확대 방지, 홈 화면 아이콘 4종, iOS 네이티브 스플래시 12종(light/dark × 6해상도) + 앱 내 2단 스플래시, `PrjBtnStyle` 투명 유리 버튼
- **Firebase 데이터 캐시(2026-12-19)**: `localStorage` `pickle-dash:data-cache-v1`(즉시 렌더) → Firestore `dashboard/current` (metaKey 비교·1회 읽기) → 실패/미적재 시 `data/dashboard.json` 정적 폴백. 적재는 `scripts/sync_firebase_dashboard.py`(`--dry-run` 지원 · contentHash 같으면 건너뜀)
- **UI i18n (2026-12-19)**: UI 문구 정본은 `data/pickle-prjs-dash-board_i18n.json`(ko/en 80키)이고 `assets/rtdb-i18n.js`가 ① 기기 `localStorage` 캐시(`pickle-prjs-dash-board_i18n_v1`) 동기 로드 → ② Firebase RTDB `/i18n/pickle-prjs-dash-board` 버전 비교 후 최신 strings → ③ `./data/pickle-prjs-dash-board_i18n.json` 정적 폴백 → ④ `index.html` 내장 `I18N_BUILTIN` 순으로 적용한다. 검증·RTDB 동기화 스크립트 `scripts/validate_i18n.py`·`scripts/sync_rtdb_i18n.py`(요청하신 `--validate`·`--bump`·`--diff`·`--deploy`·`--verify`·`--embed`)는 3개 프로젝트 공용이며 `DailyEnglishExpress`·`ThreeLinesDiary`에도 같은 사본이 있습니다.
- **Firebase 보안 규칙 관리(2026-12-19)**: `firebase/` 의 3개 파일(Firestore · Storage · RTDB 라이브 규칙 백업)과 `scripts/firebase_*_rules.py` 3종(`--get` / `--pull` / `--diff` / `--dry-run` / `--deploy --yes`). 자세한 사용법은 아래 §6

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

- 빌드 도구·프레임워크·Service Worker가 없는 단일 `index.html` 앱입니다.
- 모든 데이터는 `data/dashboard.json` 한 파일(`meta` · `projects` · `learning` · `tasks` · `timeline` · `calendarEvents` · `weeklyLearning`)에 모읍니다.
- 상세 스키마·DOM ID·`localStorage` 키는 [`AGENTS.md`](AGENTS.md)가 정본입니다.

---

## 3. 디렉터리 구조

```text
pickle-prjs-dash-board/
├── index.html                 # 2탭 모바일 우선 대시보드 앱 (HTML/CSS/JS)
├── data/
│   └── dashboard.json         # 프로젝트·학습·Task·타임라인 통합 데이터
├── firebase/
│   ├── firestore.rules        # Firestore 라이브 보안 규칙 그대로 (백업 · 배포 원본)
│   ├── storage.rules          # Storage 라이브 보안 규칙 그대로 (백업 · 배포 원본)
│   └── database.rules.json    # RTDB 라이브 보안 규칙 그대로 (백업 · 배포 원본)
├── scripts/
│   ├── validate_tokens.py     # 명사형 토큰화 검증·정규화 (표준 라이브러리)
│   ├── sync_firebase_dashboard.py  # dashboard.json → Firestore dashboard/current
│   ├── firebase_rules_common.py    # Firebase 규칙 공통 모듈(서비스 계정 토큰 · HTTP · diff · 경로)
│   ├── firebase_firestore_rules.py # Firestore 규칙 관리 CLI
│   ├── firebase_storage_rules.py   # Storage 규칙 관리 CLI
│   └── firebase_rtdb_rules.py      # RTDB 규칙 관리 CLI
│   ├── validate_i18n.py       # 3개 프로젝트 i18n 검증 (--all / --project <id> / --file)
│   └── sync_rtdb_i18n.py      # i18n → RTDB /i18n/{projectId} (--validate / --bump / --diff / --deploy / --verify / --embed)
├── assets/
│   ├── og-thumbnail.png       # 1200x630 OpenGraph 공유 썸네일
│   ├── firebase-data-cache.js # Firestore dashboard/current 읽기 클라이언트
│   ├── rtdb-i18n.js           # localStorage 캐시 + Firebase RTDB /i18n/{projectId} + 정적 JSON 폴백
│   ├── firebase-auth.js       # DashFirebaseAuth — Google·이메일 로그인/가입·인증 메일·비밀번호 찾기·user_profile/{uid}
│   ├── pickle-toast.js        # PickleToast — PrjBtnStyle 결 공통 유리 토스트
│   ├── font-select.js         # FontSelect 글씨체 선택
│   ├── font-size-toggle.js    # PickleFontSize 글자 크기 4단계
│   ├── prj-btn-style.js       # PrjBtnStyle 투명 유리 버튼
│   └── splash/                # iOS 네이티브 런치 이미지 12종 (light/dark)
├── apple-touch-icon.png       # 180x180 iOS 홈 화면 아이콘
├── icon-192.png               # 192x192 PWA 아이콘
├── icon-512.png               # 512x512 PWA 아이콘
├── favicon-32.png             # 32x32 파비콘
├── manifest.webmanifest       # PWA 매니페스트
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

# 명사형 토큰화 검증 (0건이어야 통과)
python3 scripts/validate_tokens.py

# 로컬 미리보기 → http://localhost:8000/
python3 -m http.server 8000
```

- 데이터를 고친 뒤에는 `python3 scripts/validate_tokens.py`(자동 정리가 필요하면 `--fix`)를 반드시 실행합니다.
- Firebase `dashboard/current`에도 반영하려면 `pip install google-cloud-firestore` 후 `python3 scripts/sync_firebase_dashboard.py`(`--dry-run`으로 먼저 확인, 인증은 `gcloud auth application-default login` 또는 `--credentials`). Firestore에 시드하지 않았거나 읽기 규칙이 없으면 앱은 자동으로 `data/dashboard.json` 정적 폴백으로 동작합니다.
- `main` 브랜치 루트(`/`)를 **GitHub Pages** 소스로 연결해 정적 배포합니다. `data/dashboard.json`이 갱신되거나 새 커밋이 저장소에 올라가면 대시보드 접속 시 자동으로 최신 상태가 반영됩니다.
- 배포·검증 절차와 디자인 원칙은 `.agents/rules/`와 `.agents/skills/`에 있습니다. 에이전트는 `AGENTS.md`부터 읽습니다.

---

## 5. Firestore 보안 규칙 권장 스니펫 (콘솔에서 직접 게시)

`user_profile` 컬렉션은 **세 줄 일기**의 작성자 프로필(`id`·`nickname`·`pinHash`·`salt`·`project_keys`)과 **대시보드 로그인** 사용자 문서(`uid` 문서 ID · `isEmailVerified`·`joinedDt`·`roles`·`email`·`latestLoginDt`·`updatedAt`)가 함께 삽니다. 기존 ThreeLinesDiary 규칙을 그대로 두고 `match /user_profile/{profileId}` 블록만 아래로 교체하세요(기존 `essays`·`dashboard` 등 다른 블록은 유지).

```rules
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    // 기존 규칙(essays 등)은 그대로 두고, dashboard · user_profile 블록만 아래를 사용
    match /dashboard/{docId} {
      allow read: if true;
      allow write: if false;
    }

    match /user_profile/{profileId} {

      // ── 공통 함수 ──────────────────────────────────────────────
      function isSelf() {
        return request.auth != null && request.auth.uid == profileId;
      }
      function expectedRoles() {
        return request.auth.token.email == 'soromiso@gmail.com' ? ['user', 'admin'] : ['user'];
      }
      // 대시보드 Auth 문서 모양 (본인 uid · email/roles 위조 금지)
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
      // 이미 존재하는 문서가 대시보드 Auth 문서인지 (roles·isEmailVerified 키 보유)
      function isAuthDoc() {
        return exists(/databases/$(database)/documents/user_profile/$(profileId))
          && resource.data.keys().hasAny(['roles', 'isEmailVerified']);
      }
      // 기존 ThreeLinesDiary 작성자 프로필 모양 (평문 비밀번호 없음)
      function isDiaryProfile(d) {
        return d.id == profileId
          && d.nickname is string && d.nickname.size() >= 1 && d.nickname.size() <= 30
          && d.pinHash is string && d.pinHash.size() == 64
          && d.salt is string
          && !d.keys().hasAny(['roles', 'isEmailVerified']);
      }

      // ── 읽기 ──
      // 문서가 없으면 exists=false 조회 허용, 세 줄 일기 프로필은 공개 읽기,
      // 대시보드 Auth 문서는 로그인한 본인만 읽기
      allow read: if resource == null
        || !resource.data.keys().hasAny(['roles', 'isEmailVerified'])
        || (request.auth != null && request.auth.uid == profileId);

      // ── 만들기 ──
      allow create: if (isSelf() && isAuthShape(request.resource.data))
        || (isDiaryProfile(request.resource.data) && !isAuthDoc());

      // ── 수정 ──
      // 대시보드 Auth 문서: 본인만 · email/roles/joinedDt 변경 불가 (isEmailVerified·latestLoginDt·updatedAt 만 갱신)
      // 세 줄 일기 프로필: 기존 규칙과 동일하되, Auth 문서는 덮어쓰지 못하게 제한
      allow update: if (isSelf()
          && isAuthShape(request.resource.data)
          && request.resource.data.email == resource.data.email
          && request.resource.data.roles == resource.data.roles
          && request.resource.data.joinedDt == resource.data.joinedDt)
        || (isDiaryProfile(request.resource.data) && !isAuthDoc());

      // 삭제 규칙은 두지 않는다(클라이언트 삭제 불가 · 필요 시 콘솔에서 정리)
    }
  }
}
```

- 게시 전에도 앱 동작은 정상입니다 — 로그인/가입 자체는 되고 `user_profile/{uid}` 저장만 `permission-denied`로 기록됩니다(`DashFirebaseAuth.summary().profileStatus`).
- **Google 팝업 로그인**: 라이브(github.io)에서 팝업이 `accounts.google.com` Google 계정 화면까지 정상으로 열리는 것을 확인했습니다(추가 콘솔 설정 불필요). 로컬 `127.0.0.1`은 승인 도메인 밖이라 실 SDK 팝업이 403(`auth/permission-denied-on-the-service`)이 나므로 흐름 검증은 gstatic SDK 모의 모듈로 수행합니다. 팝업이 Google 계정 화면으로 넘어가면 Chrome 콘솔에 SDK 내부 COOP 메시지(`window.closed`)가 한 줄 남지만 닫힘은 앱의 포커스 복귀 워치독이 처리합니다.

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
- 공통 코드는 `scripts/firebase_rules_common.py` 에 있고, 인증 키 탐색 순서는 `--credentials` → `GOOGLE_APPLICATION_CREDENTIALS` → `~/.config/firebase/joshua-24f46-adminsdk.json` 입니다. **서비스 계정 키는 저장소에 커밋하지 않습니다.**
- `--deploy` 는 `--yes` 가 없으면 diff 만 보여 주고 반영하지 않습니다(exit 2). 로컬 파일이 라이브와 같으면 새 ruleset을 만들지 않고 종료합니다.
- `--dry-run`: Firestore/Storage 는 로컬 구조 점검(`rules_version` · `service` · 중괄호 균형) + 라이브 diff + `projects.test` 구문 검증 시도(현재 서비스 계정은 `firebaserules.rulesets.test` 권한이 없어 `SKIP`), RTDB 는 JSON(주석 허용) 점검 + `PUT ?dryRun=true` 검증입니다.
- `firebase/database.rules.json` 은 콘솔 형식 그대로 `//` 주석을 포함합니다(라이브 응답 그대로 보존).
- 위 §5 의 `user_profile` 규칙 스니펫은 설명용이며, 실제 라이브 Firestore 규칙의 정본은 `firebase/firestore.rules` 입니다.
