#!/usr/bin/env python3
"""
Firestore 보안 규칙 관리 (`scripts/firebase_firestore_rules.py`)

Firebase 프로젝트 `joshua-24f46` 의 Firestore 보안 규칙(`firebase/firestore.rules`)을
라이브(Firebase Rules API release `projects/joshua-24f46/releases/cloud.firestore`)와
조회 · 비교 · 검증 · 배포한다.

사용 예 (저장소 루트에서):
    python3 scripts/firebase_firestore_rules.py --get            # 현재 라이브 규칙을 stdout 출력
    python3 scripts/firebase_firestore_rules.py --pull           # 라이브 규칙 → firebase/firestore.rules
    python3 scripts/firebase_firestore_rules.py --diff           # 로컬 vs 라이브 unified diff (같으면 exit 0)
    python3 scripts/firebase_firestore_rules.py --dry-run        # 배포 전 검증(라이브 변경 없음)
    python3 scripts/firebase_firestore_rules.py --deploy --yes   # 새 ruleset 생성 → release PATCH → 반영 확인

인증: --credentials <path> → GOOGLE_APPLICATION_CREDENTIALS → ~/.config/firebase/joshua-24f46-adminsdk.json
      (서비스 계정 키는 저장소에 커밋하지 않는다.)
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.dont_write_bytecode = True  # scripts/__pycache__ 를 저장소에 남기지 않는다
sys.path.insert(0, str(Path(__file__).resolve().parent))

from firebase_rules_common import FIRESTORE_RELEASE, run_rules_api_cli  # noqa: E402

LABEL = "Firestore"
RULES_FILE = "firestore.rules"  # firebase/firestore.rules
FILE_NAME = "firestore.rules"  # ruleset source 의 파일 이름
SERVICE_KEYWORD = "service cloud.firestore"


def main() -> int:
    return run_rules_api_cli(
        label=LABEL,
        release_name=FIRESTORE_RELEASE,
        filename=RULES_FILE,
        file_name=FILE_NAME,
        service_keyword=SERVICE_KEYWORD,
        description="Firestore 보안 규칙(Firebase 프로젝트 joshua-24f46) 조회·비교·검증·배포",
        epilog=(
            "예시:\n"
            "  python3 scripts/firebase_firestore_rules.py --get\n"
            "  python3 scripts/firebase_firestore_rules.py --pull\n"
            "  python3 scripts/firebase_firestore_rules.py --diff\n"
            "  python3 scripts/firebase_firestore_rules.py --dry-run\n"
            "  python3 scripts/firebase_firestore_rules.py --deploy --yes\n"
        ),
    )


if __name__ == "__main__":
    raise SystemExit(main())
