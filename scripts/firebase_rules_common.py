#!/usr/bin/env python3
"""
Firestore · Storage · RTDB 보안 규칙 관리 공통 모듈 (`scripts/firebase_rules_common.py`)

Firebase 프로젝트 `joshua-24f46` 의 보안 규칙을 조회·내려받기·비교·검증·배포하는 세 스크립트가
함께 쓰는 공통 코드다.

    scripts/firebase_firestore_rules.py  →  projects/joshua-24f46/releases/cloud.firestore
    scripts/firebase_storage_rules.py    →  projects/joshua-24f46/releases/firebase.storage/joshua-24f46.firebasestorage.app
    scripts/firebase_rtdb_rules.py       →  https://joshua-24f46-default-rtdb.asia-southeast1.firebasedatabase.app/.settings/rules.json

- 경로는 모두 `Path(__file__).resolve()` 기준 상대 경로다(절대경로·비밀값 없음).
- 인증 키(서비스 계정 JSON) 탐색 순서:
    1. `--credentials <path>`
    2. `GOOGLE_APPLICATION_CREDENTIALS` 환경변수
    3. `~/.config/firebase/joshua-24f46-adminsdk.json`
  키 파일은 저장소에 넣지 않는다(문서·에러 메시지에도 키 내용을 출력하지 않는다).
- 의존성: 표준 라이브러리 + google-auth (`pip install google-auth`).
"""

from __future__ import annotations

import argparse
import difflib
import hashlib
import json
import os
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

# ── 저장소 기준 경로 ────────────────────────────────────────────────────────────
ROOT = Path(__file__).resolve().parent.parent
FIREBASE_DIR = ROOT / "firebase"

# ── Firebase 프로젝트 joshua-24f46 ──────────────────────────────────────────────
PROJECT_ID = "joshua-24f46"
RULES_API_BASE = "https://firebaserules.googleapis.com/v1"
RTDB_BASE_URL = "https://joshua-24f46-default-rtdb.asia-southeast1.firebasedatabase.app"

FIRESTORE_RELEASE = "projects/joshua-24f46/releases/cloud.firestore"
STORAGE_RELEASE = "projects/joshua-24f46/releases/firebase.storage/joshua-24f46.firebasestorage.app"

CREDENTIAL_FILENAME = "joshua-24f46-adminsdk.json"
RTDB_LIVE_LABEL = "live:rtdb/.settings/rules.json"

# RTDB REST(`.settings/rules.json`)는 `userinfo.email` 스코프가 있어야 서비스 계정 Bearer 토큰을
# 받아 준다(없으면 401). 4개 스코프를 한 토큰으로 Firestore/Storage/RTDB 모두에 쓴다.
SCOPES = [
    "https://www.googleapis.com/auth/cloud-platform",
    "https://www.googleapis.com/auth/firebase",
    "https://www.googleapis.com/auth/firebase.database",
    "https://www.googleapis.com/auth/userinfo.email",
]

CREDENTIAL_HINT = (
    "서비스 계정 키(JSON)를 다음 중 하나로 지정하세요:\n"
    "  1) --credentials <경로>\n"
    "  2) 환경변수 GOOGLE_APPLICATION_CREDENTIALS=<경로>\n"
    "  3) ~/.config/firebase/joshua-24f46-adminsdk.json 파일 두기\n"
    "  (키 파일은 저장소에 커밋하지 마세요.)"
)


class RulesToolError(Exception):
    """사용자에게 그대로 보여 줄 오류. 토큰·키 내용은 담지 않는다."""

    def __init__(self, message: str, exit_code: int = 1) -> None:
        super().__init__(message)
        self.exit_code = exit_code


# ── 인증 ────────────────────────────────────────────────────────────────────────
def find_credentials(cli_value: str | None) -> Path:
    """`--credentials` → `GOOGLE_APPLICATION_CREDENTIALS` → `~/.config/firebase/…` 순으로 찾는다."""
    explicit: list[tuple[str, Path]] = []
    if cli_value:
        explicit.append(("--credentials", Path(cli_value).expanduser()))
    env_value = os.environ.get("GOOGLE_APPLICATION_CREDENTIALS", "").strip()
    if env_value:
        explicit.append(("GOOGLE_APPLICATION_CREDENTIALS", Path(env_value).expanduser()))
    for source, path in explicit:
        if path.is_file():
            return path
        raise RulesToolError(f"{source} 로 지정한 서비스 계정 키 파일이 없습니다: {path}\n{CREDENTIAL_HINT}")

    home = Path.home()
    candidates = [home / ".config" / "firebase" / CREDENTIAL_FILENAME]
    # 저장소가 홈과 다른 위치(예: 별도 작업 폴더)에 있을 때 그 상위의 같은 `.config` 도 확인한다.
    sibling_home = ROOT.parent
    if sibling_home != home:
        candidates.append(sibling_home / ".config" / "firebase" / CREDENTIAL_FILENAME)
    for path in candidates:
        if path.is_file():
            return path
    raise RulesToolError(f"서비스 계정 키 파일을 찾지 못했습니다.\n{CREDENTIAL_HINT}")


def get_access_token(credentials_path: Path) -> str:
    """서비스 계정 JSON 으로 OAuth2 액세스 토큰을 발급한다."""
    try:
        from google.auth.transport.requests import Request  # type: ignore
        from google.oauth2 import service_account  # type: ignore
    except Exception as exc:  # pragma: no cover - 의존성 누락 안내
        raise RulesToolError(
            "google-auth 패키지가 필요합니다: pip install google-auth\n"
            f"(import 오류: {type(exc).__name__}: {exc})"
        )
    try:
        creds = service_account.Credentials.from_service_account_file(str(credentials_path), scopes=SCOPES)
        creds.refresh(Request())
    except Exception as exc:
        raise RulesToolError(
            f"서비스 계정 인증 실패({credentials_path.name}): {type(exc).__name__}: {exc}\n{CREDENTIAL_HINT}"
        )
    if not getattr(creds, "token", None):
        raise RulesToolError("서비스 계정 토큰 발급에 실패했습니다(빈 토큰).")
    return str(creds.token)


# ── HTTP ────────────────────────────────────────────────────────────────────────
def http_request(
    method: str,
    url: str,
    token: str | None = None,
    *,
    json_body: Any = None,
    raw_body: str | None = None,
    content_type: str | None = None,
    timeout: int = 30,
) -> tuple[int, str]:
    """HTTP 요청 1회. `(status, text)` 를 돌려주고, 4xx/5xx 도 예외 대신 상태로 돌려준다."""
    headers: dict[str, str] = {"Accept": "application/json"}
    data: bytes | None = None
    if token:
        headers["Authorization"] = f"Bearer {token}"
    if json_body is not None:
        data = json.dumps(json_body, ensure_ascii=False).encode("utf-8")
        headers["Content-Type"] = "application/json"
    elif raw_body is not None:
        data = raw_body.encode("utf-8")
        headers["Content-Type"] = content_type or "application/json"
    request = urllib.request.Request(url, data=data, headers=headers, method=method.upper())
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return int(response.status), response.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as exc:
        return int(exc.code), exc.read().decode("utf-8", "replace")
    except urllib.error.URLError as exc:
        raise RulesToolError(f"네트워크 오류: {method.upper()} {url} — {exc.reason}")
    except TimeoutError:
        raise RulesToolError(f"요청 시간 초과({timeout}s): {method.upper()} {url}")


def api_error_message(status: int, text: str) -> str:
    """Google API 오류 응답(JSON)을 한 줄 메시지로 정리한다."""
    try:
        obj = json.loads(text)
    except (json.JSONDecodeError, TypeError):
        obj = None
    if isinstance(obj, dict):
        err = obj.get("error")
        if isinstance(err, dict):
            message = str(err.get("message", "")).strip()
            status_name = str(err.get("status", "")).strip()
            head = f"HTTP {status} {status_name}".strip()
            return f"{head}: {message}" if message else head
        if isinstance(err, str):
            return f"HTTP {status}: {err.strip()}"
    snippet = " ".join(text.split())[:300]
    return f"HTTP {status}: {snippet}" if snippet else f"HTTP {status}"


def api_error_permission(text: str) -> str:
    """I AM 권한 거부 응답에서 permission 이름을 뽑아 낸다(없으면 빈 문자열)."""
    try:
        obj = json.loads(text)
        details = obj.get("error", {}).get("details", [])
        for detail in details:
            metadata = detail.get("metadata", {}) if isinstance(detail, dict) else {}
            permission = metadata.get("permission") if isinstance(metadata, dict) else None
            if permission:
                return str(permission)
    except Exception:
        pass
    return ""


# ── 로컬 파일 · 해시 · diff ──────────────────────────────────────────────────────
def firebase_file_path(filename: str) -> Path:
    return FIREBASE_DIR / filename


def read_utf8(path: Path) -> str:
    """줄바꿈 변환 없이 파일을 그대로 읽는다."""
    return path.read_bytes().decode("utf-8")


def write_utf8(path: Path, text: str) -> None:
    """줄바꿈 변환·덧붙임 없이 파일을 그대로 쓴다(라이브 내용 보존)."""
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(text.encode("utf-8"))


def load_local_rules(filename: str) -> tuple[Path, str]:
    path = firebase_file_path(filename)
    if not path.is_file():
        script = Path(sys.argv[0]).name
        raise RulesToolError(
            f"로컬 규칙 파일이 없습니다: firebase/{filename}\n"
            f"먼저 라이브 규칙을 내려받으세요: python3 scripts/{script} --pull"
        )
    return path, read_utf8(path)


def sha256_hex(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def short_sha(text: str, length: int = 12) -> str:
    return sha256_hex(text)[:length]


def unified_diff_text(local_text: str, live_text: str, from_label: str, to_label: str) -> str:
    """로컬 → 라이브 unified diff. 차이가 없으면 빈 문자열."""
    diff_lines = list(
        difflib.unified_diff(
            local_text.splitlines(keepends=True),
            live_text.splitlines(keepends=True),
            fromfile=from_label,
            tofile=to_label,
            n=3,
        )
    )
    if not diff_lines:
        return ""
    text = "".join(diff_lines)
    if not text.endswith("\n"):
        text += "\n"
    local_nl = local_text.endswith("\n")
    live_nl = live_text.endswith("\n")
    if local_nl != live_nl:
        text += (
            "\\ 줄바꿈 차이 — 로컬 파일 끝 줄바꿈 "
            f"{'있음' if local_nl else '없음'} / 라이브 {'있음' if live_nl else '없음'}\n"
        )
    return text


def diff_counts(diff_text: str) -> tuple[int, int]:
    added = removed = 0
    for line in diff_text.splitlines():
        if line.startswith("+++") or line.startswith("---"):
            continue
        if line.startswith("+"):
            added += 1
        elif line.startswith("-"):
            removed += 1
    return added, removed


def format_bytes(text: str) -> str:
    return f"{len(text.encode('utf-8')):,} bytes"


# ── 로컬 구조 점검 ──────────────────────────────────────────────────────────────
def _scan_brace_depth(text: str) -> tuple[int, int]:
    """주석(`//`, `/* */`)과 문자열(`'…'`, `"…"`)을 건너뛰며 중괄호 깊이를 센다."""
    depth = 0
    min_depth = 0
    i = 0
    n = len(text)
    while i < n:
        ch = text[i]
        nxt = text[i + 1] if i + 1 < n else ""
        if ch == "/" and nxt == "/":
            j = text.find("\n", i)
            i = n if j == -1 else j + 1
            continue
        if ch == "/" and nxt == "*":
            j = text.find("*/", i + 2)
            i = n if j == -1 else j + 2
            continue
        if ch in ("'", '"'):
            quote = ch
            i += 1
            while i < n:
                if text[i] == "\\":
                    i += 2
                    continue
                if text[i] == quote:
                    i += 1
                    break
                i += 1
            continue
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth < min_depth:
                min_depth = depth
        i += 1
    return depth, min_depth


def check_rules_source_local(text: str, service_keyword: str) -> list[str]:
    """Firestore/Storage 규칙 파일의 최소 구조 점검(rules_version · service · 중괄호 균형)."""
    problems: list[str] = []
    if not text.strip():
        return ["파일이 비어 있습니다."]
    if not re.search(r"^\s*rules_version\s*=\s*['\"]2['\"]\s*;", text, re.M):
        problems.append("rules_version = '2'; 선언이 없습니다.")
    if service_keyword not in text:
        problems.append(f"'{service_keyword}' 선언이 없습니다.")
    depth, min_depth = _scan_brace_depth(text)
    if min_depth < 0:
        problems.append("닫는 중괄호 '}' 가 여는 중괄호보다 많습니다.")
    elif depth != 0:
        problems.append(f"중괄호 {{ }} 짝이 맞지 않습니다(닫히지 않은 깊이 {depth}).")
    return problems


def strip_json_comments(text: str) -> str:
    """RTDB 규칙 JSON 의 `//`, `/* */` 주석을 문자열 밖에서만 제거한다."""
    out: list[str] = []
    i = 0
    n = len(text)
    in_string = False
    quote = ""
    while i < n:
        ch = text[i]
        if in_string:
            out.append(ch)
            if ch == "\\" and i + 1 < n:
                out.append(text[i + 1])
                i += 2
                continue
            if ch == quote:
                in_string = False
            i += 1
            continue
        if ch in ("'", '"'):
            in_string = True
            quote = ch
            out.append(ch)
            i += 1
            continue
        if ch == "/" and i + 1 < n and text[i + 1] == "/":
            j = text.find("\n", i)
            if j == -1:
                break
            i = j
            continue
        if ch == "/" and i + 1 < n and text[i + 1] == "*":
            j = text.find("*/", i + 2)
            if j == -1:
                break
            out.append(" ")
            i = j + 2
            continue
        out.append(ch)
        i += 1
    return "".join(out)


def parse_rtdb_rules_json(text: str) -> Any:
    """RTDB 규칙 JSON 을 파싱한다. `//` 주석과 끝줄 쉼표(trailing comma)를 허용한다."""
    stripped = strip_json_comments(text)
    try:
        return json.loads(stripped)
    except json.JSONDecodeError:
        relaxed = re.sub(r",(\s*[}\]])", r"\1", stripped)
        return json.loads(relaxed)


def check_rtdb_rules_local(text: str) -> list[str]:
    problems: list[str] = []
    if not text.strip():
        return ["파일이 비어 있습니다."]
    try:
        obj = parse_rtdb_rules_json(text)
    except json.JSONDecodeError as exc:
        return [f"RTDB 규칙 JSON 파싱 실패: {exc}"]
    if not isinstance(obj, dict) or not isinstance(obj.get("rules"), dict):
        problems.append('최상위에 "rules" 객체가 필요합니다.')
    return problems


# ── Firebase Rules API (Firestore · Storage) ────────────────────────────────────
def get_release(token: str, release_name: str) -> dict:
    status, text = http_request("GET", f"{RULES_API_BASE}/{release_name}", token)
    if status != 200:
        raise RulesToolError(f"release 조회 실패: {api_error_message(status, text)}")
    return json.loads(text)


def get_ruleset(token: str, ruleset_name: str) -> dict:
    status, text = http_request("GET", f"{RULES_API_BASE}/{ruleset_name}", token)
    if status != 200:
        raise RulesToolError(f"ruleset 조회 실패: {api_error_message(status, text)}")
    return json.loads(text)


def extract_source_file(ruleset: dict, expected_name: str) -> tuple[str, str]:
    """ruleset.source.files[] 에서 규칙 파일 이름과 내용을 꺼낸다."""
    files = ruleset.get("source", {}).get("files", []) or []
    if not files:
        raise RulesToolError("ruleset 에 rules 파일이 없습니다.")
    for item in files:
        if item.get("name") == expected_name:
            return str(item.get("name", expected_name)), str(item.get("content", ""))
    for item in files:
        if Path(str(item.get("name", ""))).name == expected_name:
            return str(item.get("name", expected_name)), str(item.get("content", ""))
    first = files[0]
    return str(first.get("name", "")), str(first.get("content", ""))


def get_live_firebase_rules(token: str, release_name: str, expected_filename: str) -> dict:
    """release → ruleset → 파일 내용까지 읽어 라이브 상태를 돌려준다."""
    release = get_release(token, release_name)
    ruleset_name = release.get("rulesetName", "")
    if not ruleset_name:
        raise RulesToolError(f"release 에 rulesetName 이 없습니다: {release_name}")
    ruleset = get_ruleset(token, ruleset_name)
    file_name, content = extract_source_file(ruleset, expected_filename)
    return {
        "release": release,
        "ruleset_name": ruleset_name,
        "ruleset": ruleset,
        "file_name": file_name,
        "content": content,
    }


def test_source_remote(token: str, file_name: str, content: str) -> dict:
    """`projects.test` 로 소스 구문·의미 검증을 시도한다(읽기 전용, 라이브 변경 없음).

    반환: {"supported": bool, "code": int, "issues": [...], "errors": [...], "message": str}
    """
    body = {
        "source": {"files": [{"name": file_name, "content": content}]},
        "testSuite": {"testCases": []},
    }
    status, text = http_request(
        "POST", f"{RULES_API_BASE}/projects/{PROJECT_ID}:test", token, json_body=body
    )
    if status == 200:
        obj = json.loads(text)
        issues = obj.get("issues", []) or []
        errors = [i for i in issues if str(i.get("severity", "")).upper() == "ERROR"]
        return {
            "supported": True,
            "code": status,
            "issues": issues,
            "errors": errors,
            "message": "projects.test 구문·의미 검증 통과" if not errors else "projects.test 오류 발견",
        }
    permission = api_error_permission(text)
    message = api_error_message(status, text)
    if permission and permission not in message:
        message = f"{message} ({permission})"
    return {"supported": False, "code": status, "issues": [], "errors": [], "message": message}


def create_ruleset(token: str, file_name: str, content: str) -> dict:
    """새 ruleset 생성(라이브에는 아직 반영되지 않음 — 구문 오류면 여기서 400)."""
    body = {"source": {"files": [{"name": file_name, "content": content}]}}
    status, text = http_request(
        "POST", f"{RULES_API_BASE}/projects/{PROJECT_ID}/rulesets", token, json_body=body
    )
    if status not in (200, 201):
        raise RulesToolError(f"ruleset 생성 실패: {api_error_message(status, text)}")
    return json.loads(text)


def update_release(token: str, release_name: str, ruleset_name: str) -> dict:
    """release 의 rulesetName 을 새 ruleset으로 바꾼다(라이브 반영)."""
    body = {"release": {"name": release_name, "rulesetName": ruleset_name}, "updateMask": "rulesetName"}
    status, text = http_request("PATCH", f"{RULES_API_BASE}/{release_name}", token, json_body=body)
    if status != 200:
        raise RulesToolError(f"release 반영 실패: {api_error_message(status, text)}")
    return json.loads(text)


# ── Realtime Database REST ──────────────────────────────────────────────────────
def rtdb_rules_url(dry_run: bool = False) -> str:
    url = f"{RTDB_BASE_URL}/.settings/rules.json"
    return f"{url}?dryRun=true" if dry_run else url


def get_rtdb_rules(token: str) -> str:
    status, text = http_request("GET", rtdb_rules_url(), token)
    if status != 200:
        raise RulesToolError(f"RTDB 규칙 조회 실패: {api_error_message(status, text)}")
    return text


def dry_run_rtdb_rules(token: str, content: str) -> tuple[bool, str]:
    """`PUT ?dryRun=true` 로 RTDB 규칙 구문을 검증한다(저장하지 않음)."""
    status, text = http_request("PUT", rtdb_rules_url(dry_run=True), token, raw_body=content)
    if status == 200:
        return True, "dryRun 검증 통과"
    return False, api_error_message(status, text)


def put_rtdb_rules(token: str, content: str) -> str:
    """RTDB 규칙을 실제로 저장한다(라이브 반영)."""
    status, text = http_request("PUT", rtdb_rules_url(), token, raw_body=content)
    if status != 200:
        raise RulesToolError(f"RTDB 규칙 배포 실패: {api_error_message(status, text)}")
    return text


# ── 공통 CLI ────────────────────────────────────────────────────────────────────
def build_common_parser(description: str, epilog: str) -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=description,
        epilog=epilog,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    modes = parser.add_mutually_exclusive_group(required=True)
    modes.add_argument("--get", action="store_true", help="현재 라이브 규칙을 stdout 에 그대로 출력")
    modes.add_argument("--pull", action="store_true", help="현재 라이브 규칙을 로컬 firebase/* 파일로 내려받아 저장")
    modes.add_argument("--diff", action="store_true", help="로컬 파일 vs 라이브 규칙 unified diff (차이 없으면 exit 0)")
    modes.add_argument(
        "--dry-run",
        action="store_true",
        help="배포 전 검증(로컬 구조 점검 · 라이브 diff · 원격 구문 검증) — 라이브 규칙은 바꾸지 않음",
    )
    modes.add_argument("--deploy", action="store_true", help="로컬 파일을 라이브에 배포 (--yes 확인 필요)")
    parser.add_argument("--yes", action="store_true", help="--deploy 실행 확인용 안전 가드")
    parser.add_argument(
        "--credentials",
        default=None,
        metavar="PATH",
        help="서비스 계정 JSON 경로 (없으면 GOOGLE_APPLICATION_CREDENTIALS → ~/.config/firebase/joshua-24f46-adminsdk.json)",
    )
    return parser


def _token_for(args: argparse.Namespace) -> str:
    return get_access_token(find_credentials(args.credentials))


# ── Firestore · Storage 공통 실행기 ─────────────────────────────────────────────
def run_rules_api_cli(
    *,
    label: str,
    release_name: str,
    filename: str,
    file_name: str,
    service_keyword: str,
    description: str,
    epilog: str,
) -> int:
    parser = build_common_parser(description, epilog)
    args = parser.parse_args()
    script = Path(sys.argv[0]).name
    local_label = f"firebase/{filename}"
    live_label = f"live:{release_name.split('/releases/')[-1]}"

    try:
        if args.get:
            token = _token_for(args)
            live = get_live_firebase_rules(token, release_name, file_name)
            sys.stdout.write(live["content"])
            sys.stdout.flush()
            return 0

        if args.pull:
            token = _token_for(args)
            live = get_live_firebase_rules(token, release_name, file_name)
            path = firebase_file_path(filename)
            write_utf8(path, live["content"])
            print(f"[pull] {label}: 라이브 규칙 → {local_label}")
            print(f"       release  : {release_name}")
            print(f"       ruleset  : {live['ruleset_name']}")
            print(
                f"       파일     : {format_bytes(live['content'])} · sha256 {short_sha(live['content'])} "
                f"(라이브 내용을 그대로 저장)"
            )
            return 0

        if args.diff:
            path, local_text = load_local_rules(filename)
            token = _token_for(args)
            live = get_live_firebase_rules(token, release_name, file_name)
            diff_text = unified_diff_text(local_text, live["content"], f"a/{local_label}", f"b/{live_label}")
            if not diff_text:
                print(
                    f"[diff] {local_label} == live · 차이 없음 · {format_bytes(local_text)} · "
                    f"sha256 {short_sha(local_text)}"
                )
                print(f"       release {release_name} · ruleset {live['ruleset_name']}")
                return 0
            sys.stdout.write(diff_text)
            added, removed = diff_counts(diff_text)
            print(
                f"[diff] {local_label} != live · 차이 있음 (+{added} -{removed}) — "
                f"--dry-run 으로 검증 후 --deploy --yes 로 반영"
            )
            return 1

        if args.dry_run:
            return _rules_api_dry_run(
                label=label,
                release_name=release_name,
                filename=filename,
                file_name=file_name,
                service_keyword=service_keyword,
                token=_token_for(args),
            )

        if args.deploy:
            return _rules_api_deploy(
                label=label,
                release_name=release_name,
                filename=filename,
                file_name=file_name,
                service_keyword=service_keyword,
                token=_token_for(args),
                confirmed=bool(args.yes),
                script=script,
            )

        parser.error("모드를 하나 지정하세요: --get / --pull / --diff / --dry-run / --deploy")
        return 2
    except RulesToolError as exc:
        print(f"[error] {exc}", file=sys.stderr)
        return exc.exit_code


def _rules_api_dry_run(
    *,
    label: str,
    release_name: str,
    filename: str,
    file_name: str,
    service_keyword: str,
    token: str,
) -> int:
    local_label = f"firebase/{filename}"
    print(f"[dry-run] {label} 보안 규칙 배포 전 검증 — 라이브 규칙은 변경하지 않습니다")
    print(f"  release : {release_name}")
    path, local_text = load_local_rules(filename)
    print(f"  로컬    : {local_label} ({format_bytes(local_text)} · sha256 {short_sha(local_text)})")

    problems = check_rules_source_local(local_text, service_keyword)
    if problems:
        for problem in problems:
            print(f"[1/4] 로컬 구조 점검 ................ FAIL — {problem}")
        print("[dry-run] FAIL — 로컬 규칙 파일을 고친 뒤 다시 실행하세요.")
        return 1
    print(f"[1/4] 로컬 구조 점검 ................ PASS (rules_version · {service_keyword} · 중괄호 균형)")

    live = get_live_firebase_rules(token, release_name, file_name)
    print(f"[2/4] 라이브 조회 ................... PASS (ruleset {live['ruleset_name']})")

    diff_text = unified_diff_text(local_text, live["content"], f"a/{local_label}", f"b/live:{file_name}")
    if not diff_text:
        print("[3/4] 로컬 vs 라이브 diff ........... PASS (차이 없음)")
    else:
        added, removed = diff_counts(diff_text)
        print(f"[3/4] 로컬 vs 라이브 diff ........... WARN (차이 +{added} -{removed} — --deploy 시 반영 예정)")
        print("  ── diff (로컬 → 라이브) ──")
        for line in diff_text.rstrip("\n").splitlines():
            print(f"  {line}")
        print("  ── diff 끝 ──")

    result = test_source_remote(token, live["file_name"] or file_name, local_text)
    if not result["supported"] and result["code"] == 403:
        print(
            "[4/4] 원격 구문 검증(projects.test) .. SKIP "
            f"({result['message']} — 로컬 구조 점검으로 대체)"
        )
    elif result["supported"]:
        if result["errors"]:
            print(f"[4/4] 원격 구문 검증(projects.test) .. FAIL ({len(result['errors'])}개 오류)")
            for issue in result["issues"]:
                position = issue.get("sourcePosition", {}) or {}
                where = f" line {position.get('line', '?')}" if position else ""
                print(f"        - [{issue.get('severity', '?')}]{where} {issue.get('description', '')}")
            print("[dry-run] FAIL — 원격 구문 검증에서 오류가 발견되었습니다.")
            return 1
        print(
            f"[4/4] 원격 구문 검증(projects.test) .. PASS "
            f"(오류 0 · 경고 {len(result['issues']) - len(result['errors'])})"
        )
    else:
        print(f"[4/4] 원격 구문 검증(projects.test) .. SKIP ({result['message']})")

    print("[dry-run] PASS — 배포 전 검증을 통과했습니다. 라이브 규칙은 변경하지 않았습니다.")
    return 0


def _rules_api_deploy(
    *,
    label: str,
    release_name: str,
    filename: str,
    file_name: str,
    service_keyword: str,
    token: str,
    confirmed: bool,
    script: str,
) -> int:
    local_label = f"firebase/{filename}"
    print(f"[deploy] {label} 보안 규칙 배포 — release {release_name}")
    path, local_text = load_local_rules(filename)
    print(f"  로컬    : {local_label} ({format_bytes(local_text)} · sha256 {short_sha(local_text)})")

    problems = check_rules_source_local(local_text, service_keyword)
    if problems:
        for problem in problems:
            print(f"[1/4] 로컬 구조 점검 ................ FAIL — {problem}")
        print("[deploy] FAIL — 로컬 규칙 파일을 고친 뒤 다시 실행하세요.")
        return 1
    print(f"[1/4] 로컬 구조 점검 ................ PASS (rules_version · {service_keyword} · 중괄호 균형)")

    live = get_live_firebase_rules(token, release_name, file_name)
    print(f"[2/4] 라이브 조회 ................... PASS (ruleset {live['ruleset_name']})")

    diff_text = unified_diff_text(local_text, live["content"], f"a/{local_label}", f"b/live:{file_name}")
    if not diff_text:
        print("[3/4] 로컬 vs 라이브 diff ........... PASS (차이 없음)")
        print("[deploy] 로컬 파일이 라이브와 동일 — 새 ruleset을 만들지 않고 종료했습니다.")
        return 0
    added, removed = diff_counts(diff_text)
    print(f"[3/4] 로컬 vs 라이브 diff ........... PASS (차이 +{added} -{removed})")
    for line in diff_text.rstrip("\n").splitlines():
        print(f"  {line}")

    if not confirmed:
        print("[deploy] --yes 안전 가드 — 라이브에 반영하지 않았습니다.")
        print(f"  먼저 검증: python3 scripts/{script} --dry-run")
        print(f"  배포 실행: python3 scripts/{script} --deploy --yes")
        return 2

    new_ruleset = create_ruleset(token, live["file_name"] or file_name, local_text)
    new_ruleset_name = str(new_ruleset.get("name", ""))
    print(f"[4/4] 새 ruleset 생성 ............... PASS ({new_ruleset_name})")

    updated = update_release(token, release_name, new_ruleset_name)
    print(f"      release 반영 ................... PASS (updateTime {updated.get('updateTime', '?')})")

    # 반영 확인: release 가 새 ruleset을 가리키고, 그 ruleset 내용이 로컬 파일과 같은지 다시 읽어 확인
    verify_release = get_release(token, release_name)
    verify_ruleset = get_ruleset(token, str(verify_release.get("rulesetName", "")))
    _, verify_content = extract_source_file(verify_ruleset, file_name)
    same_ruleset = verify_release.get("rulesetName") == new_ruleset_name
    same_content = verify_content == local_text
    if same_ruleset and same_content:
        print(
            f"[verify] release → 새 ruleset ✓ · 내용 == 로컬 파일 ✓ "
            f"(sha256 {short_sha(verify_content)}) PASS"
        )
        print(f"[deploy] 완료 — {label} 보안 규칙이 라이브에 반영되었습니다.")
        return 0
    print(
        f"[verify] FAIL — release 일치 {same_ruleset} / 내용 일치 {same_content} "
        f"(라이브 sha256 {short_sha(verify_content)})"
    )
    return 1


# ── RTDB 실행기 ─────────────────────────────────────────────────────────────────
def run_rtdb_cli(*, filename: str, description: str, epilog: str) -> int:
    parser = build_common_parser(description, epilog)
    args = parser.parse_args()
    script = Path(sys.argv[0]).name
    local_label = f"firebase/{filename}"
    live_label = RTDB_LIVE_LABEL
    target = f"{RTDB_BASE_URL}/.settings/rules.json"

    try:
        if args.get:
            token = _token_for(args)
            content = get_rtdb_rules(token)
            sys.stdout.write(content)
            sys.stdout.flush()
            return 0

        if args.pull:
            token = _token_for(args)
            content = get_rtdb_rules(token)
            path = firebase_file_path(filename)
            write_utf8(path, content)
            print(f"[pull] RTDB: 라이브 규칙 → {local_label}")
            print(f"       대상     : {target}")
            print(
                f"       파일     : {format_bytes(content)} · sha256 {short_sha(content)} "
                f"(라이브 내용을 그대로 저장)"
            )
            return 0

        if args.diff:
            path, local_text = load_local_rules(filename)
            token = _token_for(args)
            live_text = get_rtdb_rules(token)
            diff_text = unified_diff_text(local_text, live_text, f"a/{local_label}", f"b/{live_label}")
            if not diff_text:
                print(
                    f"[diff] {local_label} == live · 차이 없음 · {format_bytes(local_text)} · "
                    f"sha256 {short_sha(local_text)}"
                )
                print(f"       대상 {target}")
                return 0
            sys.stdout.write(diff_text)
            added, removed = diff_counts(diff_text)
            print(
                f"[diff] {local_label} != live · 차이 있음 (+{added} -{removed}) — "
                f"--dry-run 으로 검증 후 --deploy --yes 로 반영"
            )
            return 1

        if args.dry_run:
            return _rtdb_dry_run(filename=filename, token=_token_for(args))

        if args.deploy:
            return _rtdb_deploy(filename=filename, token=_token_for(args), confirmed=bool(args.yes), script=script)

        parser.error("모드를 하나 지정하세요: --get / --pull / --diff / --dry-run / --deploy")
        return 2
    except RulesToolError as exc:
        print(f"[error] {exc}", file=sys.stderr)
        return exc.exit_code


def _rtdb_dry_run(*, filename: str, token: str) -> int:
    local_label = f"firebase/{filename}"
    print("[dry-run] RTDB 보안 규칙 배포 전 검증 — 라이브 규칙은 변경하지 않습니다")
    print(f"  대상    : {RTDB_BASE_URL}/.settings/rules.json")
    path, local_text = load_local_rules(filename)
    print(f"  로컬    : {local_label} ({format_bytes(local_text)} · sha256 {short_sha(local_text)})")

    problems = check_rtdb_rules_local(local_text)
    if problems:
        for problem in problems:
            print(f"[1/4] 로컬 JSON 점검 ................ FAIL — {problem}")
        print("[dry-run] FAIL — 로컬 규칙 파일을 고친 뒤 다시 실행하세요.")
        return 1
    print('[1/4] 로컬 JSON 점검 ................ PASS ("rules" 객체 · 주석 허용 파싱)')

    live_text = get_rtdb_rules(token)
    print("[2/4] 라이브 조회 ................... PASS (GET .settings/rules.json)")

    diff_text = unified_diff_text(local_text, live_text, f"a/{local_label}", f"b/{RTDB_LIVE_LABEL}")
    if not diff_text:
        print("[3/4] 로컬 vs 라이브 diff ........... PASS (차이 없음)")
    else:
        added, removed = diff_counts(diff_text)
        print(f"[3/4] 로컬 vs 라이브 diff ........... WARN (차이 +{added} -{removed} — --deploy 시 반영 예정)")
        print("  ── diff (로컬 → 라이브) ──")
        for line in diff_text.rstrip("\n").splitlines():
            print(f"  {line}")
        print("  ── diff 끝 ──")

    ok, message = dry_run_rtdb_rules(token, local_text)
    if ok:
        print("[4/4] 원격 구문 검증(PUT ?dryRun=true) PASS — 저장하지 않음")
        print("[dry-run] PASS — 배포 전 검증을 통과했습니다. 라이브 규칙은 변경하지 않았습니다.")
        return 0
    print(f"[4/4] 원격 구문 검증(PUT ?dryRun=true) FAIL — {message}")
    print("[dry-run] FAIL — RTDB 규칙 구문 오류를 고친 뒤 다시 실행하세요.")
    return 1


def _rtdb_deploy(*, filename: str, token: str, confirmed: bool, script: str) -> int:
    local_label = f"firebase/{filename}"
    print("[deploy] RTDB 보안 규칙 배포 — .settings/rules.json")
    path, local_text = load_local_rules(filename)
    print(f"  로컬    : {local_label} ({format_bytes(local_text)} · sha256 {short_sha(local_text)})")

    problems = check_rtdb_rules_local(local_text)
    if problems:
        for problem in problems:
            print(f"[1/5] 로컬 JSON 점검 ................ FAIL — {problem}")
        print("[deploy] FAIL — 로컬 규칙 파일을 고친 뒤 다시 실행하세요.")
        return 1
    print('[1/5] 로컬 JSON 점검 ................ PASS ("rules" 객체 · 주석 허용 파싱)')

    live_text = get_rtdb_rules(token)
    print("[2/5] 라이브 조회 ................... PASS (GET .settings/rules.json)")

    diff_text = unified_diff_text(local_text, live_text, f"a/{local_label}", f"b/{RTDB_LIVE_LABEL}")
    if not diff_text:
        print("[3/5] 로컬 vs 라이브 diff ........... PASS (차이 없음)")
        print("[deploy] 로컬 파일이 라이브와 동일 — RTDB 규칙을 다시 쓰지 않고 종료했습니다.")
        return 0
    added, removed = diff_counts(diff_text)
    print(f"[3/5] 로컬 vs 라이브 diff ........... PASS (차이 +{added} -{removed})")
    for line in diff_text.rstrip("\n").splitlines():
        print(f"  {line}")

    if not confirmed:
        print("[deploy] --yes 안전 가드 — 라이브에 반영하지 않았습니다.")
        print(f"  먼저 검증: python3 scripts/{script} --dry-run")
        print(f"  배포 실행: python3 scripts/{script} --deploy --yes")
        return 2

    ok, message = dry_run_rtdb_rules(token, local_text)
    if not ok:
        print(f"[4/5] 원격 구문 검증(PUT ?dryRun=true) FAIL — {message}")
        print("[deploy] FAIL — 라이브에 반영하지 않았습니다.")
        return 1
    print("[4/5] 원격 구문 검증(PUT ?dryRun=true) PASS")
    put_rtdb_rules(token, local_text)
    print("[5/5] PUT .settings/rules.json ...... PASS (라이브 반영)")

    verify_text = get_rtdb_rules(token)
    if verify_text == local_text:
        print(f"[verify] 라이브 == 로컬 파일 ✓ (sha256 {short_sha(verify_text)}) PASS")
        print("[deploy] 완료 — RTDB 보안 규칙이 라이브에 반영되었습니다.")
        return 0
    try:
        same_semantics = parse_rtdb_rules_json(verify_text) == parse_rtdb_rules_json(local_text)
    except json.JSONDecodeError:
        same_semantics = False
    if same_semantics:
        print(
            "[verify] 라이브 == 로컬 규칙(의미 동일 · 서식은 서버가 정규화) ✓ "
            f"(sha256 {short_sha(verify_text)}) PASS"
        )
        print("[deploy] 완료 — RTDB 보안 규칙이 라이브에 반영되었습니다.")
        return 0
    print(f"[verify] FAIL — 라이브 내용이 로컬 파일과 다릅니다(라이브 sha256 {short_sha(verify_text)})")
    return 1
