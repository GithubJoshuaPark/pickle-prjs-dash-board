#!/usr/bin/env python3
"""
Cloud Storage CORS 관리 (`scripts/firebase_storage_cors.py`)

Firebase 프로젝트 `joshua-24f46` 의 Storage 버킷(`joshua-24f46.firebasestorage.app`) CORS 를
조회·설정·검증한다.

    --get     현재 버킷 CORS 를 JSON 으로 출력
    --set     기본 CORS(허용 origin · GET/HEAD/OPTIONS/PUT · 응답 헤더 · maxAge 3600) 보장
              이미 같으면 아무것도 바꾸지 않는다. `--dry-run` 이면 변경 예정만 출력.
    --verify  필수 origin 이 GET/HEAD/OPTIONS/PUT 로 허용되는지 확인 (exit 0 / 1)

PUT 은 《DailyMusicPlayer》 업로드 세션(createTrackUploadUrl 이 반환한 resumable session URI)으로
브라우저가 파일 바이트를 직접 1회 PUT 하기 위해 필요하다(2026-12-27 PR #52).
쓰기 자체는 Storage Rules `allow write: if false` 와 서버가 발급한 세션 URI 로만 가능하므로
CORS 에 PUT 을 열어도 임의 업로드가 허용되지는 않는다.

기본 허용 origin:
    https://githubjoshuapark.github.io   (GitHub Pages 라이브)
    http://localhost:*                   (로컬 개발)
    http://127.0.0.1:*                   (로컬 개발)

인증: --credentials <path> → GOOGLE_APPLICATION_CREDENTIALS → ~/.config/firebase/joshua-24f46-adminsdk.json
      (서비스 계정 키·토큰은 저장소에 커밋하지 않으며 출력하지도 않는다.)
의존성: 표준 라이브러리 + google-auth (pip install google-auth)
API: Cloud Storage JSON API `GET/PATCH https://storage.googleapis.com/storage/v1/b/{bucket}`

사용 예 (저장소 루트에서):
    python3 scripts/firebase_storage_cors.py --get
    python3 scripts/firebase_storage_cors.py --set --dry-run
    python3 scripts/firebase_storage_cors.py --set
    python3 scripts/firebase_storage_cors.py --verify
    python3 scripts/firebase_storage_cors.py --get --json-out /tmp/storage-cors.json
"""

from __future__ import annotations

import argparse
import json
import sys
import urllib.parse
from pathlib import Path
from typing import Any

sys.dont_write_bytecode = True  # scripts/__pycache__ 를 저장소에 남기지 않는다
sys.path.insert(0, str(Path(__file__).resolve().parent))

from firebase_rules_common import (  # noqa: E402
    PROJECT_ID,
    RulesToolError,
    api_error_message,
    find_credentials,
    http_request,
)

# ── 대상 ────────────────────────────────────────────────────────────────────────
BUCKET_NAME = "joshua-24f46.firebasestorage.app"
STORAGE_API_BASE = "https://storage.googleapis.com/storage/v1"
BUCKET_URL = f"{STORAGE_API_BASE}/b/{urllib.parse.quote(BUCKET_NAME, safe='')}"

REQUIRED_ORIGINS = [
    "https://githubjoshuapark.github.io",
    "http://localhost:*",
    "http://127.0.0.1:*",
]
REQUIRED_METHODS = ["GET", "HEAD", "OPTIONS", "PUT"]
DEFAULT_CORS = [
    {
        "origin": list(REQUIRED_ORIGINS),
        "method": ["GET", "HEAD", "OPTIONS", "PUT"],
        "responseHeader": [
            "Content-Type",
            "Content-Length",
            "Accept-Ranges",
            "Range",
            "Cache-Control",
            "ETag",
        ],
        "maxAgeSeconds": 3600,
    }
]

CORS_SCOPES = [
    "https://www.googleapis.com/auth/cloud-platform",
    "https://www.googleapis.com/auth/devstorage.full_control",
    "https://www.googleapis.com/auth/firebase",
    "https://www.googleapis.com/auth/userinfo.email",
]

CREDENTIAL_HINT = (
    "서비스 계정 키(JSON)를 다음 중 하나로 지정하세요:\n"
    "  1) --credentials <경로>\n"
    "  2) 환경변수 GOOGLE_APPLICATION_CREDENTIALS=<경로>\n"
    "  3) ~/.config/firebase/joshua-24f46-adminsdk.json 파일 두기\n"
    "  (키 파일은 저장소에 커밋하지 마세요.)"
)


def get_access_token(credentials_path: Path) -> str:
    """서비스 계정 JSON 으로 Cloud Storage 용 OAuth2 액세스 토큰을 발급한다."""
    try:
        from google.auth.transport.requests import Request  # type: ignore
        from google.oauth2 import service_account  # type: ignore
    except Exception as exc:  # pragma: no cover - 의존성 누락 안내
        raise RulesToolError(
            "google-auth 패키지가 필요합니다: pip install google-auth\n"
            f"(import 오류: {type(exc).__name__}: {exc})"
        )
    try:
        creds = service_account.Credentials.from_service_account_file(str(credentials_path), scopes=CORS_SCOPES)
        creds.refresh(Request())
    except Exception as exc:
        raise RulesToolError(
            f"서비스 계정 인증 실패({credentials_path.name}): {type(exc).__name__}: {exc}\n{CREDENTIAL_HINT}"
        )
    if not getattr(creds, "token", None):
        raise RulesToolError("서비스 계정 토큰 발급에 실패했습니다(빈 토큰).")
    return str(creds.token)


def normalize_cors(cors: list[dict[str, Any]] | None) -> list[dict[str, Any]]:
    """비교용 정규화(키 순서·빈 값 제거 없이 origin/method/responseHeader 정렬)."""
    normalized: list[dict[str, Any]] = []
    for rule in cors or []:
        if not isinstance(rule, dict):
            continue
        normalized.append(
            {
                "origin": sorted(rule.get("origin", []) or []),
                "method": sorted(m.upper() for m in (rule.get("method", []) or [])),
                "responseHeader": sorted(rule.get("responseHeader", []) or []),
                "maxAgeSeconds": int(rule.get("maxAgeSeconds", 0) or 0),
            }
        )
    return normalized


def get_bucket(token: str) -> dict[str, Any]:
    """버킷 메타(name · location · cors)를 조회한다."""
    url = f"{BUCKET_URL}?fields={urllib.parse.quote('name,location,timeCreated,updated,cors', safe=',')}"
    status, text = http_request("GET", url, token)
    if status != 200:
        raise RulesToolError(f"버킷 조회 실패({BUCKET_NAME}): {api_error_message(status, text)}")
    try:
        payload = json.loads(text or "{}")
    except json.JSONDecodeError:
        raise RulesToolError("버킷 조회 응답을 JSON 으로 읽지 못했습니다.")
    payload.setdefault("cors", [])
    return payload


def patch_cors(token: str, cors: list[dict[str, Any]]) -> dict[str, Any]:
    """버킷 CORS 를 PATCH 로 교체하고 결과를 재조회한다."""
    url = f"{BUCKET_URL}?fields={urllib.parse.quote('name,cors', safe=',')}"
    status, text = http_request("PATCH", url, token, json_body={"cors": cors})
    if status != 200:
        raise RulesToolError(f"CORS 설정 실패({BUCKET_NAME}): {api_error_message(status, text)}")
    return get_bucket(token)


def check_cors(cors: list[dict[str, Any]] | None) -> tuple[bool, list[str]]:
    """필수 origin 이 모두 GET/HEAD/OPTIONS/PUT 로 허용되는지 확인한다."""
    problems: list[str] = []
    rules = [r for r in (cors or []) if isinstance(r, dict)]
    for origin in REQUIRED_ORIGINS:
        matched = [r for r in rules if origin in (r.get("origin") or [])]
        if not matched:
            problems.append(f"origin 누락: {origin}")
            continue
        methods = {str(m).upper() for r in matched for m in (r.get("method") or [])}
        missing = [m for m in REQUIRED_METHODS if m not in methods]
        if missing:
            problems.append(f"method 누락({origin}): {', '.join(missing)}")
    return (len(problems) == 0), problems


def emit(payload: dict[str, Any], json_out: str) -> None:
    if json_out:
        out = Path(json_out).expanduser()
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main() -> int:
    ap = argparse.ArgumentParser(
        description="Firebase Storage(joshua-24f46.firebasestorage.app) CORS 조회·설정·검증",
        epilog=(
            "예시:\n"
            "  python3 scripts/firebase_storage_cors.py --get\n"
            "  python3 scripts/firebase_storage_cors.py --set\n"
            "  python3 scripts/firebase_storage_cors.py --verify\n"
        ),
    )
    mode = ap.add_mutually_exclusive_group(required=True)
    mode.add_argument("--get", action="store_true", help="현재 CORS JSON 출력")
    mode.add_argument("--set", action="store_true", help="기본 CORS 설정(이미 같으면 변경 없음)")
    mode.add_argument("--verify", action="store_true", help="필수 origin·메서드 허용 확인")
    ap.add_argument("--dry-run", action="store_true", help="--set 과 함께: 변경 예정만 출력(실제 변경 없음)")
    ap.add_argument("--credentials", default=None, help="서비스 계정 JSON 경로(선택)")
    ap.add_argument("--json-out", default="", help="결과 요약 JSON 저장 경로(선택)")
    args = ap.parse_args()

    credentials_path = find_credentials(args.credentials)
    token = get_access_token(credentials_path)

    bucket = get_bucket(token)
    cors = bucket.get("cors") or []
    result: dict[str, Any] = {
        "projectId": PROJECT_ID,
        "bucket": bucket.get("name", BUCKET_NAME),
        "location": bucket.get("location", ""),
        "updated": bucket.get("updated", ""),
        "cors": cors,
    }

    if args.get:
        result["action"] = "get"
        ok, problems = check_cors(cors)
        result["requiredOrigins"] = REQUIRED_ORIGINS
        result["corsOk"] = ok
        result["problems"] = problems
        print(json.dumps({"bucket": result["bucket"], "location": result["location"], "cors": cors}, ensure_ascii=False, indent=2))
        emit(result, args.json_out)
        return 0

    if args.verify:
        result["action"] = "verify"
        ok, problems = check_cors(cors)
        result["requiredOrigins"] = REQUIRED_ORIGINS
        result["corsOk"] = ok
        result["problems"] = problems
        print(f"[verify] bucket={result['bucket']} origins={REQUIRED_ORIGINS}")
        if ok:
            print("[verify] PASS — 필수 origin 모두 GET/HEAD/OPTIONS/PUT 허용")
        else:
            print("[verify] FAIL — " + "; ".join(problems))
        emit(result, args.json_out)
        return 0 if ok else 1

    # --set
    same = normalize_cors(cors) == normalize_cors(DEFAULT_CORS)
    result["action"] = "set"
    result["desiredCors"] = DEFAULT_CORS
    if args.dry_run:
        result["dryRun"] = True
        result["unchanged"] = same
        print(f"[dry-run] bucket={result['bucket']} " + ("이미 기본 CORS 와 동일 — 변경 없음" if same else "CORS 를 아래 값으로 교체 예정"))
        print(json.dumps(DEFAULT_CORS, ensure_ascii=False, indent=2))
        emit(result, args.json_out)
        return 0

    if same:
        result["unchanged"] = True
        ok, problems = check_cors(cors)
        result["corsOk"] = ok
        result["problems"] = problems
        print(f"[set] bucket={result['bucket']} 이미 기본 CORS 와 동일 — 변경 없음 (verify={'PASS' if ok else 'FAIL'})")
        emit(result, args.json_out)
        return 0 if ok else 1

    after = patch_cors(token, DEFAULT_CORS)
    after_cors = after.get("cors") or []
    ok, problems = check_cors(after_cors)
    result["unchanged"] = False
    result["afterCors"] = after_cors
    result["corsOk"] = ok
    result["problems"] = problems
    print(f"[set] bucket={result['bucket']} CORS 적용 완료 (verify={'PASS' if ok else 'FAIL'})")
    print(json.dumps({"cors": after_cors}, ensure_ascii=False, indent=2))
    emit(result, args.json_out)
    return 0 if ok else 1


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except RulesToolError as exc:
        print(f"[오류] {exc}", file=sys.stderr)
        raise SystemExit(exc.exit_code)
