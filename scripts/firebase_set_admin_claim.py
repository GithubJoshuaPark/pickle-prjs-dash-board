#!/usr/bin/env python3
"""
Firebase Auth Custom Claim(Admin) 관리 (`scripts/firebase_set_admin_claim.py`)

Firebase 프로젝트 `joshua-24f46` 의 Admin 계정에
`{ "admin": true, "roles": ["user", "admin"] }` Custom Claim 을 조회·설정·검증한다.
대상 이메일은 소스에 하드코딩하지 않고 `--email` 또는 환경변수 `ADMIN_EMAIL` 로 받는다.

    --get     현재 Custom Claim(uid · emailVerified · customAttributes 파싱 결과)
    --set     대상 계정에 admin·roles claim 보장(기존 다른 claim 은 유지)
              실행 후 accounts:lookup 으로 재조회해 반영을 확인한다.
    --verify  admin === true && roles 에 'admin' 포함 여부 확인 (exit 0 / 1)
    --dry-run --set 과 함께 쓰면 변경 예정 claim 만 보여 주고 실제 변경은 하지 않는다.

인증: --credentials <path> → GOOGLE_APPLICATION_CREDENTIALS → ~/.config/firebase/joshua-24f46-adminsdk.json
      (서비스 계정 키·토큰은 저장소에 커밋하지 않으며 출력하지도 않는다.)
의존성: 표준 라이브러리 + google-auth (pip install google-auth)
API: Identity Toolkit v1 `projects/joshua-24f46/accounts:lookup` · `accounts:update` (REST)

사용 예 (저장소 루트에서):
    python3 scripts/firebase_set_admin_claim.py --get --email admin@example.com
    python3 scripts/firebase_set_admin_claim.py --set --dry-run --email admin@example.com
    python3 scripts/firebase_set_admin_claim.py --set --email admin@example.com
    python3 scripts/firebase_set_admin_claim.py --verify --email admin@example.com
    ADMIN_EMAIL=admin@example.com python3 scripts/firebase_set_admin_claim.py --get --json-out /tmp/admin-claim.json
"""

from __future__ import annotations

import argparse
import json
import os
import sys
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
# 대상 이메일은 소스에 두지 않는다 — --email 인자 또는 환경변수 ADMIN_EMAIL 로 받는다.
ADMIN_CLAIMS = {"admin": True, "roles": ["user", "admin"]}
IDENTITY_TOOLKIT_BASE = "https://identitytoolkit.googleapis.com/v1"
LOOKUP_URL = f"{IDENTITY_TOOLKIT_BASE}/projects/{PROJECT_ID}/accounts:lookup"
UPDATE_URL = f"{IDENTITY_TOOLKIT_BASE}/projects/{PROJECT_ID}/accounts:update"

CLAIM_SCOPES = [
    "https://www.googleapis.com/auth/cloud-platform",
    "https://www.googleapis.com/auth/firebase",
    "https://www.googleapis.com/auth/identitytoolkit",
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
    """서비스 계정 JSON 으로 Identity Toolkit 용 OAuth2 액세스 토큰을 발급한다."""
    try:
        from google.auth.transport.requests import Request  # type: ignore
        from google.oauth2 import service_account  # type: ignore
    except Exception as exc:  # pragma: no cover - 의존성 누락 안내
        raise RulesToolError(
            "google-auth 패키지가 필요합니다: pip install google-auth\n"
            f"(import 오류: {type(exc).__name__}: {exc})"
        )
    try:
        creds = service_account.Credentials.from_service_account_file(str(credentials_path), scopes=CLAIM_SCOPES)
        creds.refresh(Request())
    except Exception as exc:
        raise RulesToolError(
            f"서비스 계정 인증 실패({credentials_path.name}): {type(exc).__name__}: {exc}\n{CREDENTIAL_HINT}"
        )
    if not getattr(creds, "token", None):
        raise RulesToolError("서비스 계정 토큰 발급에 실패했습니다(빈 토큰).")
    return str(creds.token)


def parse_claims(user: dict[str, Any]) -> dict[str, Any]:
    """customAttributes(JSON 문자열)를 dict 로 바꾼다. 비어 있으면 빈 dict."""
    raw = user.get("customAttributes")
    if not raw:
        return {}
    if isinstance(raw, dict):
        return dict(raw)
    try:
        parsed = json.loads(str(raw))
    except json.JSONDecodeError as exc:
        raise RulesToolError(f"customAttributes JSON 파싱 실패: {exc}")
    return parsed if isinstance(parsed, dict) else {}


def lookup_account(token: str, email: str) -> dict[str, Any] | None:
    """이메일로 Auth 계정을 조회한다(없으면 None)."""
    status, text = http_request("POST", LOOKUP_URL, token, json_body={"email": [email]})
    if status != 200:
        raise RulesToolError(f"계정 조회 실패: {api_error_message(status, text)}")
    try:
        payload = json.loads(text or "{}")
    except json.JSONDecodeError:
        raise RulesToolError("계정 조회 응답을 JSON 으로 읽지 못했습니다.")
    users = payload.get("users") or []
    if not users:
        return None
    user = users[0]
    return {
        "uid": user.get("localId", ""),
        "email": user.get("email", email),
        "emailVerified": bool(user.get("emailVerified", False)),
        "disabled": bool(user.get("disabled", False)),
        "customClaims": parse_claims(user),
    }


def has_admin_claim(claims: dict[str, Any]) -> bool:
    roles = claims.get("roles")
    return claims.get("admin") is True and isinstance(roles, list) and "admin" in roles


def merge_admin_claims(existing: dict[str, Any]) -> dict[str, Any]:
    """기존 claim 을 유지하고 admin·roles 만 보장한다."""
    merged = dict(existing)
    merged["admin"] = True
    roles = existing.get("roles")
    role_list = [str(r) for r in roles] if isinstance(roles, list) else []
    for role in ADMIN_CLAIMS["roles"]:
        if role not in role_list:
            role_list.append(role)
    merged["roles"] = role_list
    return merged


def update_claims(token: str, uid: str, claims: dict[str, Any]) -> None:
    """accounts:update 로 customAttributes 를 설정한다."""
    body = {
        "localId": uid,
        "customAttributes": json.dumps(claims, ensure_ascii=False, separators=(",", ":")),
    }
    status, text = http_request("POST", UPDATE_URL, token, json_body=body)
    if status != 200:
        raise RulesToolError(f"Custom Claim 설정 실패: {api_error_message(status, text)}")


def emit(payload: dict[str, Any], json_out: str) -> None:
    if json_out:
        out = Path(json_out).expanduser()
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main() -> int:
    ap = argparse.ArgumentParser(
        description="Firebase Auth(joshua-24f46) Admin Custom Claim 조회·설정·검증",
        epilog=(
            "예시:\n"
            "  python3 scripts/firebase_set_admin_claim.py --get --email admin@example.com\n"
            "  python3 scripts/firebase_set_admin_claim.py --set --dry-run --email admin@example.com\n"
            "  python3 scripts/firebase_set_admin_claim.py --set --email admin@example.com\n"
            "  python3 scripts/firebase_set_admin_claim.py --verify --email admin@example.com\n"
        ),
    )
    mode = ap.add_mutually_exclusive_group(required=True)
    mode.add_argument("--get", action="store_true", help="현재 Custom Claim 조회")
    mode.add_argument("--set", action="store_true", help="admin·roles claim 설정(기존 다른 claim 유지)")
    mode.add_argument("--verify", action="store_true", help="admin === true && roles 에 admin 포함 확인")
    ap.add_argument("--email", default=os.environ.get("ADMIN_EMAIL", ""), help="대상 이메일(또는 환경변수 ADMIN_EMAIL)")
    ap.add_argument("--dry-run", action="store_true", help="--set 과 함께: 변경 예정 claim 만 출력(실제 변경 없음)")
    ap.add_argument("--credentials", default=None, help="서비스 계정 JSON 경로(선택)")
    ap.add_argument("--json-out", default="", help="결과 요약 JSON 저장 경로(선택)")
    args = ap.parse_args()
    if not str(args.email).strip():
        raise RulesToolError("대상 이메일이 필요합니다: --email <이메일> 또는 환경변수 ADMIN_EMAIL 을 지정하세요.")
    args.email = str(args.email).strip()

    credentials_path = find_credentials(args.credentials)
    token = get_access_token(credentials_path)

    account = lookup_account(token, args.email)
    if account is None:
        raise RulesToolError(f"Auth 계정을 찾지 못했습니다: {args.email}")

    claims = account["customClaims"]
    result: dict[str, Any] = {
        "projectId": PROJECT_ID,
        "account": account,
        "isAdmin": has_admin_claim(claims),
    }

    if args.get:
        result["action"] = "get"
        print(f"[claim] {account['email']} · uid={account['uid']} · emailVerified={account['emailVerified']}")
        print(f"[claim] customClaims = {json.dumps(claims, ensure_ascii=False, sort_keys=True)}")
        print(f"[claim] isAdmin = {has_admin_claim(claims)}")
        emit(result, args.json_out)
        return 0

    if args.verify:
        result["action"] = "verify"
        ok = has_admin_claim(claims)
        print(f"[verify] {account['email']} admin={claims.get('admin')!r} roles={claims.get('roles')!r} → {'PASS' if ok else 'FAIL'}")
        emit(result, args.json_out)
        return 0 if ok else 1

    # --set
    desired = merge_admin_claims(claims)
    result["action"] = "set"
    result["desiredClaims"] = desired
    if args.dry_run:
        result["dryRun"] = True
        print(f"[dry-run] {account['email']} 변경 예정 customClaims = {json.dumps(desired, ensure_ascii=False, sort_keys=True)}")
        print("[dry-run] 실제 claim 은 바뀌지 않았습니다.")
        emit(result, args.json_out)
        return 0

    if desired == claims:
        result["changed"] = False
        result["verified"] = has_admin_claim(claims)
        print(f"[set] {account['email']} 이미 최신 claim — 변경 없음")
        print(f"[set] customClaims = {json.dumps(claims, ensure_ascii=False, sort_keys=True)}")
        emit(result, args.json_out)
        return 0

    update_claims(token, account["uid"], desired)
    after = lookup_account(token, args.email)
    after_claims = after["customClaims"] if after else {}
    verified = after is not None and after_claims.get("admin") is True and after_claims.get("roles") == desired.get("roles")
    result["changed"] = True
    result["after"] = after
    result["verified"] = verified
    print(f"[set] {account['email']} (uid={account['uid']}) customClaims 설정 완료")
    print(f"[set] customClaims = {json.dumps(after_claims, ensure_ascii=False, sort_keys=True)}")
    print(f"[set] 재조회 확인: admin={after_claims.get('admin')!r} roles={after_claims.get('roles')!r} → {'PASS' if verified else 'FAIL'}")
    print("[set] 클라이언트는 다시 로그인하거나 토큰을 갱신(force refresh)해야 새 claim 이 반영됩니다.")
    emit(result, args.json_out)
    return 0 if verified else 1


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except RulesToolError as exc:
        print(f"[오류] {exc}", file=sys.stderr)
        raise SystemExit(exc.exit_code)
