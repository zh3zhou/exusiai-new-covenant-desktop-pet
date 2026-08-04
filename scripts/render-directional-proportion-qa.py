#!/usr/bin/env python3
"""Render focused static-vs-directional QA artifacts from a Codex v2 atlas."""

from __future__ import annotations

import argparse
from pathlib import Path

from PIL import Image, ImageDraw


FRAME_WIDTH = 192
FRAME_HEIGHT = 208
FRAME_DURATIONS_MS = [120, 120, 120, 120, 120, 120, 120, 220]
ROWS = {
    "idle": 0,
    "running-right": 1,
    "running-left": 2,
}


def frame(atlas: Image.Image, row: int, column: int) -> Image.Image:
    left = column * FRAME_WIDTH
    top = row * FRAME_HEIGHT
    return atlas.crop((left, top, left + FRAME_WIDTH, top + FRAME_HEIGHT))


def render_gif(frames: list[Image.Image], output: Path) -> None:
    output.parent.mkdir(parents=True, exist_ok=True)
    frames[0].save(
        output,
        save_all=True,
        append_images=frames[1:],
        duration=FRAME_DURATIONS_MS,
        disposal=2,
        loop=0,
        optimize=False,
        transparency=0,
    )


def render_comparison(atlas: Image.Image, output: Path, title: str) -> None:
    scale = 2
    label_height = 28
    margin = 16
    columns = 8
    row_width = columns * FRAME_WIDTH * scale
    canvas = Image.new(
        "RGB",
        (
            row_width + margin * 2,
            margin * 2 + len(ROWS) * (label_height + FRAME_HEIGHT * scale),
        ),
        "#17191d",
    )
    draw = ImageDraw.Draw(canvas)
    draw.text((margin, 4), title, fill="#f4f4f5")

    for row_index, (name, atlas_row) in enumerate(ROWS.items()):
        y = margin + row_index * (label_height + FRAME_HEIGHT * scale)
        draw.text((margin, y), name, fill="#e5e7eb")
        frames = [frame(atlas, atlas_row, column) for column in range(columns)]
        if name == "idle":
            frames = [frames[0]] * columns
        for column, source in enumerate(frames):
            resized = source.resize(
                (FRAME_WIDTH * scale, FRAME_HEIGHT * scale),
                Image.Resampling.NEAREST,
            )
            x = margin + column * FRAME_WIDTH * scale
            canvas.paste(resized.convert("RGB"), (x, y + label_height), resized.getchannel("A"))

    output.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(output)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("atlas", type=Path)
    parser.add_argument("output_dir", type=Path)
    parser.add_argument("--title", default="Static vs directional proportion QA")
    args = parser.parse_args()

    atlas = Image.open(args.atlas).convert("RGBA")
    if atlas.size != (1536, 2288):
        raise SystemExit(f"expected 1536x2288 atlas, got {atlas.size}")

    args.output_dir.mkdir(parents=True, exist_ok=True)
    for name, row in [("running-right", 1), ("running-left", 2)]:
        render_gif(
            [frame(atlas, row, column) for column in range(8)],
            args.output_dir / f"{name}.gif",
        )
    render_comparison(atlas, args.output_dir / "static-vs-directional-2x.png", args.title)
    print(f"directional QA artifacts: {args.output_dir}")


if __name__ == "__main__":
    main()
