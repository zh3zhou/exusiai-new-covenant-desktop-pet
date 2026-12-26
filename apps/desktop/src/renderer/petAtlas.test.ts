import { describe, expect, it, vi } from "vitest";
import { supportsGazeArt } from "./artEdition";
import {
  activityToClip,
  frameForSpec,
  frameForPresentation,
  presentationToClip,
  presentationShouldLoop,
  frameForActivity,
  PUBLIC_PET_ATLAS_URLS,
  releaseInactiveFrameTextures,
  resolvePetStageScale,
} from "./petAtlas";

describe("public v2 pet atlas mapping", () => {
  it("uses the performed row and its timeline-to-atlas order, including held poses", () => {
    const spec = {
      clip: "review", loop: false, frameDurationsMs: [100, 120, 180, 100], frameOrder: [2, 4, 4, 1],
    } as const;
    expect(frameForSpec(spec, 0)).toMatchObject({ x: 2 * 192, y: 8 * 208 });
    expect(frameForSpec(spec, 2)).toEqual(frameForSpec(spec, 1));
    expect(frameForSpec(spec, 3)).toMatchObject({ x: 192, y: 8 * 208 });
  });

  it("maps application-owned activity to the animation whitelist", () => {
    expect(activityToClip("WORKING")).toBe("running");
    expect(activityToClip("WAITING_INPUT")).toBe("waiting");
    expect(activityToClip("BLOCKED")).toBe("failed");
    expect(activityToClip("IDLE")).toBe("idle");
  });

  it("lets authoritative activity override focus and presence", () => {
    expect(presentationToClip("WAITING_INPUT", "celebrating", "focusing")).toBe("waiting");
    expect(presentationToClip("BLOCKED", "reacting", "break")).toBe("failed");
  });

  it("uses companion presentation only while activity is idle", () => {
    expect(presentationToClip("IDLE", "reacting", "idle")).toBe("waving");
    expect(presentationToClip("IDLE", "hovering", "idle")).toBe("jumping");
    expect(presentationToClip("IDLE", "celebrating", "completed")).toBe("jumping");
    expect(presentationToClip("IDLE", "settled", "focusing")).toBe("running");
  });

  it("plays finite companion reactions once while leaving authoritative status clips loopable", () => {
    expect(presentationShouldLoop("IDLE", "hovering")).toBe(false);
    expect(presentationShouldLoop("IDLE", "reacting")).toBe(false);
    expect(presentationShouldLoop("IDLE", "celebrating")).toBe(false);
    expect(presentationShouldLoop("READY_UNREAD", "celebrating")).toBe(false);
    expect(presentationShouldLoop("WORKING", "hovering")).toBe(true);
    expect(frameForPresentation("IDLE", "hovering", "idle", 840, false)).toMatchObject({
      x: 4 * 192,
      y: 4 * 208,
    });
    expect(frameForPresentation("IDLE", "reacting", "idle", 5_000, false)).toMatchObject({
      x: 3 * 192,
      y: 3 * 208,
    });
    expect(frameForPresentation("IDLE", "celebrating", "completed", 5_000, false)).toMatchObject({
      x: 4 * 192,
      y: 4 * 208,
    });
  });

  it("uses the v2 row geometry and freezes reduced motion", () => {
    expect(frameForActivity("REVIEWING", 0, false)).toMatchObject({ x: 0, y: 8 * 208 });
    expect(frameForActivity("READY_UNREAD", 500, true)).toMatchObject({ x: 0, y: 3 * 208 });
    expect(frameForActivity("READY_UNREAD", 139, false)).toMatchObject({ x: 0, y: 3 * 208 });
    expect(frameForActivity("READY_UNREAD", 140, false)).toMatchObject({ x: 192, y: 3 * 208 });
  });

  it("uses the actual drag direction for the two running rows", () => {
    expect(activityToClip("DRAGGING", "right")).toBe("running-right");
    expect(activityToClip("DRAGGING", "left")).toBe("running-left");
    expect(frameForActivity("DRAGGING", 0, false, "right")).toMatchObject({ y: 208 });
    expect(frameForActivity("DRAGGING", 0, false, "left")).toMatchObject({ y: 416 });
  });

  it("enables gaze only for a complete, hash-pinned set, never a legacy turnaround", () => {
    const pets = ["young-exusiai", "apulupie", "exusiai-new-covenant"].map((slug) => ({
      slug, directionMode: "gaze-v1", sha256: "4e".repeat(32),
    }));
    expect(supportsGazeArt({ pets })).toBe(true);
    for (const data of [undefined, {}, { pets: {} }, { pets: [] }, { pets: pets.slice(0, 2) },
      { pets: [pets[0], pets[0], pets[1]] }, { pets: [null, ...pets.slice(1)] },
      { pets: [{ ...pets[0], directionMode: undefined }, ...pets.slice(1)] },
      { pets: [{ ...pets[0], sha256: "abc" }, ...pets.slice(1)] }]) {
      expect(supportsGazeArt(data)).toBe(false);
    }
  });

  it("maps every form to its public v2 package", () => {
    expect(Object.values(PUBLIC_PET_ATLAS_URLS)).toEqual([
      "/pets/exusiai-new-covenant/spritesheet.webp",
      "/pets/young-exusiai/spritesheet.webp",
      "/pets/apulupie/spritesheet.webp",
    ]);
  });

  it("keeps the compact standalone window near native frame scale", () => {
    expect(resolvePetStageScale(260, 300)).toBe(1);
    expect(resolvePetStageScale(520, 600)).toBe(1.1);
    expect(resolvePetStageScale(130, 150)).toBe(0.72);
  });

  it("destroys frames for forms that are no longer active", () => {
    const adult = { destroy: vi.fn() };
    const child = { destroy: vi.fn() };
    const textures = new Map([
      ["new-covenant-angel:0:0", adult],
      ["child-remiel:0:0", child],
    ]);

    releaseInactiveFrameTextures(textures, "child-remiel");

    expect(adult.destroy).toHaveBeenCalledWith(false);
    expect(child.destroy).not.toHaveBeenCalled();
    expect([...textures.keys()]).toEqual(["child-remiel:0:0"]);
  });
});
