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
- **더보기 시트**: UI 언어 `한 / En`, 글씨체(`FontSelect`), 글자 크기(`PickleFontSize`), 테마(☀️/🌙), 대시보드 링크 복사, GitHub 실시간 커밋 새로고침, dashboard.json 내려받기, `🧹 로컬 캐시 초기화`(스냅샷·라이브 캐시만 삭제, 설정·좋아요·글씨체는 보존)
- **모바일 & PWA**: 390px 모바일 우선 설계, 더블 탭 확대 방지, 홈 화면 아이콘 4종, iOS 네이티브 스플래시 12종(light/dark × 6해상도) + 앱 내 2단 스플래시, `PrjBtnStyle` 투명 유리 버튼
- **Firebase 데이터 캐시(2026-12-19)**: `localStorage` `pickle-dash:data-cache-v1`(즉시 렌더) → Firestore `dashboard/current` (metaKey 비교·1회 읽기) → 실패/미적재 시 `data/dashboard.json` 정적 폴백. 적재는 `scripts/sync_firebase_dashboard.py`(`--dry-run` 지원 · contentHash 같으면 건너뜀)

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
├── scripts/
│   ├── validate_tokens.py     # 명사형 토큰화 검증·정규화 (표준 라이브러리)
│   └── sync_firebase_dashboard.py  # dashboard.json → Firestore dashboard/current
├── assets/
│   ├── og-thumbnail.png       # 1200x630 OpenGraph 공유 썸네일
│   ├── firebase-data-cache.js # Firestore dashboard/current 읽기 클라이언트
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
