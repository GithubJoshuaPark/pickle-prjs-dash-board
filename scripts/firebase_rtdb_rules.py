#!/usr/bin/env python3
"""
Realtime Database 보안 규칙 관리 (`scripts/firebase_rtdb_rules.py`)

Firebase 프로젝트 `joshua-24f46` 의 Realtime Database 보안 규칙(`firebase/database.rules.json`)을
라이브(`https://joshua-24f46-default-rtdb.asia-southeast1.firebasedatabase.app/.settings/rules.json`)와
조회 · 비교 · 검증 · 배포한다.

- RTDB 규칙 파일은 Firebase 콘솔 형식 그대로 `//` 주석을 포함할 수 있다(라이브 응답을 그대로 보존).
- `--dry-run` 은 JSON(주석 허용) 파싱 + `PUT ?dryRun=true` 로 구문만 검증하고 저장하지 않는다.

사용 예 (저장소 루트에서):
    python3 scripts/firebase_rtdb_rules.py --get            # 현재 라이브 규칙을 stdout 출력
    python3 scripts/firebase_rtdb_rules.py --pull           # 라이브 규칙 → firebase/database.rules.json
    python3 scripts/firebase_rtdb_rules.py --diff           # 로컬 vs 라이브 unified diff (같으면 exit 0)
    python3 scripts/firebase_rtdb_rules.py --dry-run        # 배포 전 검증(라이브 변경 없음)
    python3 scripts/firebase_rtdb_rules.py --deploy --yes   # PUT .settings/rules.json → 반영 확인

인증: --credentials <path> → GOOGLE_APPLICATION_CREDENTIALS → ~/.config/firebase/joshua-24f46-adminsdk.json
      (서비스 계정 키는 저장소에 커밋하지 않는다.)
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.dont_write_bytecode = True  # scripts/__pycache__ 를 저장소에 남기지 않는다
sys.path.insert(0, str(Path(__file__).resolve().parent))

from firebase_rules_common import run_rtdb_cli  # noqa: E402

RULES_FILE = "database.rules.json"  # firebase/database.rules.json


def main() -> int:
    return run_rtdb_cli(
        filename=RULES_FILE,
        description="Realtime Database 보안 규칙(Firebase 프로젝트 joshua-24f46) 조회·비교·검증·배포",
        epilog=(
            "예시:\n"
            "  python3 scripts/firebase_rtdb_rules.py --get\n"
            "  python3 scripts/firebase_rtdb_rules.py --pull\n"
            "  python3 scripts/firebase_rtdb_rules.py --diff\n"
            "  python3 scripts/firebase_rtdb_rules.py --dry-run\n"
            "  python3 scripts/firebase_rtdb_rules.py --deploy --yes\n"
        ),
    )


if __name__ == "__main__":
    raise SystemExit(main())
