---
name: update-dashboard-and-validate
description: data/dashboard.json을 정본 스키마대로 갱신하고, 커밋 수를 GitHub API 실제 값으로 맞추고, 명사형 토큰화(validate_tokens.py) 0건과 구조 정합성을 검증한 뒤 대시보드를 배포·확인하는 단계별 레시피.
---

# update-dashboard-and-validate — 대시보드 데이터 갱신 + 토큰화 검증

**언제 사용하나**
- 이 대시보드 자체를 배포할 때.
- 다른 프로젝트(`DailyEnglishExpress`, `JoshuaRun`, `ThreeLinesDiary`, `DailyBibleTouch60`)를 배포한 뒤 그 결과를 대시보드에 반영할 때.
- 새 학습(`learning`), Task(`tasks`), 타임라인(`timeline`), 캘린더 일정(`calendarEvents`), 주간 학습(`weeklyLearning`)을 추가할 때.

**먼저 읽는다**: [`../../../AGENTS.md`](../../../AGENTS.md) §4(스키마)·§5(키)·§7(명령), [`../../rules/00-design-ui.md`](../../rules/00-design-ui.md) §10, [`../../rules/01-deploy-and-verify.md`](../../rules/01-deploy-and-verify.md) D. 스키마 전체 필드·허용 리터럴은 여기 다시 쓰지 않는다.

---

## 1. 현재 파일 확인

```bash
cd <repo-root>                       # pickle-prjs-dash-board/ (클론 루트)
python3 - <<'PY'
import json
d = json.load(open('data/dashboard.json', encoding='utf-8'))
print('sections:', {k: (len(v) if isinstance(v, list) else type(v).__name__) for k, v in d.items()})
print('projects:', [(p['id'], p.get('visibility','public'), p['commitsCount']) for p in d['projects']])
PY
```
기준선으로 `python3 scripts/validate_tokens.py`가 이미 0건인지 확인한다.

## 2. 커밋 수를 실제 값으로 맞추기 (손으로 적지 않는다)

`projects[].commitsCount`는 GitHub `main`의 실제 커밋 수다. `gh`가 로그인된 환경:

```bash
# 저장소별 main 커밋 수 (Link 헤더의 마지막 page 번호)
for repo in pickle-prjs-dash-board DailyEnglishExpress JoshuaRun ThreeLinesDiary DailyBibleTouch60; do
  n=$(curl -sI "https://api.github.com/repos/GithubJoshuaPark/$repo/commits?sha=main&per_page=1" \
      | tr -d '\r' | awk -F'[<>,; ]+' '/^[Ll]ink:/{for(i=1;i<=NF;i++) if($i=="rel=\"last\"") print $(i-1)}' \
      | awk -F'[?&=]' '{for(i=1;i<=NF;i++) if($i=="page") print $(i+1)}')
  echo "$repo $n"
done
```

- `gh api`를 쓸 때: `gh api "repos/GithubJoshuaPark/<repo>/commits?sha=main&per_page=1" -i | grep -i '^link:'`
- 레이트 리밋·네트워크 문제면 클론에서 센다:
  ```bash
  git clone --bare --quiet https://github.com/GithubJoshuaPark/<repo>.git /tmp/<repo>.git
  git --git-dir=/tmp/<repo>.git rev-list --count refs/heads/main
  ```
- 결과 숫자를 해당 `projects[]` 항목의 `commitsCount`에, 일자별 분포를 알고 있으면 `commitSeries`도 갱신한다.
- `DailyBibleTouch60`은 Private이지만 공개 연결로 읽히면 이 카운트를 쓰고, 읽히지 않으면 기존 값을 유지한다(추측 금지).

## 3. 항목 편집 규칙

- **타임라인 새 항목은 배열 맨 앞에** 넣는다. `id`는 `tl-MMDD-슬러그`(예 `tl-1219-bible-heb9-27`), `date`는 `YYYY-MM-DD`, `category`는 `"project"` 또는 `"learning"`, `projectId`는 `projects[].id` 중 하나(또는 null), `title`/`detail`은 `{"ko","en"}` 객체, `url`은 관련 주소.
- **학습** `learning[]`: `id` `lrn-MMDD-슬러그`, `categoryKey` `"bible"`|`"lang"`, `category`/`title`/`detail` 모두 `{"ko","en"}`.
- **Task** `tasks[]`: `id` `task-슬러그`, `status` `"done"`|`"in_progress"`|`"pending"`.
- **프로젝트** `projects[]`: `visibility`(`"public"`|`"private"`)를 명시. 새 프로젝트를 추가하면 `id`, `repo`, `liveUrl`, `status`, `visibility`, `createdAt`, `updatedAt`, `commitsCount`, `title`, `summary`, `highlights`, `nextUpgrades`, `lastUpdated`, `tags`를 모두 채운다. 비공개 저장소는 반드시 `"private"`(빨강 테두리·🔒·Git 버튼 숨김).
- **텍스트 규칙**(명사형 토큰화): 백틱 금지 · 서술형 종결 금지 · ` · ` 구분 · 길이 상한(`projects[].summary` 55자, 각종 `title`·`goalProgress.label` 60자). 영문 `en`에도 백틱 금지·길이 상한이 적용된다.
- `meta.updatedAt`을 오늘 날짜로 갱신한다. 캘린더 일정을 옮겼으면 `meta.calendarSyncedAt`도 갱신한다.
- **기존 레거시 타임라인 행**(문자열 `title`/`detail`, 객체 `category` 등)은 건드리지 않는다.

편집은 Python 한 스크립트로 하는 편이 안전하다(저장소 밖 `/tmp`에 작성):

```python
import json, datetime
from pathlib import Path
p = Path('data/dashboard.json')
d = json.loads(p.read_text(encoding='utf-8'))
today = datetime.date.today().isoformat()
# 예시: 타임라인 맨 앞에 추가
d['timeline'].insert(0, {
    "id": "tl-1219-example-slug",
    "date": today,
    "category": "project",
    "projectId": "daily-english-express",
    "title": {"ko": "…명사형 제목…", "en": "…noun-form title…"},
    "detail": {"ko": "…상세 설명…", "en": "…details…"},
    "url": "https://githubjoshuapark.github.io/DailyEnglishExpress/"
})
d['meta']['updatedAt'] = today
p.write_text(json.dumps(d, ensure_ascii=False, indent=2) + "\n", encoding='utf-8')
```

## 4. 명사형 토큰화 검증 (필수)

```bash
python3 scripts/validate_tokens.py
# 위반이 나오면 백틱·종결어미만 먼저 자동 정규화:
python3 scripts/validate_tokens.py --fix
# 그래도 남는 위반(길이 초과 등)은 원문을 직접 고친 뒤 다시:
python3 scripts/validate_tokens.py
```

**합격**: `OK: …data/dashboard.json — 명사형 토큰화 규칙 위반 0건` + 종료 코드 0.
`--fix`는 파일 전체를 `indent=2, ensure_ascii=False`로 다시 쓴다. `calendarEvents`의 `title`은 `--fix` 대상이 아니므로 수동 확인한다.

## 5. 구조 정합성 자동 점검 (저장소 밖에서)

```python
import json, re, sys
d = json.load(open('data/dashboard.json', encoding='utf-8'))
errs = []
pids = {p['id'] for p in d['projects']}
for sec, idpat in [('learning', r'^lrn-'), ('tasks', r'^task-'), ('timeline', r'^tl-')]:
    seen = set()
    for it in d[sec]:
        if it['id'] in seen: errs.append(f"{sec}: dup id {it['id']}")
        seen.add(it['id'])
        if not re.match(idpat, it['id']): errs.append(f"{sec}: id pattern {it['id']}")
for t in d['timeline']:
    if t.get('projectId') and t['projectId'] not in pids: errs.append(f"timeline: unknown projectId {t['projectId']}")
    if t.get('category') not in ('project', 'learning', None) and not isinstance(t.get('category'), dict):
        errs.append(f"timeline: category {t.get('category')!r}")
for p in d['projects']:
    if p.get('visibility', 'public') not in ('public', 'private'): errs.append(f"visibility {p['id']}")
    for k in ('id','repo','liveUrl','status','createdAt','updatedAt','commitsCount','title','summary','highlights','nextUpgrades','lastUpdated','tags'):
        if k not in p: errs.append(f"project {p.get('id')} missing {k}")
print("STRUCTURE:", "OK" if not errs else errs)
sys.exit(1 if errs else 0)
```

## 6. 로컬 390×844 검증 → 배포 → 라이브 검증

1. `npm run typecheck && npm run build` → `npm run preview`(→ `http://localhost:4173/pickle-prjs-dash-board/`)에서 `verify-mobile-390` 스킬의 대시보드 스크립트 실행(요약 KPI·새 타임라인 항목 표시·상세 시트·콘솔 에러 0·로컬 404 0·가로 넘침 0px). `data/dashboard.json`을 고쳤으면 `public/data/dashboard.json`도 같은 내용으로 복사한 뒤 빌드한다.
2. 변경 파일(`data/dashboard.json`, `public/data/dashboard.json`, 필요 시 `src/**`·문서)을 `dev`에 커밋·푸시하고 `dev → main` PR을 만든다(머지·배포는 소유자 · `main` 머지 시 `deploy-pages.yml`이 `dist/`를 Pages 에 배포). 커밋 메시지 예: `dashboard: sync Daily Express deploy — EN 142 · JA 290 · 862 MP3`.
3. `raw.githubusercontent.com/.../main/data/dashboard.json` HTTP 200·MD5 일치 + 라이브 URL HTTP 200을 확인한다.
4. 라이브 `verify-mobile-390`을 다시 돌린다(이전 스냅샷이 남아 있으면 새로고침/캐시 초기화 후 확인).
5. `verify-mobile-390` 스킬 5번 절차로 스크린샷을 남기고 결과를 보고한다.
6. **Firestore 반영(선택)**: `pip install google-cloud-firestore` + 인증(`gcloud auth application-default login` 또는 `--credentials`)이 있으면 `python3 scripts/sync_firebase_dashboard.py`로 `dashboard/current`를 갱신한다(`--dry-run`으로 먼저 확인 · contentHash가 같으면 건너뜀). 인증이 없으면 건너뛰고 보고서에 실행 명령·규칙을 적는다. 기존 `essays`·`user_profile` 규칙은 유지하고 `match /dashboard/{docId} { allow read: if true; allow write: if false; }`가 필요하다.

## 7. 복사용 체크리스트

```text
- [ ] data/dashboard.json이 JSON으로 파싱된다
- [ ] projects[].commitsCount를 GitHub 실제 main 커밋 수로 맞췄다 (추정값 없음)
- [ ] 변경한 프로젝트의 visibility·liveUrl·repo·status가 맞다
- [ ] 새 타임라인은 맨 앞, id/date/category/projectId/title/detail/url 형식이 맞다
- [ ] meta.updatedAt(필요 시 calendarSyncedAt) 갱신
- [ ] python3 scripts/validate_tokens.py → 위반 0건 (종료 코드 0)
- [ ] Firestore 반영 시: sync_firebase_dashboard.py 완료(인증 없으면 건너뜀 보고) · 실패/미적재여도 앱은 정적 폴백
- [ ] 구조 정합성 점검(중복 id, unknown projectId, 필수 필드) OK
- [ ] 로컬 390×844: KPI·새 항목 표시, 콘솔 에러 0, 가로 넘침 0px
- [ ] dev 커밋·푸시 → dev → main PR → 소유자 머지·deploy-pages.yml 배포 → raw HTTP 200 + MD5 일치 → 라이브 HTTP 200 + Playwright 재확인
- [ ] 스크린샷은 저장소 밖에만 있다
```

---

## UI i18n 후속 절차 (2026-12-19~ · 필수)

UI 문구·라벨을 추가·수정하면 같은 작업에서 반드시 함께 처리한다(`00-design-ui.md` §12 · `AGENTS.md` §3.6·§5.3):

1. `data/pickle-prjs-dash-board_i18n.json`의 `strings.ko`·`strings.en` **두 언어 모두** 키를 채운다(빈 값 금지·`{placeholder}` 동일·평탄 키). `src/**/*.{ts,tsx}`(또는 `index.html`)에서 `t('key')`로 참조한다.
2. `python3 scripts/sync_rtdb_i18n.py --project pickle-prjs-dash-board --validate --bump --deploy --verify` → (변경 시 `version` +1·`updatedAt` 갱신) RTDB `/i18n/pickle-prjs-dash-board` 반영 → 공개 GET HTTP 200·version·본문 일치. 이어서 `data/pickle-prjs-dash-board_i18n.json`을 `public/data/`에 맞추고 `npm run build`.
3. `python3 scripts/validate_i18n.py --all` PASS(exit 0): 스키마·언어 정합성·`{placeholder}`·`t('key')` 미등록 참조(`index.html` + `src/**/*.{ts,tsx}` 스캔 · `builtin skip`).
4. 배포 후 라이브 390×844에서 `localStorage['pickle-prjs-dash-board_i18n_v1']` 기록·RTDB `version.json` HTTP 200을 확인한다. `🧹 로컬 캐시 초기화`는 이 키를 지우지 않는다.
5. 인증 키·토큰은 저장소에 넣지 않는다. 정본 스크립트는 이 저장소 `scripts/`, `DailyEnglishExpress`·`ThreeLinesDiary`에도 같은 사본을 둔다.
