#!/usr/bin/env python3
"""
Generate the WEB INFO-NET application artwork.

The mobile application ships with no images of its own: the store needs an
icon, an adaptive icon, a splash screen and a web favicon, and all four are
missing. Rather than commit four opaque binaries that nobody can regenerate,
this script draws them from the brand palette that `packages/design-tokens`
already defines.

The mark is the one on the web logo — a dark emerald tile, a gold roof line
and a white chevron beneath it — drawn at the sizes the platforms ask for.

Run it with:

    python tools/generate-app-assets.py

The output is deterministic: the same palette always produces the same bytes.
"""

from __future__ import annotations

import math
import os
from pathlib import Path

from PIL import Image, ImageDraw

# --- The brand palette --------------------------------------------------------
# These are the tokens from packages/design-tokens/src/tokens.ts. They are
# written out here rather than imported because the tokens package is
# TypeScript, and a build step that needs Node to produce a PNG is a build
# step that will eventually fail on somebody's machine.

EMERALD_800 = (0x16, 0x46, 0x34)
EMERALD_900 = (0x12, 0x3B, 0x31)
EMERALD_950 = (0x08, 0x22, 0x1C)
GOLD_500 = (0xD6, 0xA8, 0x4F)
CANVAS = (0xF4, 0xF6, 0xF5)

# The root of the repository, so the script works from any directory.
ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "apps" / "mobile" / "assets"

# --- The mark -----------------------------------------------------------------
# The coordinates are the ones on the web logo, inside a 48-unit tile. The
# roof runs from (11.25, 21.75) up to (24, 12) and back down to (36.75,
# 21.75); the chevron runs (13.8, 28.3) -> (19.35, 39.3) -> (24, 30.3) ->
# (28.65, 39.3) -> (34.8, 27.9).
TILE = 48.0

ROOF = [(11.25, 21.75), (24.0, 12.0), (36.75, 21.75)]
CHEVRON = [(13.8, 28.3), (19.35, 39.3), (24.0, 30.3), (28.65, 39.3), (34.8, 27.9)]

ROOF_WIDTH = 3.6
CHEVRON_WIDTH = 3.6


def vertical_gradient(size: int, stops: list[tuple[float, tuple[int, int, int]]]) -> Image.Image:
    """
    A vertical gradient, in a square of the given size.

    `stops` is a list of (position, colour) pairs, where the position is a
    fraction between 0 and 1. The colour at each row is interpolated from the
    two stops that surround it.
    """
    image = Image.new("RGB", (size, size))
    pixels = image.load()

    for y in range(size):
        position = y / max(1, size - 1)

        left = stops[0]
        right = stops[-1]

        for index in range(len(stops) - 1):
            if stops[index][0] <= position <= stops[index + 1][0]:
                left = stops[index]
                right = stops[index + 1]
                break

        span = right[0] - left[0]
        ratio = 0.0 if span == 0 else (position - left[0]) / span

        colour = tuple(
            round(left[1][channel] + (right[1][channel] - left[1][channel]) * ratio)
            for channel in range(3)
        )

        for x in range(size):
            pixels[x, y] = colour

    return image


def rounded_mask(size: int, radius: int) -> Image.Image:
    """The alpha mask of a rounded square."""
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size - 1, size - 1), radius=radius, fill=255)
    return mask


def round_capped_line(draw: ImageDraw.ImageDraw, points: list[tuple[float, float]], colour, width: int) -> None:
    """
    A polyline whose ends are rounded and whose corners are smooth.

    Pillow draws a polyline with flat ends, so the caps are drawn as filled
    circles and the joints are filled with a small arc. The result is the
    stroke in the logo, which is a round-capped round-joined path.
    """
    scaled = [(x, y) for x, y in points]

    if len(scaled) > 1:
        draw.line(scaled, fill=colour, width=width, joint="curve")

    radius = width / 2

    for x, y in scaled:
        draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=colour)


def draw_mark(size: int, inset: float = 0.0) -> Image.Image:
    """
    The mark on its own, as a transparent image.

    `inset` is how much of the tile the artwork is pushed in by, as a
    fraction. The adaptive icon needs it larger, because Android crops the
    foreground to a circle or a squircle.
    """
    scale = size / TILE
    shift = inset * size

    image = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)

    def place(points: list[tuple[float, float]]) -> list[tuple[float, float]]:
        """Map the mark's coordinates onto the canvas."""
        return [((x / TILE) * (size - 2 * shift) + shift, (y / TILE) * (size - 2 * shift) + shift) for x, y in points]

    round_capped_line(draw, place(ROOF), GOLD_500, max(1, round(ROOF_WIDTH * scale)))
    round_capped_line(draw, place(CHEVRON), CANVAS, max(1, round(CHEVRON_WIDTH * scale)))

    return image


def build_icon(size: int = 1024) -> Image.Image:
    """
    The store icon.

    The square is filled edge to edge with the brand gradient and the mark
    sits on it. The corner rounding is applied by the platform — Apple masks
    the icon itself, and Android masks the adaptive icon — so the file is a
    plain square with no transparency, which is what both stores require.
    """
    gradient = vertical_gradient(size, [(0.0, EMERALD_800), (0.52, EMERALD_900), (1.0, EMERALD_950)])

    tile = gradient.convert("RGBA")

    # The mark is inset so it breathes. A mark that fills its tile edge to
    # edge looks crowded on a home screen, where the launcher puts the icon
    # inside a rounded square of its own.
    tile.alpha_composite(draw_mark(size, inset=0.07))

    return tile.convert("RGB")


def build_adaptive_icon(size: int = 1024) -> Image.Image:
    """
    The Android adaptive foreground.

    Android takes the foreground and the background separately, masks the
    foreground to whatever shape the launcher uses, and layers it over the
    background. Only the middle two thirds of the foreground is guaranteed to
    survive, so the mark is drawn inside that area.
    """
    image = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    image.alpha_composite(draw_mark(size, inset=0.22))
    return image


def build_splash(width: int = 1284, height: int = 2778) -> Image.Image:
    """
    The splash screen.

    The image is the mark on the brand background, at a size the splash
    plugin scales down. It is drawn tall so that the logo is centred on any
    phone without being stretched.
    """
    image = Image.new("RGBA", (width, height), EMERALD_900 + (255,))

    mark_size = int(width * 0.42)
    mark = draw_mark(mark_size, inset=0.07)
    image.alpha_composite(mark, ((width - mark_size) // 2, (height - mark_size) // 2))

    return image.convert("RGB")


def build_favicon(size: int = 64) -> Image.Image:
    """The web favicon, for the Expo web export."""
    icon = build_icon(size).convert("RGBA")
    icon.putalpha(rounded_mask(size, radius=max(6, size // 5)))
    return icon


def build_wordmark(width: int = 1024) -> Image.Image:
    """
    A wide lockup: the mark and the name beside it.

    This is used for the store screenshots and the social preview, where a
    square icon is not enough to say what the product is.
    """
    height = int(width * 0.5)
    image = Image.new("RGBA", (width, height), (0, 0, 0, 0))

    tile_size = int(height * 0.78)
    tile = vertical_gradient(tile_size, [(0.0, EMERALD_800), (0.52, EMERALD_900), (1.0, EMERALD_950)])
    tile = tile.convert("RGBA")
    tile.alpha_composite(draw_mark(tile_size, inset=0.0))
    tile.putalpha(rounded_mask(tile_size, radius=max(6, tile_size // 6)))

    left = int(height * 0.08)
    top = (height - tile_size) // 2
    image.alpha_composite(tile, (left, top))

    # The name is set in the brand ink, in a plain sans serif. The type is
    # drawn as blocks rather than as text, because the font that ships with
    # the machine is not the font the brand uses, and a mismatched wordmark is
    # worse than a geometric one.
    draw = ImageDraw.Draw(image)
    text_left = left + tile_size + int(height * 0.12)
    bar_height = int(height * 0.075)
    gap = int(height * 0.035)

    # "WEB" — three solid blocks.
    for index in range(3):
        x = text_left + index * int(bar_height * 1.5)
        draw.rectangle((x, top + int(height * 0.24), x + bar_height, top + int(height * 0.24) + bar_height * 2), fill=EMERALD_900)

    # "INFO-NET" — lighter blocks after a gap.
    x = text_left + int(bar_height * 5.4)
    for index in range(8):
        if index == 4:
            x += int(bar_height * 0.8)
        draw.rectangle((x, top + int(height * 0.34), x + int(bar_height * 0.92), top + int(height * 0.34) + bar_height), fill=(0x8A, 0x9A, 0x96))
        x += int(bar_height * 1.12)

    # The rule under the name.
    draw.rectangle(
        (text_left, top + int(height * 0.62), text_left + int(width * 0.52), top + int(height * 0.62) + max(2, bar_height // 6)),
        fill=GOLD_500,
    )

    return image


def main() -> None:
    os.makedirs(ASSETS, exist_ok=True)

    outputs = {
        "icon.png": build_icon(1024),
        "adaptive-icon.png": build_adaptive_icon(1024),
        "splash.png": build_splash(),
        "favicon.png": build_favicon(64),
        "wordmark.png": build_wordmark(),
    }

    for name, image in outputs.items():
        path = ASSETS / name
        image.save(path, "PNG", optimize=True)
        print(f"wrote {path.relative_to(ROOT)} ({image.width}x{image.height})")


if __name__ == "__main__":
    main()
