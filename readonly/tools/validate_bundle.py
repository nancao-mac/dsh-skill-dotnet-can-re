"""Validate the read-only bundle manifest, patch, locale files, skill and icon."""

from __future__ import annotations

import json
import re
from pathlib import Path

try:
    import yaml
except ModuleNotFoundError:  # the bundled runtime has no PyYAML
    yaml = None

BUNDLE = Path(__file__).resolve().parents[1]
NAME = "dsh-skill-dotnet-can-readonly"


class Loader(yaml.SafeLoader if yaml is not None else object):
    """SafeLoader that tolerates the Loader's `!!js` tag."""


if yaml is not None:
    Loader.add_multi_constructor("tag:yaml.org,2002:js", lambda _l, _suffix, node: "<js>")


def read_patch(path: Path) -> list[dict]:
    """Parse the patch, or read the one-row insert with a minimal parser when PyYAML is absent."""
    text = path.read_text(encoding="utf-8")
    if yaml is not None:
        return yaml.load(text, Loader=Loader)
    print("note: PyYAML unavailable, using the built-in minimal patch reader")
    row = {}
    for key in ("id", "name"):
        match = re.search(rf"^\s*(?:-\s+)?{key}:\s*'?([^'\n]+?)'?\s*$", text, re.MULTILINE)
        if match is not None:
            row[key] = match.group(1)
    return [{"insert": [row]}]


def main() -> int:
    problems: list[str] = []

    for name in ("package.json", "locale/en.json", "locale/zh.json"):
        json.loads((BUNDLE / name).read_text(encoding="utf-8"))
        print(f"json ok: {name}")

    manifest = json.loads((BUNDLE / "package.json").read_text(encoding="utf-8"))
    print("manifest name:", manifest["name"], manifest["version"])
    if manifest["name"] != NAME:
        problems.append(f"package name is {manifest['name']!r}, expected {NAME!r}")
    if manifest.get("private") is not False:
        problems.append("private must be false for a published package")
    if manifest.get("engines", {}).get("dsh") is None:
        problems.append("engines.dsh is missing")

    print("patch:", manifest["dsh"]["bundle"]["patch"])
    for export in ("./locale/*.json", "./icon", "./client"):
        print("export", export, "->", manifest["exports"][export])

    client = manifest["dsh"]["client"]
    print("client platform:", client["platform"], "| immediately:", client.get("immediately"))
    print("client inject:", client.get("inject"))
    client_entry = BUNDLE / manifest["exports"]["./client"]
    print("client entry exists:", client_entry.is_file(),
          "bytes:", client_entry.stat().st_size if client_entry.is_file() else 0)
    source = client_entry.read_text(encoding="utf-8") if client_entry.is_file() else ""
    print("client loader id:", "matches package" if "'" + manifest["name"] + "'" in source else "MISMATCH")
    if "'" + manifest["name"] + "'" not in source:
        problems.append("client.js loader id does not match the package name")

    patch = read_patch(BUNDLE / manifest["dsh"]["bundle"]["patch"])
    row = patch[0]["insert"][0]
    print("row id:", row["id"])
    print("row name:", row["name"])
    if row["name"] != manifest["name"]:
        problems.append("patch row name does not match the package name")
    print("row config keys:", sorted(row.get("config", {})))

    for language in ("zh", "en"):
        locale = json.loads((BUNDLE / f"locale/{language}.json").read_text(encoding="utf-8"))
        meta = locale["meta"]
        title, description = meta.get("title"), meta.get("description")
        print(f"locale {language}: title={title!r} description_chars={len(description or '')}")
        if not title or not description:
            problems.append(f"locale/{language}.json is missing meta.title or meta.description")
        detail = meta.get("detail")
        if detail is None:
            print(f"locale {language}: no meta.detail, README is the detail document")
        else:
            target = BUNDLE / detail
            print(f"locale {language}: detail {detail} exists: {target.is_file()}")
            if not target.is_file():
                problems.append(f"locale/{language}.json declares a missing detail document")

    skill_dir = BUNDLE / "skills" / "dotnet-can-readonly"
    skill_file = skill_dir / "SKILL.md"
    print("skill:", skill_file.is_file(), "bytes:", skill_file.stat().st_size if skill_file.is_file() else 0)
    if not skill_file.is_file():
        problems.append("skills/dotnet-can-readonly/SKILL.md is missing")
    else:
        text = skill_file.read_text(encoding="utf-8")
        head = re.match(r"^---\r?\n([\s\S]*?)\r?\n---\r?\n", text)
        if head is None:
            problems.append("SKILL.md has no frontmatter block")
        else:
            fields = dict(
                (m.group(1), m.group(2))
                for m in re.finditer(r"^([A-Za-z0-9_-]+):[ \t]*(.+)$", head.group(1), re.MULTILINE)
            )
            print("skill frontmatter:", sorted(fields))
            if fields.get("name") != "dotnet-can-readonly":
                problems.append(f"SKILL.md name is {fields.get('name')!r}")
            if not fields.get("description"):
                problems.append("SKILL.md has no description")
        for reference in re.findall(r"`(references/[A-Za-z0-9._-]+\.md)`", text):
            target = skill_dir / reference
            print("reference:", reference, "exists:", target.is_file())
            if not target.is_file():
                problems.append(f"SKILL.md references a missing file: {reference}")

    icon = BUNDLE / "icon.svg"
    icon_text = icon.read_text(encoding="utf-8")
    print("icon:", icon.name, icon.stat().st_size, "bytes, svg:", icon_text.lstrip().startswith("<svg"))

    for item in manifest["files"]:
        hits = sorted(BUNDLE.glob(item))
        print(f"files {item:<20} {'ok' if hits else 'MISSING'}")
        if not hits:
            problems.append(f"files entry matches nothing: {item}")

    print()
    if problems:
        print("FAILED:")
        for problem in problems:
            print(" -", problem)
        return 1
    print("result: ok")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
