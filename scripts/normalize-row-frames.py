#!/usr/bin/env python3
"""Apply one shared anatomical scale and baseline to extracted animation frames.

This deliberately differs from per-frame "fit to cell": a crouched pose remains
shorter than the neutral standing pose instead of being enlarged to 198 px.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from PIL import Image

CELL_WIDTH = 192
CELL_HEIGHT = 208


def normalize_frame(
    source: Image.Image,
    scale: float,
    baseline: int,
    center_x: int,
) -> tuple[Image.Image, dict[str, object]]:
    rgba = source.convert("RGBA")
    bbox = rgba.getchannel("A").getbbox()
    target = Image.new("RGBA", (CELL_WIDTH, CELL_HEIGHT), (0, 0, 0, 0))
    if bbox is None:
        return target, {"empty": True}

    sprite = rgba.crop(bbox)
    width = max(1, round(sprite.width * scale))
    height = max(1, round(sprite.height * scale))
    sprite = sprite.resize((width, height), Image.Resampling.LANCZOS)

    left = round(center_x - width / 2)
    top = baseline - height
    if left < 0 or left + width > CELL_WIDTH or top < 0 or baseline > CELL_HEIGHT:
        raise ValueError(
            f"normalized sprite does not fit 192x208: size={width}x{height}, "
            f"position=({left}, {top}), baseline={baseline}"
        )

    target.alpha_composite(sprite, (left, top))
    output_bbox = target.getchannel("A").getbbox()
    return target, {
        "empty": False,
        "inputBounds": list(bbox),
        "outputBounds": list(output_bbox) if output_bbox is not None else None,
        "outputWidth": width,
        "outputHeight": height,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input-dir", required=True)
    parser.add_argument("--output-dir", required=True)
    parser.add_argument("--scale", type=float, required=True)
    parser.add_argument("--baseline", type=int, default=202)
    parser.add_argument("--center-x", type=int, default=96)
    parser.add_argument("--manifest")
    args = parser.parse_args()

    if not 0 < args.scale <= 1:
        raise SystemExit("--scale must be greater than 0 and no greater than 1")
    if not 1 <= args.baseline <= CELL_HEIGHT:
        raise SystemExit("--baseline must be inside the 208 px cell")

    input_dir = Path(args.input_dir).expanduser().resolve()
    output_dir = Path(args.output_dir).expanduser().resolve()
    output_dir.mkdir(parents=True, exist_ok=True)
    frame_paths = sorted(input_dir.glob("*.png"))
    if len(frame_paths) != 8:
        raise SystemExit(f"animation row needs exactly 8 PNG frames; found {len(frame_paths)}")

    frames: list[dict[str, object]] = []
    for frame_path in frame_paths:
        with Image.open(frame_path) as opened:
            normalized, metrics = normalize_frame(
                opened,
                scale=args.scale,
                baseline=args.baseline,
                center_x=args.center_x,
            )
        output_path = output_dir / frame_path.name
        normalized.save(output_path)
        frames.append({"file": output_path.name, **metrics})

    manifest_path = (
        Path(args.manifest).expanduser().resolve()
        if args.manifest
        else output_dir.parent / f"{output_dir.name}-normalization.json"
    )
    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    manifest_path.write_text(
        json.dumps(
            {
                "schemaVersion": 1,
                "inputDir": str(input_dir),
                "outputDir": str(output_dir),
                "scale": args.scale,
                "baseline": args.baseline,
                "centerX": args.center_x,
                "frames": frames,
            },
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    print(json.dumps({"ok": True, "frames": len(frames), "manifest": str(manifest_path)}))


if __name__ == "__main__":
    main()
