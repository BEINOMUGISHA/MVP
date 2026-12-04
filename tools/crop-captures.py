#!/usr/bin/env python3
"""
Crop the raw captures to their exact viewport size.

The capture wrapper renders the app inside an iframe of an exact width, so
the raw PNG is larger than the viewport. This trims the border back off.

Usage: python tools/crop-captures.py
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SHOTS = ROOT / "docs" / "screenshots"
MANIFEST = ROOT / ".tmp" / "capture-manifest.json"


def main() -> int:
    if not MANIFEST.exists():
        print("no capture manifest — nothing to crop")
        return 0

    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    failures = []

    for entry in manifest:
        path = SHOTS / f"{entry['name']}.png"
        if not path.exists():
            failures.append(f"{entry['name']}.png missing")
            continue

        width, height = entry["width"], entry["height"]

        with Image.open(path) as image:
            image = image.convert("RGB")
            if image.size == (width, height):
                continue
            if image.size[0] < width or image.size[1] < height:
                failures.append(
                    f"{entry['name']}.png too small: {image.size} < {(width, height)}"
                )
                continue
            cropped = image.crop((0, 0, width, height))
            cropped.save(path, "PNG")
            print(f"cropped {entry['name']}.png  {image.size} -> {cropped.size}")

    if failures:
        for failure in failures:
            print(f"FAIL {failure}")
        return 1

    print("--- all captures cropped ---")
    return 0


if __name__ == "__main__":
    sys.exit(main())
