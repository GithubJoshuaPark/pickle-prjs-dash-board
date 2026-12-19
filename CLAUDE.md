# CLAUDE.md

이 저장소의 정본 지침서는 루트 **`AGENTS.md`** 다. 작업 전에 반드시 `AGENTS.md` → `.agents/rules/00-design-ui.md` → `.agents/rules/01-deploy-and-verify.md` 순서로 읽어라.

- 데이터(`data/dashboard.json`)를 고칠 때: `.agents/skills/update-dashboard-and-validate/SKILL.md`를 따르고 `python3 scripts/validate_tokens.py`로 위반 0건을 확인한다.
- 화면·배포를 확인할 때: `.agents/skills/verify-mobile-390/SKILL.md`를 따른다.
- Firestore 캐시(`dashboard/current`)·`pickle-dash:data-cache-v1`·동기화 스크립트(`scripts/sync_firebase_dashboard.py`)는 `AGENTS.md` §3.1·§3.4·§5.1이 정본이다. 비밀키·토큰은 어떤 파일에도 넣지 않는다.
- GitHub 저장소의 `Settings`·`Environments`·`Secrets`·`Pages` 등 소유자 전용 메뉴는 절대 열지 않는다.
