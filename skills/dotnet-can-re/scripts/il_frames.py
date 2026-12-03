"""Reconstruct the CAN frames an IL listing builds element by element.

The OEM tool fills ``TPCANMsg.DATA`` like this:

    ldarg.0
    ldflda       Form1::ManualSendMsg
    ldfld        TPCANMsg::DATA
    ldc.i4.0              ; index
    ldc.i4.s     0x11     ; value
    stelem.i1

Replaying those stores per method recovers every frame the tool can send — which
is how the undocumented 0x77A read/write protocol was reconstructed.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

LINE = re.compile(r"^\s+IL_([0-9A-F]{4}):\s+(\S+)\s*(.*)$")
INT_OPS = {
    "ldc.i4.m1": -1,
    "ldc.i4.0": 0,
    "ldc.i4.1": 1,
    "ldc.i4.2": 2,
    "ldc.i4.3": 3,
    "ldc.i4.4": 4,
    "ldc.i4.5": 5,
    "ldc.i4.6": 6,
    "ldc.i4.7": 7,
    "ldc.i4.8": 8,
}


def int_value(opcode: str, operand: str) -> int | None:
    """Return the integer pushed by an ldc.i4 variant, whatever its notation."""
    if opcode in INT_OPS:
        return INT_OPS[opcode]
    if opcode not in ("ldc.i4", "ldc.i4.s"):
        return None
    text = operand.strip()
    # The dumper prints "0x11 (17)" for small values and "-1 (0xFFFFFFFF...)".
    paren = re.search(r"\((-?\d+)\)", text)
    if paren:
        return int(paren.group(1))
    token = text.split()[0] if text else ""
    try:
        return int(token, 0)
    except ValueError:
        return None


def main() -> int:
    path = Path(sys.argv[1])
    method = ""
    want = False            # inside a `... DATA` access
    index: int | None = None
    value: int | None = None
    frames: dict[str, list[dict[int, int]]] = {}
    current: dict[int, int] = {}

    def flush() -> None:
        nonlocal current
        if current:
            frames.setdefault(method, []).append(current)
            current = {}

    for raw in path.read_text(encoding="utf-8", errors="replace").splitlines():
        if raw.startswith("### "):
            flush()
            method = raw[4:].strip()
            want, index, value = False, None, None
            continue
        match = LINE.match(raw)
        if not match:
            continue
        opcode, operand = match.group(2), match.group(3)

        if opcode in ("ldfld", "ldflda") and "TPCANMsg::DATA" in operand:
            want, index, value = True, None, None
            continue
        if not want:
            continue

        number = int_value(opcode, operand)
        if number is not None:
            if index is None:
                index = number
            elif value is None:
                value = number
            continue
        if opcode == "stelem.i1" and index is not None and value is not None:
            if index == 0:
                flush()
            current[index] = value & 0xFF
            want, index, value = False, None, None
            continue
        if opcode in ("ret", "call", "callvirt", "nop"):
            want, index, value = False, None, None
    flush()

    for name, built in frames.items():
        print(f"\n=== {name}")
        for frame in built:
            size = max(frame) + 1
            text = " ".join(f"{frame.get(i, 0):02X}" for i in range(size))
            print(f"    [{size}]  {text}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
