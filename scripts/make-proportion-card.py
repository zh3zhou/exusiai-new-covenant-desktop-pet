"""Create a deterministic 192x208 neutral-cell and proportion review card.

This is a QA utility, not an image generator. It removes one flat chroma key,
fits the already-generated subject into a Codex cell, and overlays target bands
so a human can approve the geometry before animation rows are generated.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from PIL import Image, ImageChops, ImageColor, ImageDraw, ImageFont


CELL_SIZE = (192, 208)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True, type=Path)
    parser.add_argument("--cell-output", required=True, type=Path)
    parser.add_argument("--card-output", required=True, type=Path)
    parser.add_argument("--json-output", required=True, type=Path)
    parser.add_argument("--chroma-key", required=True)
    parser.add_argument("--threshold", type=float, default=70.0)
    parser.add_argument("--safe-margin-x", type=int, default=18)
    parser.add_argument("--safe-margin-y", type=int, default=16)
    parser.add_argument("--body-top", type=int)
    parser.add_argument("--body-sole", type=int)
    parser.add_argument("--kind", choices=("adult", "child", "compact"), required=True)
    return parser.parse_args()


def chroma_to_alpha(image: Image.Image, key: tuple[int, int, int], threshold: float) -> Image.Image:
    rgba = image.convert("RGBA")
    red, green, blue, original_alpha = rgba.split()
    max_difference = ImageChops.lighter(
        ImageChops.lighter(
            ImageChops.difference(red, Image.new("L", red.size, key[0])),
            ImageChops.difference(green, Image.new("L", green.size, key[1])),
        ),
        ImageChops.difference(blue, Image.new("L", blue.size, key[2])),
    )
    key_mask = max_difference.point(lambda value: 0 if value <= threshold else 255)
    rgba.putalpha(ImageChops.multiply(original_alpha, key_mask))
    return rgba


def fit_cell(subject: Image.Image, margin_x: int, margin_y: int) -> tuple[Image.Image, dict[str, int | float]]:
    alpha = subject.getchannel("A")
    bounds = alpha.getbbox()
    if bounds is None:
        raise ValueError("input contains no non-chroma subject pixels")
    crop = subject.crop(bounds)
    available_width = CELL_SIZE[0] - margin_x * 2
    available_height = CELL_SIZE[1] - margin_y * 2
    scale = min(available_width / crop.width, available_height / crop.height)
    output_size = (max(1, round(crop.width * scale)), max(1, round(crop.height * scale)))
    resized = crop.resize(output_size, Image.Resampling.LANCZOS)
    cell = Image.new("RGBA", CELL_SIZE, (0, 0, 0, 0))
    x = (CELL_SIZE[0] - output_size[0]) // 2
    y = CELL_SIZE[1] - margin_y - output_size[1]
    cell.alpha_composite(resized, (x, y))
    return cell, {
        "sourceLeft": bounds[0],
        "sourceTop": bounds[1],
        "sourceRight": bounds[2],
        "sourceBottom": bounds[3],
        "scale": scale,
        "cellLeft": x,
        "cellTop": y,
        "cellRight": x + output_size[0],
        "cellBottom": y + output_size[1],
    }


def checkerboard(size: tuple[int, int], square: int = 12) -> Image.Image:
    canvas = Image.new("RGBA", size, "#22252b")
    draw = ImageDraw.Draw(canvas)
    colors = ("#2e323a", "#3a3f48")
    for y in range(0, size[1], square):
        for x in range(0, size[0], square):
            draw.rectangle((x, y, x + square - 1, y + square - 1), fill=colors[(x // square + y // square) % 2])
    return canvas


def target_bands(kind: str) -> list[tuple[str, tuple[float, float], str]]:
    if kind == "adult":
        return [
            ("chin 15.5-16.5%", (0.155, 0.165), "#4ee6ff"),
            ("crotch 48-52%", (0.48, 0.52), "#ffe66d"),
            ("knee 73-76%", (0.73, 0.76), "#ff9f43"),
            ("ankle 89-92%", (0.89, 0.92), "#ff6b9d"),
        ]
    if kind == "child":
        return [
            ("chin 20-22.2% (4.5-5 heads)", (0.20, 1 / 4.5), "#4ee6ff"),
        ]
    return []


def create_card(cell: Image.Image, kind: str, body_top: int, body_sole: int) -> Image.Image:
    scale = 4
    panel = checkerboard((CELL_SIZE[0] * scale, CELL_SIZE[1] * scale))
    panel.alpha_composite(cell.resize(panel.size, Image.Resampling.NEAREST))
    draw = ImageDraw.Draw(panel, "RGBA")
    font = ImageFont.load_default()
    height = body_sole - body_top
    draw.line((0, body_top * scale, panel.width, body_top * scale), fill="#ffffff", width=2)
    draw.line((0, body_sole * scale, panel.width, body_sole * scale), fill="#ffffff", width=2)
    for label, (minimum, maximum), color in target_bands(kind):
        y1 = round((body_top + height * minimum) * scale)
        y2 = round((body_top + height * maximum) * scale)
        draw.rectangle((0, y1, panel.width, y2), fill=ImageColor.getrgb(color) + (42,))
        draw.line((0, y1, panel.width, y1), fill=color, width=2)
        draw.line((0, y2, panel.width, y2), fill=color, width=2)
        draw.text((8, max(2, y1 - 14)), label, font=font, fill=color, stroke_width=1, stroke_fill="#111111")
    draw.text((8, 8), f"192x208 neutral review | {kind}", font=font, fill="#ffffff", stroke_width=1, stroke_fill="#111111")
    return panel


def main() -> None:
    args = parse_args()
    key = ImageColor.getrgb(args.chroma_key)
    source = Image.open(args.input)
    transparent = chroma_to_alpha(source, key, args.threshold)
    cell, fit = fit_cell(transparent, args.safe_margin_x, args.safe_margin_y)
    body_top = args.body_top if args.body_top is not None else int(fit["cellTop"])
    body_sole = args.body_sole if args.body_sole is not None else int(fit["cellBottom"])
    if not 0 <= body_top < body_sole <= CELL_SIZE[1]:
        raise ValueError("body-top/body-sole must satisfy 0 <= top < sole <= 208")

    card = create_card(cell, args.kind, body_top, body_sole)
    for output in (args.cell_output, args.card_output, args.json_output):
        output.parent.mkdir(parents=True, exist_ok=True)
    cell.save(args.cell_output)
    card.save(args.card_output)
    args.json_output.write_text(json.dumps({
        "schemaVersion": 1,
        "source": str(args.input),
        "kind": args.kind,
        "chromaKey": args.chroma_key,
        "cell": {"width": 192, "height": 208},
        "fit": fit,
        "bodyBounds": {"top": body_top, "sole": body_sole},
        "status": "awaiting-user-landmark-review",
    }, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
