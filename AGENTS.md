# AGENTS.md — Pickle Projects Dashboard 작업 지침서 (전역 + 특화 규칙)

이 문서는 로컬 PC에서 `git clone` 후 LLM 코딩 에이전트(Codex, Claude Code, Cursor 등)가 즉시 연속 작업을 수행할 수 있도록 정리한 정본 지침서입니다.

---

## 0. 전역규칙 최우선 항목 (절대 준수)

1. **GitHub 원격 저장소 소유자 전용 메뉴 절대 접근 금지**: GitHub 원격 저장소의 `Settings`, `Environments`, `Secrets`, `Pages` 설정, `Collaborators`, `Branches` 보호 규칙 등 **소유자(Owner) 사용 메뉴는 절대 접근하지 않는다.** 배포·업로드는 `main` 브랜치 파일 업로드(`/upload/main`)와 공개 URL·raw 파일 확인만 수행하며, 저장소 설정 변경이 필요할 때는 직접 접근하지 않고 사용자에게 요청한다.

---

## 1. 프로젝트 개요 & 현재 상태

- **프로젝트명**: 《Pickle Projects Dashboard》 (`[PKL:PRJ:pickle-prjs-dash-board]`)
- **라이브 URL**: https://githubjoshuapark.github.io/pickle-prjs-dash-board/
- **GitHub 저장소**: `GithubJoshuaPark/pickle-prjs-dash-board` (`main` 브랜치 · GitHub Pages 루트 배포)
- **역할**: 사용자의 모든 GitHub 웹 프로젝트 · 학습 내역 · Task · 타임라인을 한눈에 보고, `[PKL:PRJ|LRN|TSK|TL|CMT:...]` 식별자 키를 복사해 에이전트와 맥락을 잇는 허브 대시보드

---

## 2. 전역규칙 (Global Rules)

1. **단계적 원자적 개발**: 수정 전 원인 분석과 단계 표를 먼저 정리하고, 한 단계에 하나의 변경·검증만 수행합니다.
2. **극단적 UI 단순화 & 390×844 모바일 우선**: 상단 바·72px Hero·1줄 프로젝트 카드·접이식 섹션(`요약` / `시계열` 2탭)을 유지하고, 항상 390×844 뷰포트 넘침 0px·콘솔 에러 0건을 확인합니다.
3. **iOS Safari & PWA**: OG 메타태그, 홈 화면 아이콘(`180/192/512/32`), 2단 PWA 스플래시(`assets/splash/` 12종), 더블 탭 확대 방지(`touch-action: manipulation`, `user-scalable=no`), `Aa` 폰트 크기 토글을 유지합니다.
4. **명사형 토큰화 규칙 (언제 · 왜 · 어떻게)**:
   - **언제**: `data/dashboard.json`의 `projects[].summary`, `learning[].title`, `tasks[].title`, `timeline[].title`(ko/en)을 추가·수정할 때마다 적용합니다. (`detail` 아코디언 본문은 문장형 허용, 단 백틱은 제거)
   - **왜**: 390px 모바일 1줄 카드·아코디언 헤더에서 긴 서술문이 잘리는 것을 막고, 실시간 검색·요약 스캔 속도를 높이기 위함입니다.
   - **어떻게**: ① 서술형 종결어미(`~했습니다`, `~완료함`, `~됨`) 금지 → 명사형 구 종결 ② 구분자 ` · ` 통일 ③ 백틱(`` ` ``) 및 원시 마크다운 금지 ④ 길이 제한(`summary` 45자 이내/최대 55자, `title` 48자 이내/최대 60자) ⑤ 수정 후 반드시 `python3 scripts/validate_tokens.py data/dashboard.json`으로 0건 통과 확인 (`--fix` 자동 정규화 지원)
5. **로컬 연속 작업 & 이중 검증**: 상위 워크스페이스 의존 없이 저장소 단독 실행 가능해야 하며, 배포 후 원격 MD5 일치 + 라이브 HTTP 200 + 390×844 검증을 확인합니다.

---

## 3. 《Pickle Projects Dashboard》 특화 규칙

### 3.1 데이터 구조 (`data/dashboard.json`)
- 단일 JSON 파일에 `meta`, `projects`, `learning`, `tasks`, `timeline` 5개 섹션을 보관합니다.
- **실시간 커밋 수 동기화**: `commitsCount`는 GitHub REST API 실제 `main` 커밋 수(10분 TTL 캐시와 일관되게)를 기준으로 최신화합니다.
- **공개 범위(`visibility`)**: 각 프로젝트에 `"visibility": "public" | "private"`를 명시하며, 생략 시 `public`으로 간주합니다. `private`(예: `daily-bible-touch-60`)은 KPI `프로젝트` 수에는 포함하되 카드에 빨강 박스 테두리(`.proj-card.is-private`)와 🔒 배지를 표시합니다.
- **식별자 키 체계**: `[PKL:{PRJ|LRN|TSK|TL|CMT}:id] 제목` 형식을 유지합니다.
- **빈 저장소 필터**: `Joshua-run-by-gemini` 등 빈 저장소는 `if (!r.size) continue;`로 건너뛰는 규칙을 유지합니다.

### 3.2 `dashboard.json` 수정 후 필수 검증
`data/dashboard.json`을 수정하거나 타 프로젝트 배포 후 동기화할 때는 반드시 아래 명령으로 **명사형 토큰화 규칙 위반 0건**을 확인합니다:
```bash
python3 scripts/validate_tokens.py data/dashboard.json
# 자동 정리가 필요할 때:
python3 scripts/validate_tokens.py data/dashboard.json --fix
```

### 3.3 UI 디자인 규칙
- `PrjBtnStyle` 투명 유리 버튼 톤과 다크/라이트 모드(`localStorage`), 프로젝트·시계열 좋아요 ❤️(`❤️ 좋아요 (N)` 필터), 실시간 검색, 시계열 10건 페이지네이션, 다크모드 바텀 시트 블러 스타일을 유지합니다.
- KPI 라벨은 `프로젝트`(En: `Projects`)를 사용해 공개·비공개 프로젝트 수를 모두 정확히 셉니다. 비공개 저장소 프로젝트 카드는 라이트 `rgba(239, 68, 68, 0.78)` · 다크 `rgba(248, 113, 113, 0.82)` 1.5px 빨강 박스 테두리와 제목 옆 🔒 표시(`title`/`aria-label`: `비공개 저장소`)를 유지합니다.

---

## 4. 디렉터리 구조 & 빠른 시작

```text
pickle-prjs-dash-board/
├── AGENTS.md / CLAUDE.md
├── README.md
├── index.html                    # 대시보드 단일 앱 (요약 · 시계열 · 상세 시트)
├── data/dashboard.json           # 프로젝트·학습·Task·타임라인 정본 데이터
├── scripts/validate_tokens.py    # 명사형 토큰화 검증·정규화 스크립트 (표준 라이브러리)
├── assets/splash/                # iOS PWA 런치 이미지 12종
└── icon-192.png / icon-512.png ...
```

```bash
git clone https://github.com/GithubJoshuaPark/pickle-prjs-dash-board.git
cd pickle-prjs-dash-board
python3 scripts/validate_tokens.py data/dashboard.json
python3 -m http.server 8080
```
