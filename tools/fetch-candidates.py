"""Download candidate photographs and lay them out as a contact sheet for review.

Usage:
    python tools/fetch-candidates.py
"""

from __future__ import annotations

import sys
import urllib.request
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / ".tmp" / "candidates"
SHEET = ROOT / ".tmp" / "candidates-sheet.png"

# id -> label. The label says what the slot needs, so a good match is obvious.
CANDIDATES = {
    "house-a": "1564013799919-ab600027ffc6",
    "house-b": "1518780664697-55e3ad937233",
    "house-c": "1568605114967-8130f3a36994",
    "house-d": "1523217582562-09d0def993a6",
    "house-e": "1449844908441-8829872d2607",
    "house-f": "1583608205776-bfd35f0d9f83",
    "house-g": "1605146769289-440113cc3d00",
    "house-h": "1576941089067-2de3c901e126",
    "land-a": "1500382017468-9049fed747ef",
    "land-b": "1466692476868-aef1dfb1e735",
    "land-c": "1416879595882-3373a0480b5b",
    "land-d": "1625246333195-78d9c38ad449",
    "land-e": "1464822759023-fed622ff2c3b",
    "land-f": "1470071459604-3b5ec3a7fe05",
    "ind-a": "1586528116311-ad8dd3c8310d",
    "ind-b": "1565793298595-6a879b1d9492",
    "ind-c": "1601598851547-4302969d4e2b",
    "ind-d": "1486406146926-c627a92ad1ab",
    "ind-e": "1497366811353-6870744d04b2",
    "ind-f": "1554774853-aae0a22c8aa4",
    "apt-a": "1502672260266-1c1ef2d93688",
    "apt-b": "1493809842364-78817add7ffb",
    "apt-c": "1522708323590-d24dbb6b0267",
    "apt-d": "1560448204-e02f11c3d0e2",
    "apt-e": "1600607687939-ce8a6c25118c",
    "apt-f": "1600210492486-724fe5c67fb0",
}


def fetch(name: str, photo_id: str, width: int = 900, height: int = 600) -> bool:
    target = OUT / f"{name}.jpg"
    url = (
        f"https://images.unsplash.com/photo-{photo_id}"
        f"?w={width}&h={height}&fit=crop&crop=entropy&q=72&fm=jpg&auto=format"
    )

    for attempt in range(3):
        try:
            with urllib.request.urlopen(url, timeout=60) as response:
                target.write_bytes(response.read())
            return True
        except Exception:
            continue

    return False


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)

    ok: list[str] = []
    for name, photo_id in CANDIDATES.items():
        if fetch(name, photo_id):
            ok.append(name)
        else:
            print(f"FAILED {name}")

    cols, tw, th = 4, 320, 220
    rows = (len(ok) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * tw, rows * th), "white")

    for index, name in enumerate(ok):
        with Image.open(OUT / f"{name}.jpg") as image:
            tile = image.convert("RGB").resize((tw, th), Image.LANCZOS)
        sheet.paste(tile, ((index % cols) * tw, (index // cols) * th))

    sheet.save(SHEET)
    print(f"downloaded {len(ok)}/{len(CANDIDATES)}")
    print("saved:", SHEET)
    print("order:", ", ".join(ok))
    return 0


if __name__ == "__main__":
    sys.exit(main())
