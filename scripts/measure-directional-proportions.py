#!/usr/bin/env python3
"""Measure a repeatable, halo-independent hair/body proxy for humanoid rows.

The public proportion audit records exact landmarks for the approved neutral
frame. Directional poses bend the joints, so their visible bounding-box height
cannot be compared directly with a standing frame. This tool instead isolates
the largest connected sprite component (the body) and the largest red/orange
hair component near its top. The resulting body-to-hair ratio is a regression
proxy for the user-visible "head suddenly became larger / body became shorter"
failure. It is not a replacement for human anatomy QA.
"""

from __future__ import annotations

import argparse
import json
from collections import deque
from pathlib import Path
from statistics import median

from PIL import Image

CELL_WIDTH = 192
CELL_HEIGHT = 208
ATLAS_SIZE = (CELL_WIDTH * 8, CELL_HEIGHT * 11)
ROWS = {"idle": (0, 1), "runningRight": (1, 8), "runningLeft": (2, 8)}


def connected_components(mask: list[bool], width: int, height: int) -> list[list[int]]:
    visited = bytearray(width * height)
    components: list[list[int]] = []
    for start, present in enumerate(mask):
        if not present or visited[start]:
            continue
        queue = deque([start])
        visited[start] = 1
        component: list[int] = []
        while queue:
            index = queue.popleft()
            component.append(index)
            x = index % width
            y = index // width
            for neighbor in (
                index - 1 if x > 0 else -1,
                index + 1 if x + 1 < width else -1,
                index - width if y > 0 else -1,
                index + width if y + 1 < height else -1,
            ):
                if neighbor >= 0 and mask[neighbor] and not visited[neighbor]:
                    visited[neighbor] = 1
                    queue.append(neighbor)
        components.append(component)
    return components


def bounds(component: list[int], width: int) -> tuple[int, int, int, int]:
    xs = [index % width for index in component]
    ys = [index // width for index in component]
    return min(xs), min(ys), max(xs) + 1, max(ys) + 1


def hair_pixel(red: int, green: int, blue: int, alpha: int) -> bool:
    # The golden collar and shaded cheeks connect to the bangs at a 1.22 R/G
    # ratio. Reject those, transparent resampling fringes and dark outlines.
    return alpha >= 128 and red >= 95 and red >= green * 1.55 and red >= blue * 1.5


def supported_range(counts: list[int]) -> tuple[int, int]:
    rows = [y for y, count in enumerate(counts) if count >= 4]
    if not rows:
        raise ValueError("no sufficiently broad scanline")
    return rows[0], rows[-1] + 1


def measure_frame(frame: Image.Image) -> dict[str, float | int | list[int]]:
    rgba = frame.convert("RGBA")
    pixels = list(rgba.get_flattened_data())
    alpha_mask = [pixel[3] >= 128 for pixel in pixels]
    components = connected_components(alpha_mask, CELL_WIDTH, CELL_HEIGHT)
    if not components:
        raise ValueError("frame is empty")

    body_component = max(components, key=len)
    left, top, right, bottom = bounds(body_component, CELL_WIDTH)
    body_height = bottom - top
    body_indices = set(body_component)
    upper_limit = top + round(body_height * 0.46)

    hair_mask = [False] * (CELL_WIDTH * CELL_HEIGHT)
    for index, (red, green, blue, alpha) in enumerate(pixels):
        if index not in body_indices or alpha == 0:
            continue
        y = index // CELL_WIDTH
        if y >= upper_limit:
            continue
        if hair_pixel(red, green, blue, alpha):
            hair_mask[index] = True

    hair_components = [
        component
        for component in connected_components(hair_mask, CELL_WIDTH, CELL_HEIGHT)
        if len(component) >= 12
    ]
    if not hair_components:
        raise ValueError("could not isolate the upper red/orange hair component")
    hair_component = max(hair_components, key=len)
    hair_left, _, hair_right, _ = bounds(hair_component, CELL_WIDTH)
    counts = [0] * CELL_HEIGHT
    for idx in hair_component:
        counts[idx // CELL_WIDTH] += 1
    top, last = supported_range(counts)
    hair_bounds = hair_left, top, hair_right, last
    # Compare crown to supporting foot even when one halo touches a hair
    # spike and the other is detached. A running pose still reads shorter.
    body_height = bottom - top
    head_proxy_height = hair_bounds[3] - hair_bounds[1]
    if head_proxy_height <= 0:
        raise ValueError("head proxy height is zero")

    return {
        "bodyBounds": [left, top, right, bottom],
        "bodyHeight": body_height,
        "headProxyBounds": list(hair_bounds),
        "headProxyHeight": head_proxy_height,
        "bodyToHeadProxy": round(body_height / head_proxy_height, 4),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--atlas", required=True)
    parser.add_argument("--json-out", required=True)
    args = parser.parse_args()

    atlas_path = Path(args.atlas).expanduser().resolve()
    with Image.open(atlas_path) as opened:
        atlas = opened.convert("RGBA")
    if atlas.size != ATLAS_SIZE:
        raise SystemExit(f"atlas must be {ATLAS_SIZE[0]}x{ATLAS_SIZE[1]}; got {atlas.size}")

    rows: dict[str, list[dict[str, float | int | list[int]]]] = {}
    for state, (row, frame_count) in ROWS.items():
        rows[state] = []
        for column in range(frame_count):
            frame = atlas.crop(
                (
                    column * CELL_WIDTH,
                    row * CELL_HEIGHT,
                    (column + 1) * CELL_WIDTH,
                    (row + 1) * CELL_HEIGHT,
                )
            )
            rows[state].append(measure_frame(frame))

    reference = rows["idle"][0]
    reference_ratio = float(reference["bodyToHeadProxy"])
    reference_head_height = int(reference["headProxyHeight"])
    directional: dict[str, object] = {}
    for state in ("runningRight", "runningLeft"):
        frame_metrics = rows[state]
        ratios = [float(frame["bodyToHeadProxy"]) for frame in frame_metrics]
        head_heights = [int(frame["headProxyHeight"]) for frame in frame_metrics]
        directional[state] = {
            "bodyHeights": [int(frame["bodyHeight"]) for frame in frame_metrics],
            "headProxyHeights": head_heights,
            "bodyToHeadProxy": ratios,
            "minimumRelativeBodyToHeadProxy": round(min(ratios) / reference_ratio, 4),
            "medianRelativeBodyToHeadProxy": round(median(ratios) / reference_ratio, 4),
            "maximumRelativeHeadProxyHeight": round(
                max(head_heights) / reference_head_height, 4
            ),
            "medianRelativeHeadProxyHeight": round(
                median(head_heights) / reference_head_height, 4
            ),
        }

    result = {
        "schemaVersion": 1,
        "method": "opaque-crown-to-sole-and-saturated-hair-v2",
        "atlas": str(atlas_path),
        "reference": reference,
        "directional": directional,
        "notes": (
            "Regression proxy only. Final acceptance still requires side-by-side "
            "visual anatomy review against the approved static frame."
        ),
    }
    output = Path(args.json_out).expanduser().resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"ok": True, "output": str(output), "directional": directional}))


if __name__ == "__main__":
    main()
