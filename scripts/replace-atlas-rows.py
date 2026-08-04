#!/usr/bin/env python3
"""Replace complete rows in an existing Codex v2 atlas without touching others."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from PIL import Image

COLUMNS = 8
ROWS = 11
CELL_WIDTH = 192
CELL_HEIGHT = 208
ATLAS_SIZE = (COLUMNS * CELL_WIDTH, ROWS * CELL_HEIGHT)


def parse_replacement(raw: str) -> tuple[int, Path]:
    row_text, separator, directory_text = raw.partition("=")
    if not separator:
        raise argparse.ArgumentTypeError("replacement must use ROW=FRAMES_DIR")
    try:
        row = int(row_text)
    except ValueError as error:
        raise argparse.ArgumentTypeError("replacement row must be an integer") from error
    if not 0 <= row < ROWS:
        raise argparse.ArgumentTypeError(f"replacement row must be in 0..{ROWS - 1}")
    return row, Path(directory_text).expanduser().resolve()


def parse_atlas_replacement(raw: str) -> tuple[int, Path, int]:
    row_text, separator, source_text = raw.partition("=")
    source_path_text, source_separator, source_row_text = source_text.rpartition(":")
    if not separator or not source_separator:
        raise argparse.ArgumentTypeError(
            "atlas replacement must use TARGET_ROW=ATLAS_PATH:SOURCE_ROW"
        )
    try:
        target_row = int(row_text)
        source_row = int(source_row_text)
    except ValueError as error:
        raise argparse.ArgumentTypeError("target and source rows must be integers") from error
    if not 0 <= target_row < ROWS or not 0 <= source_row < ROWS:
        raise argparse.ArgumentTypeError(f"target and source rows must be in 0..{ROWS - 1}")
    return target_row, Path(source_path_text).expanduser().resolve(), source_row


def clear_row(atlas: Image.Image, row: int) -> None:
    blank = Image.new("RGBA", (ATLAS_SIZE[0], CELL_HEIGHT), (0, 0, 0, 0))
    atlas.paste(blank, (0, row * CELL_HEIGHT))


def replace_row(atlas: Image.Image, row: int, frames_dir: Path) -> list[str]:
    frame_paths = sorted(frames_dir.glob("*.png"))
    if len(frame_paths) != COLUMNS:
        raise ValueError(f"row {row} needs exactly 8 frames; found {len(frame_paths)} in {frames_dir}")
    clear_row(atlas, row)
    names: list[str] = []
    for column, frame_path in enumerate(frame_paths):
        with Image.open(frame_path) as opened:
            frame = opened.convert("RGBA")
        if frame.size != (CELL_WIDTH, CELL_HEIGHT):
            raise ValueError(f"{frame_path} must be 192x208; got {frame.size}")
        atlas.alpha_composite(frame, (column * CELL_WIDTH, row * CELL_HEIGHT))
        names.append(frame_path.name)
    return names


def replace_row_from_atlas(
    atlas: Image.Image, target_row: int, source_atlas_path: Path, source_row: int
) -> list[str]:
    with Image.open(source_atlas_path) as opened:
        source_atlas = opened.convert("RGBA")
    if source_atlas.size != ATLAS_SIZE:
        raise ValueError(
            f"{source_atlas_path} must be {ATLAS_SIZE[0]}x{ATLAS_SIZE[1]}; "
            f"got {source_atlas.size}"
        )
    row_image = source_atlas.crop(
        (0, source_row * CELL_HEIGHT, ATLAS_SIZE[0], (source_row + 1) * CELL_HEIGHT)
    )
    clear_row(atlas, target_row)
    atlas.alpha_composite(row_image, (0, target_row * CELL_HEIGHT))
    return [f"{source_atlas_path.name}:r{source_row}c{column}" for column in range(COLUMNS)]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-atlas", required=True)
    parser.add_argument("--replace", action="append", type=parse_replacement, default=[])
    parser.add_argument(
        "--replace-atlas-row",
        action="append",
        type=parse_atlas_replacement,
        default=[],
        help="replace a complete row from another v2 atlas: TARGET_ROW=ATLAS_PATH:SOURCE_ROW",
    )
    parser.add_argument("--output-png", required=True)
    parser.add_argument("--output-webp", required=True)
    parser.add_argument("--manifest")
    args = parser.parse_args()
    if not args.replace and not args.replace_atlas_row:
        parser.error("at least one --replace or --replace-atlas-row is required")

    base_path = Path(args.base_atlas).expanduser().resolve()
    with Image.open(base_path) as opened:
        atlas = opened.convert("RGBA")
    if atlas.size != ATLAS_SIZE:
        raise SystemExit(f"base atlas must be {ATLAS_SIZE[0]}x{ATLAS_SIZE[1]}; got {atlas.size}")

    replacements: list[dict[str, object]] = []
    seen_rows: set[int] = set()
    for row, frames_dir in args.replace:
        if row in seen_rows:
            raise SystemExit(f"row {row} was specified more than once")
        seen_rows.add(row)
        replacements.append(
            {"row": row, "framesDir": str(frames_dir), "frames": replace_row(atlas, row, frames_dir)}
        )
    for target_row, source_atlas_path, source_row in args.replace_atlas_row:
        if target_row in seen_rows:
            raise SystemExit(f"row {target_row} was specified more than once")
        seen_rows.add(target_row)
        replacements.append(
            {
                "row": target_row,
                "sourceAtlas": str(source_atlas_path),
                "sourceRow": source_row,
                "frames": replace_row_from_atlas(
                    atlas, target_row, source_atlas_path, source_row
                ),
            }
        )

    output_png = Path(args.output_png).expanduser().resolve()
    output_webp = Path(args.output_webp).expanduser().resolve()
    output_png.parent.mkdir(parents=True, exist_ok=True)
    output_webp.parent.mkdir(parents=True, exist_ok=True)
    atlas.save(output_png)
    atlas.save(output_webp, format="WEBP", lossless=True, quality=100, method=6, exact=True)

    manifest_path = (
        Path(args.manifest).expanduser().resolve()
        if args.manifest
        else output_webp.with_suffix(".rows.json")
    )
    manifest_path.write_text(
        json.dumps(
            {
                "schemaVersion": 1,
                "baseAtlas": str(base_path),
                "outputPng": str(output_png),
                "outputWebp": str(output_webp),
                "replacements": replacements,
            },
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    print(json.dumps({"ok": True, "rows": sorted(seen_rows), "manifest": str(manifest_path)}))


if __name__ == "__main__":
    main()
