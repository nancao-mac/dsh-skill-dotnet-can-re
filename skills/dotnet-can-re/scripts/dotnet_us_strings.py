"""Dump the .NET user-string (#US) heap of a PE assembly.

Kept deliberately small: it only reads the PE/CLI/metadata headers it needs and
walks the #US heap, printing every string literal.  OEM utilities keep their
protocol commands and prompts in this heap, so it is the quickest way to see what
an undocumented tool actually sends.
"""

from __future__ import annotations

import struct
import sys
from pathlib import Path


def read_streams(data: bytes) -> dict[str, tuple[int, int]]:
    pe = struct.unpack_from("<I", data, 0x3C)[0]
    coff = pe + 4
    _machine, sections, _ts, _sym, _nsym, opt_size, _chars = struct.unpack_from(
        "<HHIIIHH", data, coff
    )
    opt = coff + 20
    sect = opt + opt_size
    layout = []
    for index in range(sections):
        base = sect + index * 40
        vsize, vaddr, raw_size, raw_ptr = struct.unpack_from("<IIII", data, base + 8)
        layout.append((vaddr, vsize, raw_ptr, raw_size))

    def to_offset(rva: int) -> int:
        for vaddr, vsize, raw_ptr, raw_size in layout:
            if vaddr <= rva < vaddr + max(vsize, raw_size):
                return raw_ptr + (rva - vaddr)
        raise SystemExit(f"RVA 0x{rva:X} not inside any section")

    dir_off = opt + (112 if struct.unpack_from("<H", data, opt)[0] == 0x20B else 96)
    cli_rva = struct.unpack_from("<I", data, dir_off + 14 * 8)[0]
    if cli_rva == 0:
        raise SystemExit("not a .NET assembly (no CLR header)")
    meta_rva, _meta_size = struct.unpack_from("<II", data, to_offset(cli_rva) + 8)
    meta = to_offset(meta_rva)
    if data[meta : meta + 4] != b"BSJB":
        raise SystemExit("bad metadata signature")
    ver_len = struct.unpack_from("<I", data, meta + 12)[0]
    pos = meta + 16 + ver_len + 2
    count = struct.unpack_from("<H", data, pos)[0]
    pos += 2
    streams: dict[str, tuple[int, int]] = {}
    for _ in range(count):
        offset, size = struct.unpack_from("<II", data, pos)
        pos += 8
        end = data.index(b"\0", pos)
        name = data[pos:end].decode("latin-1")
        pos = end + 1
        pos += (-pos) % 4
        streams[name] = (meta + offset, size)
    return streams


def user_strings(data: bytes, start: int, size: int) -> list[str]:
    blob = data[start : start + size]
    out: list[str] = []
    index = 0
    while index < len(blob):
        first = blob[index]
        if first & 0x80 == 0:
            length = first
            index += 1
        elif first & 0xC0 == 0x80:
            length = ((first & 0x3F) << 8) | blob[index + 1]
            index += 2
        else:
            length = (
                ((first & 0x1F) << 24)
                | (blob[index + 1] << 16)
                | (blob[index + 2] << 8)
                | blob[index + 3]
            )
            index += 4
        if length == 0:
            continue
        raw = blob[index : index + length]
        index += length
        if len(raw) < length:
            break
        out.append(raw.decode("utf-16-le", "replace").rstrip("\0"))
    return out


def main() -> int:
    source = Path(sys.argv[1])
    target = Path(sys.argv[2]) if len(sys.argv) > 2 else Path("dotnet_us_strings.txt")
    data = source.read_bytes()
    streams = read_streams(data)
    offset, size = streams["#US"]
    strings = user_strings(data, offset, size)
    target.write_text("\n".join(strings), encoding="utf-8")
    print(f"#US literals: {len(strings)} -> {target}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
