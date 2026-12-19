#!/usr/bin/env python3
"""
공통 명사형 토큰화 정규화 및 검증 유틸리티
- shared-components/NOUN_TOKENIZATION_GUIDE.md 규칙 기반
- CLI 실행: python3 validate_tokens.py [path/to/dashboard.json] [--fix]
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

FORBIDDEN_ENDINGS_KO = (
    "했습니다",
    "되었습니다",
    "됐습니다",
    "합니다",
    "입니다",
    "완료함",
    "추가함",
    "수정함",
    "배포함",
    "적용함",
    "반영함",
)

STRIP_SUFFIX_PATTERNS_KO = [
    r"(?:을|를)?\s*완료했습니다\.?$",
    r"(?:을|를)?\s*완료함\.?$",
    r"(?:을|를)?\s*진행했습니다\.?$",
    r"(?:을|를)?\s*반영했습니다\.?$",
    r"(?:을|를)?\s*적용했습니다\.?$",
    r"(?:을|를)?\s*배포했습니다\.?$",
    r"(?:을|를)?\s*추가했습니다\.?$",
    r"(?:을|를)?\s*수정했습니다\.?$",
    r"했습니다\.?$",
    r"되었습니다\.?$",
    r"됐습니다\.?$",
]


def normalize_token_text(text: str, lang: str = "ko") -> str:
    """백틱 제거, 공백 정리, 한국어 서술형 종결어미 제거 등 공통 정규화."""
    if not isinstance(text, str):
        return ""
    cleaned = text.replace("`", "").strip()
    cleaned = re.sub(r"\s+", " ", cleaned)
    cleaned = re.sub(r"\s*·\s*", " · ", cleaned)
    if lang == "ko":
        for pat in STRIP_SUFFIX_PATTERNS_KO:
            cleaned = re.sub(pat, "", cleaned).strip()
        cleaned = cleaned.rstrip(".").strip()
    return cleaned


def check_token_text(text: str, lang: str = "ko", max_len: int = 60) -> list[str]:
    """단일 토큰 문자열이 명사형·백틱·길이 규칙을 만족하는지 검사."""
    issues: list[str] = []
    if not isinstance(text, str) or not text.strip():
        issues.append("빈 문자열")
        return issues
    if "`" in text:
        issues.append("백틱(`) 포함")
    if len(text) > max_len:
        issues.append(f"길이 초과 ({len(text)} > {max_len})")
    if lang == "ko":
        stripped = text.rstrip(". ").strip()
        for ending in FORBIDDEN_ENDINGS_KO:
            if stripped.endswith(ending):
                issues.append(f"서술형 종결({ending})")
                break
    return issues


def validate_dashboard(data: dict) -> list[dict]:
    """dashboard.json 전체에서 명사형 토큰화 규칙 위반 항목 목록 반환."""
    targets = [
        ("projects", "summary", 55),
        ("learning", "title", 60),
        ("timeline", "title", 60),
        ("tasks", "title", 60),
        ("calendarEvents", "title", 60),
    ]
    findings: list[dict] = []
    for section, field, max_len in targets:
        for idx, item in enumerate(data.get(section, [])):
            val = item.get(field)
            if not isinstance(val, dict):
                continue
            item_id = item.get("id", f"{section}[{idx}]")
            for lang in ("ko", "en"):
                text = val.get(lang)
                if text is None:
                    continue
                issues = check_token_text(text, lang=lang, max_len=max_len)
                if issues:
                    findings.append(
                        {
                            "section": section,
                            "id": item_id,
                            "field": f"{field}.{lang}",
                            "text": text,
                            "issues": issues,
                            "suggested": normalize_token_text(text, lang=lang),
                        }
                    )
    for idx, item in enumerate(data.get("projects", [])):
        gp = item.get("goalProgress")
        if not isinstance(gp, dict):
            continue
        val = gp.get("label")
        if not isinstance(val, dict):
            continue
        item_id = item.get("id", f"projects[{idx}]")
        for lang in ("ko", "en"):
            text = val.get(lang)
            if text is None:
                continue
            issues = check_token_text(text, lang=lang, max_len=60)
            if issues:
                findings.append(
                    {
                        "section": "projects.goalProgress",
                        "id": item_id,
                        "field": "label",
                        "lang": lang,
                        "text": text,
                        "issues": issues,
                    }
                )
    return findings


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate noun-form tokenization in dashboard.json")
    default_path = Path(__file__).resolve().parent.parent / "data" / "dashboard.json"
    parser.add_argument(
        "json_path",
        nargs="?",
        default=str(default_path),
        help="Path to dashboard.json (기본값: 저장소 루트 기준 data/dashboard.json)",
    )
    parser.add_argument("--fix", action="store_true", help="Auto-normalize simple issues (backticks, endings)")
    args = parser.parse_args()

    path = Path(args.json_path)
    if not path.exists():
        print(f"ERROR: file not found: {path}", file=sys.stderr)
        return 2

    data = json.loads(path.read_text(encoding="utf-8"))
    findings = validate_dashboard(data)

    if args.fix and findings:
        for section, field, _ in [
            ("projects", "summary", 55),
            ("learning", "title", 60),
            ("timeline", "title", 60),
            ("tasks", "title", 60),
            ("calendarEvents", "title", 60),
        ]:
            for item in data.get(section, []):
                val = item.get(field)
                if isinstance(val, dict):
                    for lang in ("ko", "en"):
                        if isinstance(val.get(lang), str):
                            val[lang] = normalize_token_text(val[lang], lang=lang)
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        findings = validate_dashboard(data)

    if not findings:
        print(f"OK: {path} — 명사형 토큰화 규칙 위반 0건")
        return 0

    print(f"WARN: {path} — {len(findings)}건 확인 필요")
    for f in findings:
        print(f"  - [{f['section']}:{f['id']}] {f['field']}: {', '.join(f['issues'])} | {f['text']}")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
