"""Convert the sample photographs to WebP.

The photographs are served straight out of `public/`, so the format in the
repository is the format the browser downloads. A baseline JPEG of a
photograph is a third to two thirds larger than the same picture as WebP at a
quality nobody can tell apart, and these files are the heaviest thing the
public site asks for.

The originals stay in the repository's history, so this is reversible.
"""

import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "apps" / "web" / "public"

QUALITY = 78
METHOD = 6


def convert() -> int:
    sources = sorted(PUBLIC.rglob("*.jpg"))
    if not sources:
        print("No photographs found.")
        return 0

    before = 0
    after = 0

    for source in sources:
        target = source.with_suffix(".webp")
        before += source.stat().st_size
        with Image.open(source) as image:
            image.convert("RGB").save(target, "WEBP", quality=QUALITY, method=METHOD)
        after += target.stat().st_size
        print(f"  {source.name:24} {source.stat().st_size / 1024:7.0f} KB -> {target.stat().st_size / 1024:7.0f} KB")

    print(f"\n{len(sources)} photographs")
    print(f"  before {before / 1024 / 1024:.2f} MB")
    print(f"  after  {after / 1024 / 1024:.2f} MB")
    print(f"  saved  {(before - after) / 1024 / 1024:.2f} MB")

    return 0


if __name__ == "__main__":
    sys.exit(convert())
