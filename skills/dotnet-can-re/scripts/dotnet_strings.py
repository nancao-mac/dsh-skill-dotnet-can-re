"""Parse a .NET assembly and dump its metadata streams and string heaps.

Thin front-end over :mod:`dotnet_us_strings`: it lists the metadata streams, then
prints the ``#Strings`` (identifiers) and ``#US`` (string literals) heaps.  String
literals are where a tool's commands, labels and prompts live, so this is the
fastest first look at an OEM utility.

Usage::

    python tools/dotnet_strings.py VendorTool.exe strings.txt
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from dotnet_us_strings import read_streams, user_strings  # noqa: E402


def main() -> int:
    source = Path(sys.argv[1])
    target = Path(sys.argv[2]) if len(sys.argv) > 2 else Path("dotnet_strings.txt")
    data = source.read_bytes()

    streams = read_streams(data)
    for name, (offset, size) in streams.items():
        print(f"  stream {name:<10} off=0x{offset:X} size=0x{size:X}")

    strings_offset, strings_size = streams.get("#Strings", (0, 0))
    identifiers: list[str] = []
    if strings_size:
        blob = data[strings_offset : strings_offset + strings_size]
        for chunk in blob.split(b"\0"):
            if not chunk:
                continue
            try:
                identifiers.append(chunk.decode("utf-8"))
            except UnicodeDecodeError:
                continue

    us_offset, us_size = streams.get("#US", (0, 0))
    literals = user_strings(data, us_offset, us_size) if us_size else []
    print(f"#Strings: {len(identifiers)} identifiers")
    print(f"#US: {len(literals)} string literals")

    with target.open("w", encoding="utf-8") as handle:
        handle.write("=== USER STRING LITERALS (#US) ===\n")
        for item in literals:
            handle.write(repr(item) + "\n")
        handle.write("\n=== IDENTIFIERS (#Strings) ===\n")
        for item in sorted(set(identifiers)):
            handle.write(item + "\n")
    print(f"wrote {target}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
