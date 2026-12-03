"""Decode a PCAN-View .trc capture into UDS requests/responses.

The ISO-TP layer is reassembled for every CAN id, then messages whose first byte
is a known UDS service are printed; ``--did`` highlights 0x22/0x2E traffic for
one identifier.  Useful to reverse-engineer what an OEM tool sends.

Usage::

    python tools/trc_uds_decode.py path\\to\\trace.trc
    python tools/trc_uds_decode.py trace.trc --req 0x761 --resp 0x769
    python tools/trc_uds_decode.py trace.trc --did F1CB
"""

from __future__ import annotations

import argparse
import re
from collections import defaultdict
from dataclasses import dataclass, field
from pathlib import Path

LINE = re.compile(
    r"^\s*\d+\)\s+(\d+\.\d+)\s+(\d+)\s+(Rx|Tx)\s+([0-9A-Fa-f]+)\s*-\s*(\d+)\s+"
    r"((?:[0-9A-Fa-f]{2}\s+)*[0-9A-Fa-f]{2})"
)

SERVICES = {
    0x10: "会话",
    0x11: "复位",
    0x14: "清DTC",
    0x19: "读DTC",
    0x22: "读DID",
    0x27: "安全访问",
    0x28: "通信控制",
    0x2E: "写DID",
    0x31: "例程",
    0x3E: "保活",
    0x85: "DTC设置",
}
POSITIVE = {
    0x50: "会话",
    0x51: "复位",
    0x54: "清DTC",
    0x59: "读DTC",
    0x62: "读DID",
    0x67: "安全访问",
    0x6E: "写DID",
    0x71: "例程",
    0x7E: "保活",
    0x7F: "否定响应",
}


@dataclass
class UdsMessage:
    time: float
    can_id: int
    payload: bytes

    @property
    def hex(self) -> str:
        return self.payload.hex(" ").upper()

    def service(self) -> str:
        if not self.payload:
            return "空"
        sid = self.payload[0]
        return SERVICES.get(sid) or POSITIVE.get(sid) or f"服务 {sid:02X}"


def parse_frames(path: Path) -> list[tuple[float, int, bytes]]:
    frames: list[tuple[float, int, bytes]] = []
    for raw in path.read_text(encoding="utf-8", errors="replace").splitlines():
        match = LINE.match(raw)
        if not match:
            continue
        frames.append(
            (
                float(match.group(1)),
                int(match.group(4), 16),
                bytes.fromhex(match.group(6).replace(" ", "")),
            )
        )
    return frames


def reassemble(frames: list[tuple[float, int, bytes]]) -> list[UdsMessage]:
    """ISO-TP reassembly, independent of which ids carry requests."""
    buffers: dict[int, dict] = {}
    messages: list[UdsMessage] = []
    for time, can_id, data in frames:
        if not data:
            continue
        frame_type = data[0] >> 4
        if frame_type == 0x0:
            length = data[0] & 0x0F
            messages.append(UdsMessage(time, can_id, data[1 : 1 + length]))
        elif frame_type == 0x1:
            length = ((data[0] & 0x0F) << 8) | data[1]
            if length > 0 and length <= 8192:
                buffers[can_id] = {
                    "remaining": length,
                    "buffer": bytearray(data[2:]),
                    "time": time,
                }
        elif frame_type == 0x2:
            state = buffers.get(can_id)
            if state is None:
                continue
            state["buffer"].extend(data[1:])
            if len(state["buffer"]) >= state["remaining"]:
                messages.append(
                    UdsMessage(
                        state["time"],
                        can_id,
                        bytes(state["buffer"][: state["remaining"]]),
                    )
                )
                buffers.pop(can_id, None)
    return messages


def is_uds(message: UdsMessage) -> bool:
    if not message.payload:
        return False
    sid = message.payload[0]
    return sid in SERVICES or sid in POSITIVE


def describe(message: UdsMessage, did_filter: int | None) -> str:
    payload = message.payload
    detail = ""
    if payload and payload[0] in (0x22, 0x62, 0x2E, 0x6E) and len(payload) >= 3:
        did = int.from_bytes(payload[1:3], "big")
        if payload[0] in (0x22, 0x2E) and did_filter is not None and did != did_filter:
            return ""
        detail = f"  DID {did:04X}"
        if payload[0] == 0x62 and did_filter == 0xF1CB:
            value = int.from_bytes(payload[3:][-4:], "big") if payload[3:] else 0
            detail += f" 零件号={value}"
    return f"{message.time:11.3f}  0x{message.can_id:03X}  {message.service():<6} {message.hex}{detail}"


def main() -> int:
    parser = argparse.ArgumentParser(description="Decode PCAN .trc into UDS messages")
    parser.add_argument("trace", type=Path)
    parser.add_argument("--did", default=None, help="只看某个 DID（如 F1CB）")
    args = parser.parse_args()

    did_filter = int(args.did, 16) if args.did else None
    frames = parse_frames(args.trace)
    print(f"frames: {len(frames)}")
    by_id: dict[int, int] = defaultdict(int)
    for _time, can_id, _data in frames:
        by_id[can_id] += 1
    print("ids:", ", ".join(f"0x{cid:03X}({count})" for cid, count in sorted(by_id.items())))

    messages = reassemble(frames)
    uds = [m for m in messages if is_uds(m)]
    print(f"iso-tp messages: {len(messages)}  uds: {len(uds)}")
    for message in uds:
        line = describe(message, did_filter)
        if line:
            print(line)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
