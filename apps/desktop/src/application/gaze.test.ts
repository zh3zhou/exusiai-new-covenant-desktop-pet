import { describe, expect, it } from "vitest";
import { resolveGaze } from "./gaze";

describe("local pointer gaze", () => {
  it("uses screen coordinates and a neutral dead zone", () => {
    expect(resolveGaze(0, -50, null)).toBe("000");
    expect(resolveGaze(50, 0, null)).toBe("090");
    expect(resolveGaze(0, 50, null)).toBe("180");
    expect(resolveGaze(-50, 0, null)).toBe("270");
    expect(resolveGaze(5, 5, null)).toBeNull();
    expect(resolveGaze(Number.NaN, 40, null)).toBeNull();
  });
  it("holds a previous direction near sector boundaries", () => {
    expect(resolveGaze(10, -50, "000")).toBe("000");
    expect(resolveGaze(30, -50, "000")).toBe("022.5");
  });
});
