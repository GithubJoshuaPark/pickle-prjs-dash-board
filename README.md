# 🚀 Pickle Projects Dashboard (`pickle-prjs-dash-board`)

Joshua님의 **지식 증강 → 경험·직관 기반 프로젝트 생성·고도화 → 도파민 충전과 누림** 여정을 한눈에 확인하는 개인용 모바일 우선 대시보드입니다.

- **공개 URL**: https://githubjoshuapark.github.io/pickle-prjs-dash-board/
- **저장소**: https://github.com/GithubJoshuaPark/pickle-prjs-dash-board

---

## 1. 핵심 기능

- **요약 (Summary)**: 여정 일수·프로젝트 수·누적 커밋 수 KPI, 프로젝트별 상태 및 고도화 포인트 바텀 시트, 지식·학습 내역, 진행 Task 확인. `visibility: "private"` 프로젝트는 빨강 박스 테두리와 🔒 배지로 표시
- **시계열 (Timeline)**: 2026-12-03부터 현재까지의 프로젝트·학습 마일스톤과 GitHub 실시간 커밋을 시간순 필터(`전체` / `프로젝트` / `학습·묵상` / `실시간 커밋`)로 조회
- **2중 실시간 동기화**: `localStorage` 캐시로 즉시 렌더링 후 `data/dashboard.json`과 GitHub REST API(10분 TTL 캐시)를 백그라운드 동기화
- **모바일 & PWA 최적화**: 390px 모바일 뷰 우선 설계, 더블 탭 확대 방지, `한`/`En` 즉시 전환, iOS Safari 오디오/모션 우회, 홈 화면 추가 아이콘

---

## 2. 아키텍처 & 데이터 흐름

```mermaid
flowchart LR
  U[사용자 브라우저] -->|즉시 렌더| LS[(localStorage 캐시)]
  U -->|백그라운드 fetch| JSON[data/dashboard.json]
  U -->|10분 TTL 실시간 조회| GH[GitHub REST API]
  JSON --> UI[요약 · 시계열 대시보드]
  GH --> UI
```

---

## 3. 디렉터리 구조

```text
pickle-prjs-dash-board/
├── index.html                 # 2탭 모바일 우선 대시보드 앱 (HTML/CSS/JS)
├── data/
│   └── dashboard.json         # 프로젝트·학습·Task·타임라인 통합 데이터
├── assets/
│   └── og-thumbnail.png       # 1200x630 OpenGraph 공유 썸네일
├── apple-touch-icon.png       # 180x180 iOS 홈 화면 아이콘
├── icon-192.png               # 192x192 PWA 아이콘
├── icon-512.png               # 512x512 PWA 아이콘
├── favicon-32.png             # 32x32 파비콘
├── manifest.webmanifest       # PWA 매니페스트
└── README.md                  # 프로젝트 문서
```

---

## 4. 배포 방법

`main` 브랜치 루트(`/`)를 **GitHub Pages** 소스로 연결해 정적 배포합니다.
`data/dashboard.json`이 갱신되거나 새 커밋이 저장소에 올라가면 대시보드 접속 시 자동으로 최신 상태가 반영됩니다.
