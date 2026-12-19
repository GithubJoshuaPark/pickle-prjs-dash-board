# CLAUDE.md

이 저장소의 정본 지침서는 루트 **`AGENTS.md`** 다. 작업 전에 반드시 `AGENTS.md` → `.agents/rules/00-design-ui.md` → `.agents/rules/01-deploy-and-verify.md` 순서로 읽어라.

- 데이터(`data/dashboard.json`)를 고칠 때: `.agents/skills/update-dashboard-and-validate/SKILL.md`를 따르고 `python3 scripts/validate_tokens.py`로 위반 0건을 확인한다.
- 브랜치·PR: 이 저장소는 `joshua-24f46` 공용 프로젝트들의 백엔드를 총괄하는 **Headquarter**다. 항상 `dev` 브랜치에서만 작업·푸시하고 `dev → main` PR 생성까지 진행한다(`main` 직접 커밋·PR 머지 금지 — 머지·배포는 소유자 몫). 소유자가 배포 완료를 알리면 `origin/main`을 `dev`로 역머지한다. 정본: `AGENTS.md` §6.1 · `.agents/rules/01-deploy-and-verify.md` C.
- 화면·배포를 확인할 때: `.agents/skills/verify-mobile-390/SKILL.md`를 따른다.
- Firestore 캐시(`dashboard/current`)·`pickle-dash:data-cache-v1`·동기화 스크립트(`scripts/sync_firebase_dashboard.py`)는 `AGENTS.md` §3.1·§3.4·§5.1이 정본이다. 비밀키·토큰은 어떤 파일에도 넣지 않는다.
- GitHub 저장소의 `Settings`·`Environments`·`Secrets`·`Pages` 등 소유자 전용 메뉴는 절대 열지 않는다.
