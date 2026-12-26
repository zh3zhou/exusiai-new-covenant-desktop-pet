import { describe, expect, it } from "vitest";
import { stageRegistration, stageEyePoint } from "./stageRegistration";

describe("Optical stage size", () => {
  it("keeps the two people at original resolution and balances apple coverage", () => {
    expect(stageRegistration("new-covenant-angel")).toEqual({ scale: 1, offsetY: 0 });
    expect(stageRegistration("child-remiel")).toEqual({ scale: 1, offsetY: 0 });
    const {scale, offsetY} = stageRegistration("apple-remiel");
    expect([192 * scale, 208 * scale]).toEqual([120, 130]);
    expect(25855 * scale ** 2 / 8577).toBeLessThan(1.2);
    expect(offsetY + 96 * scale).toBe(96);
    expect(Math.abs(offsetY + 99 * scale - 99)).toBeLessThan(2);
    expect(stageEyePoint("apple-remiel")).toEqual({x: -15, y: 61});
  });
});
