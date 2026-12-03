"""Validate the bundle manifest, patch, locale files and icon before install."""

from __future__ import annotations

import json
import re
from pathlib import Path

try:
    import yaml
except ModuleNotFoundError:  # the bundled runtime has no PyYAML
    yaml = None

BUNDLE = Path(__file__).resolve().parents[1]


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
    for name in ("package.json", "locale/en.json", "locale/zh.json"):
        json.loads((BUNDLE / name).read_text(encoding="utf-8"))
        print(f"json ok: {name}")

    manifest = json.loads((BUNDLE / "package.json").read_text(encoding="utf-8"))
    print("manifest name:", manifest["name"], manifest["version"])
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

    patch = read_patch(BUNDLE / manifest["dsh"]["bundle"]["patch"])
    row = patch[0]["insert"][0]
    print("row id:", row["id"])
    print("row name:", row["name"])
    print("row config keys:", sorted(row.get("config", {})))
    for key, value in row.get("config", {}).items():
        print(f"  config.{key} = {value!r}")

    locale = json.loads((BUNDLE / "locale/zh.json").read_text(encoding="utf-8"))
    detail = BUNDLE / locale["meta"]["detail"]
    print("detail:", detail.name, "exists:", detail.is_file(),
          "bytes:", detail.stat().st_size if detail.is_file() else 0)

    icon = BUNDLE / "icon.svg"
    text = icon.read_text(encoding="utf-8")
    print("icon:", icon.name, icon.stat().st_size, "bytes, svg:", text.lstrip().startswith("<svg"))

    for item in manifest["files"]:
        hits = sorted(BUNDLE.glob(item)) if "*" not in item else sorted(BUNDLE.glob(item))
        marker = "ok" if hits else "MISSING"
        print(f"files {item:<20} {marker}")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
