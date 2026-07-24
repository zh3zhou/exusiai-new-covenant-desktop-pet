import { describe, expect, it } from "vitest";
import { getFramePolicy } from "./state";

describe("getFramePolicy", () => {
  it("caps active rendering at 30 fps", () => {
    expect(getFramePolicy({ form: "child-remiel", activity: "WORKING", visible: true, reducedMotion: false })).toEqual({
      running: true,
      maxFps: 30,
    });
  });

  it("uses low-frequency rendering for every idle form", () => {
    expect(getFramePolicy({ form: "apple-remiel", activity: "IDLE", visible: true, reducedMotion: false })).toEqual({
      running: true,
      maxFps: 8,
    });
    expect(getFramePolicy({ form: "new-covenant-angel", activity: "IDLE", visible: true, reducedMotion: false })).toEqual({
      running: true,
      maxFps: 12,
    });
  });

  it("stops for reduced motion, sleeping, or hidden windows", () => {
    expect(getFramePolicy({ form: "apple-remiel", activity: "IDLE", visible: true, reducedMotion: true }).running).toBe(false);
    expect(getFramePolicy({ form: "child-remiel", activity: "SLEEPING", visible: true, reducedMotion: false }).running).toBe(false);
    expect(getFramePolicy({ form: "child-remiel", activity: "IDLE", visible: false, reducedMotion: false }).running).toBe(false);
  });
});
