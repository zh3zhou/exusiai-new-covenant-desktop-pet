import { describe, expect, it } from "vitest";

import {
  ANIMATION_CLIPS,
  AnimationClock,
  ANIMATION_CLIP_SPECS,
  CODEX_V2_ATLAS,
  createAnimationCommand,
  createAnimationPlaybackKey,
  getClipFrameRects,
  getAnimationClipSpec,
  isCodexV2PetManifest,
  LOOK_ANGLES,
  resolveAnimationFrame,
} from "../src";

describe("Codex v2 atlas contract", () => {
  it("uses an 8x11 192x208 atlas", () => {
    expect(CODEX_V2_ATLAS).toMatchObject({
      width: 1536,
      height: 2288,
      cellWidth: 192,
      cellHeight: 208,
      columns: 8,
      rows: 11,
    });
    expect(LOOK_ANGLES).toHaveLength(16);
    expect(ANIMATION_CLIPS).toHaveLength(25);
  });

  it("maps standard clips to rows and look directions to single cells", () => {
    expect(getClipFrameRects("running-right")[0]).toEqual({
      x: 0,
      y: 208,
      width: 192,
      height: 208,
    });
    expect(getClipFrameRects("look-000")).toEqual([
      { x: 0, y: 1872, width: 192, height: 208 },
    ]);
    expect(getClipFrameRects("look-337.5")).toEqual([
      { x: 1344, y: 2080, width: 192, height: 208 },
    ]);
  });

  it("requires spriteVersionNumber 2", () => {
    const manifest = {
      id: "remiel-apple",
      displayName: "苹果乐",
      description: "低打扰形态",
      spriteVersionNumber: 2,
      spritesheetPath: "spritesheet.webp",
    };
    expect(isCodexV2PetManifest(manifest)).toBe(true);
    expect(isCodexV2PetManifest({ ...manifest, spriteVersionNumber: 1 })).toBe(false);
  });
});

describe("animation command authority", () => {
  it("maps app activity to whitelisted clips", () => {
    expect(
      createAnimationCommand({
        sequence: 4,
        form: "new-covenant-angel",
        activity: "WAITING_INPUT",
      }),
    ).toMatchObject({ clip: "waiting", priority: 60, lookAngle: null });

    expect(
      createAnimationCommand({
        sequence: 5,
        form: "child-remiel",
        activity: "DRAGGING",
        dragDirection: "left",
      }),
    ).toMatchObject({ clip: "running-left", priority: 65 });
  });

  it("stops looping in sleeping state", () => {
    expect(
      createAnimationCommand({ sequence: 1, form: "apple-remiel", activity: "SLEEPING" }),
    ).toMatchObject({ clip: "idle", loop: false });
  });
});

describe("animation playback contract", () => {
  it("exposes the exact Codex v2 used-frame timing metadata", () => {
    expect(ANIMATION_CLIP_SPECS.idle.frameDurationsMs).toEqual([280, 110, 110, 140, 140, 320]);
    expect(ANIMATION_CLIP_SPECS["running-right"].frameDurationsMs).toEqual([
      120, 120, 120, 120, 120, 120, 120, 220,
    ]);
    expect(ANIMATION_CLIP_SPECS.waving.frameDurationsMs).toEqual([140, 140, 140, 280]);
    expect(ANIMATION_CLIP_SPECS.jumping.frameDurationsMs).toEqual([140, 140, 140, 140, 280]);
    expect(ANIMATION_CLIP_SPECS.failed.frameDurationsMs).toEqual([
      140, 140, 140, 140, 140, 140, 140, 240,
    ]);
    expect(ANIMATION_CLIP_SPECS.waiting.frameDurationsMs).toEqual([150, 150, 150, 150, 150, 260]);
    expect(ANIMATION_CLIP_SPECS.running.frameDurationsMs).toEqual([120, 120, 120, 120, 120, 220]);
    expect(ANIMATION_CLIP_SPECS.review.frameDurationsMs).toEqual([150, 150, 150, 150, 150, 280]);
  });

  it("honors non-uniform frame durations and loop boundaries", () => {
    const idle = getAnimationClipSpec("idle");
    expect(resolveAnimationFrame(idle, 0)).toMatchObject({ frameIndex: 0, nextFrameInMs: 280 });
    expect(resolveAnimationFrame(idle, 279)).toMatchObject({ frameIndex: 0, nextFrameInMs: 1 });
    expect(resolveAnimationFrame(idle, 280)).toMatchObject({ frameIndex: 1, nextFrameInMs: 110 });
    expect(resolveAnimationFrame(idle, 999)).toMatchObject({ frameIndex: 5, nextFrameInMs: 101 });
    expect(resolveAnimationFrame(idle, 1_100)).toMatchObject({ frameIndex: 0, nextFrameInMs: 280 });
  });

  it("can override a looping clip for a true one-shot presentation", () => {
    const looping = getAnimationClipSpec("jumping");
    const oneShot = getAnimationClipSpec("jumping", { loop: false });

    expect(resolveAnimationFrame(looping, 840)).toMatchObject({
      frameIndex: 0,
      nextFrameInMs: 140,
    });
    expect(resolveAnimationFrame(oneShot, 840)).toMatchObject({
      frameIndex: 4,
      nextFrameInMs: null,
    });
    expect(resolveAnimationFrame(oneShot, 5_000)).toMatchObject({
      frameIndex: 4,
      nextFrameInMs: null,
    });
    expect(createAnimationPlaybackKey({
      form: "child-remiel",
      clip: "jumping",
      dragDirection: "right",
      reducedMotion: false,
      loop: true,
    })).not.toBe(createAnimationPlaybackKey({
      form: "child-remiel",
      clip: "jumping",
      dragDirection: "right",
      reducedMotion: false,
      loop: false,
    }));
  });

  it("keeps look directions and reduced motion on their first frame", () => {
    expect(resolveAnimationFrame(getAnimationClipSpec("look-090"), 50_000)).toMatchObject({
      frameIndex: 0,
      nextFrameInMs: null,
    });
    expect(resolveAnimationFrame(getAnimationClipSpec("failed"), 900, true)).toMatchObject({
      frameIndex: 0,
      nextFrameInMs: null,
    });
  });

  it("resets on playback-key changes and drops long resume gaps without flashing frame zero", () => {
    const clock = new AnimationClock({ maxCatchUpMs: 500 });
    expect(clock.setKey("angel:idle:right:false", 1_000)).toBe(true);
    expect(clock.tick(1_280)).toBe(280);
    expect(clock.setKey("angel:running:right:false", 1_280)).toBe(true);
    expect(clock.elapsedMs).toBe(0);
    expect(clock.tick(1_400)).toBe(120);

    clock.pause();
    clock.resume(10_000, { reset: true });
    expect(clock.elapsedMs).toBe(0);
    expect(clock.tick(10_120)).toBe(120);

    expect(clock.tick(11_000)).toBe(120);
    expect(clock.tick(11_120)).toBe(240);
  });
});
