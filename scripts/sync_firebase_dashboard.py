#!/usr/bin/env python3
"""
Pickle Projects Dashboard `data/dashboard.json` → Firestore `dashboard/current` 동기화 (`scripts/sync_firebase_dashboard.py`)

Firestore 구조 (프로젝트 joshua-24f46):
    dashboard/current  {
        version, updatedAt, contentHash, syncedAt,
        itemCount: { projects, learning, tasks, timeline },
        json: '<dashboard.json 전체를 압축한 문자열>'
    }
    → 브라우저는 getDoc 1회로 전체 대시보드를 받고, localStorage 캐시(pickle-dash:data-cache-v1)의 metaKey와
      같으면 상태만 확인하고 종료한다. 실패/미적재 시 index.html 이 `./data/dashboard.json` 정적 폴백.

- 경로는 모두 `Path(__file__).resolve()` 기준 상대 경로다(절대경로·비밀값 없음).
- 같은 내용(contentHash 동일)이면 --force 없이 건너뛴다.

준비(최초 1회):
    pip install google-cloud-firestore
    # 인증 — gcloud auth application-default login 또는 --credentials 서비스 계정 JSON

실행:
    python3 scripts/sync_firebase_dashboard.py --dry-run
    python3 scripts/sync_firebase_dashboard.py
    python3 scripts/sync_firebase_dashboard.py --force
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_FILE = ROOT / "data" / "dashboard.json"
PROJECT_ID = "joshua-24f46"
COLLECTION = "dashboard"
DOC_ID = "current"
MAX_DOC_BYTES = 1_000_000  # Firestore 문서 한도 1,048,576 bytes


def now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def compact_json(obj) -> str:
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))


def build_doc(data: dict) -> tuple[dict, dict]:
    payload = compact_json(data)
    content_hash = hashlib.sha256(payload.encode("utf-8")).hexdigest()
    meta = data.get("meta") if isinstance(data.get("meta"), dict) else {}
    doc = {
        "version": int(data.get("version", 1)),
        "updatedAt": str(meta.get("updatedAt", "")),
        "contentHash": content_hash,
        "syncedAt": now_iso(),
        "itemCount": {
            "projects": len(data.get("projects", []) or []),
            "learning": len(data.get("learning", []) or []),
            "tasks": len(data.get("tasks", []) or []),
            "timeline": len(data.get("timeline", []) or []),
        },
        "json": payload,
    }
    summary = {
        "dataFile": DATA_FILE.relative_to(ROOT).as_posix(),
        "doc": f"{COLLECTION}/{DOC_ID}",
        "bytes": len(compact_json(doc).encode("utf-8")),
        "jsonBytes": len(payload.encode("utf-8")),
        "contentHash": content_hash,
        "itemCount": doc["itemCount"],
    }
    return doc, summary


def main() -> int:
    ap = argparse.ArgumentParser(description="Sync data/dashboard.json to Firestore dashboard/current")
    ap.add_argument("--credentials", default=os.environ.get("GOOGLE_APPLICATION_CREDENTIALS"),
                    help="서비스 계정 JSON 경로(없으면 ADC 사용)")
    ap.add_argument("--dry-run", action="store_true", help="Firestore에 쓰지 않고 문서 크기·구조만 출력")
    ap.add_argument("--force", action="store_true", help="contentHash가 같아도 다시 쓰기")
    ap.add_argument("--json-out", default="", help="요약 JSON을 저장할 경로(선택)")
    args = ap.parse_args()

    if not DATA_FILE.is_file():
        raise SystemExit(f"데이터 파일 없음: {DATA_FILE}")
    data = json.loads(DATA_FILE.read_text(encoding="utf-8"))
    doc, summary = build_doc(data)

    print(f"[dashboard] {summary['doc']} · {summary['bytes']:,} bytes · {summary['itemCount']}")
    if summary["bytes"] > MAX_DOC_BYTES:
        raise SystemExit(f"문서 크기 초과: {summary['bytes']:,} > {MAX_DOC_BYTES:,}")

    if args.dry_run:
        summary["dryRun"] = True
        summary["docHeader"] = {k: v for k, v in doc.items() if k != "json"}
        if args.json_out:
            Path(args.json_out).write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
        print("[dry-run] Firestore에 쓰지 않았습니다.")
        return 0

    try:
        from google.cloud import firestore  # type: ignore
    except Exception as e:
        raise SystemExit(
            "google-cloud-firestore 가 필요합니다: pip install google-cloud-firestore\n"
            f"(import 오류: {e})"
        )

    if args.credentials:
        db = firestore.Client.from_service_account_json(args.credentials, project=PROJECT_ID)
    else:
        db = firestore.Client(project=PROJECT_ID)

    ref = db.collection(COLLECTION).document(DOC_ID)
    existing = ref.get()
    if existing.exists and not args.force:
        old_hash = (existing.to_dict() or {}).get("contentHash")
        if old_hash == summary["contentHash"]:
            summary["skipped"] = True
            print("[skip] contentHash가 같아 그대로 둡니다 (--force 로 강제 가능)")
            if args.json_out:
                Path(args.json_out).write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
            return 0

    ref.set(doc)
    summary["written"] = True
    print(f"완료: Firestore {COLLECTION}/{DOC_ID} 적재 ({summary['bytes']:,} bytes)")
    if args.json_out:
        Path(args.json_out).write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
