"""Re-check that the read-only package carries no write or factory-mode capability.

Runtime surface = what a user gets when the bundle is installed: index.js,
client.js, cordis.patch.yml, package.json, icon.svg, locale/ and skills/.
Docs that discuss the split are scanned separately and only reported, because a
boundary statement legitimately names what is *not* included.

Rules
  HARD  frame bytes / service codes that only exist for write or factory traffic:
        never allowed anywhere on the runtime surface.
  SOFT  boundary words (写入 / 工厂模式 / 安全访问 …): allowed only as an exclusion,
        i.e. the same line says 不在 / 不含 / 不提供 …, or the line sits under a
        heading that declares the boundary (不做什么 / 边界 / 范围).

Exit code 1 when a rule fails.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

BUNDLE = Path(__file__).resolve().parents[1]

RUNTIME_FILES = ["index.js", "client.js", "cordis.patch.yml", "package.json", "icon.svg"]
RUNTIME_DIRS = ["locale", "skills"]
DOC_DIRS = ["docs"]

HARD = {
    "factory enter frame": r"AA\s+BB\s+CC\s+DD",
    "factory exit frame": r"11\s+00\s+FF\s+EE",
    "private write service": r"0x[Aa]1\b",
    "private write frame": r"11\s+A1\b",
}

SOFT = r"写入|写参数|写帧|写后回读|写重试|工厂模式|安全访问|解锁"
EXCLUSION = (
    r"不在|不含|不做|不提供|不发送|不涉及|不进入|未包含|移除|超出|拆分|仅|只读|禁止|跳过|"
    r"\bNo\b|not part|out of scope|excludes|without"
)
BOUNDARY_HEADING = r"不做什么|不做|边界|范围|scope|not included|out of scope"

SKIP_SUFFIX = {".pyc"}


def collect(roots: list[str]) -> list[Path]:
    out: list[Path] = []
    for root in roots:
        path = BUNDLE / root
        if path.is_file():
            out.append(path)
        elif path.is_dir():
            out.extend(p for p in sorted(path.rglob("*")) if p.is_file() and p.suffix not in SKIP_SUFFIX)
    return out


def scan(paths: list[Path], pattern: str) -> list[tuple[Path, int, str]]:
    hits: list[tuple[Path, int, str]] = []
    for path in paths:
        try:
            text = path.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            continue
        heading = ""
        for line_no, line in enumerate(text.splitlines(), start=1):
            if path.suffix in {".md", ".markdown"}:
                match = re.match(r"^\s{0,3}(#{1,6})\s+(.*)$", line)
                if match is not None:
                    heading = match.group(2)
            if re.search(pattern, line):
                hits.append((path, line_no, line.strip()))
                if heading:
                    hits[-1] = (path, line_no, line.strip() + f"  [heading: {heading}]")
    return hits


def main() -> int:
    runtime = collect(RUNTIME_FILES + RUNTIME_DIRS)
    docs = collect(DOC_DIRS)
    failures = 0

    print(f"runtime surface: {len(runtime)} files")
    for path in runtime:
        print("  ", path.relative_to(BUNDLE).as_posix())
    print()

    print("HARD - frame bytes / write service codes on the runtime surface:")
    hard = []
    for label, pattern in HARD.items():
        for path, line_no, line in scan(runtime, pattern):
            hard.append((path, line_no, label, line))
    if hard:
        failures += len(hard)
        for path, line_no, label, line in hard:
            print(f"  FAIL {path.relative_to(BUNDLE).as_posix()}:{line_no} [{label}] {line}")
    else:
        print("  none")
    print()

    print("SOFT - boundary words on the runtime surface (must read as an exclusion):")
    soft = scan(runtime, SOFT)
    if not soft:
        print("  none")
    for path, line_no, line in soft:
        allowed = re.search(EXCLUSION, line) is not None or re.search(
            BOUNDARY_HEADING, line, re.IGNORECASE
        ) is not None
        print(f"  {'ok  ' if allowed else 'FAIL'} {path.relative_to(BUNDLE).as_posix()}:{line_no} {line}")
        if not allowed:
            failures += 1
    print()

    print("DOCS - narrative mentions (expected; the split is described here):")
    doc_mentions = scan(docs, HARD["factory enter frame"] + "|" + HARD["factory exit frame"] + "|" + HARD["private write service"])
    if not doc_mentions:
        print("  no frame bytes or write service codes mentioned")
    for path, line_no, line in doc_mentions:
        print(f"  note {path.relative_to(BUNDLE).as_posix()}:{line_no} {line}")
    print()

    print(f"result: {'FAILED (' + str(failures) + ' problem(s))' if failures else 'ok'}")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
