import { describe, expect, it } from "vitest";

import { effectivePresenceMode, idleNudgeDelayMs } from "./presence";

describe("presence policy", () => {
  it("caps Apple Remiel at quiet without changing other forms", () => {
    expect(effectivePresenceMode("apple-remiel", "lively")).toBe("quiet");
    expect(effectivePresenceMode("child-remiel", "lively")).toBe("lively");
  });

  it("keeps all spontaneous actions sparse", () => {
    expect(idleNudgeDelayMs("quiet")).toBeGreaterThan(idleNudgeDelayMs("balanced"));
    expect(idleNudgeDelayMs("balanced")).toBeGreaterThan(idleNudgeDelayMs("lively"));
    expect(idleNudgeDelayMs("lively")).toBeGreaterThanOrEqual(20_000);
  });
  it("uses injectable, bounded randomness", () => {
    expect(idleNudgeDelayMs("quiet", () => 0)).toBe(180_000);
    expect(idleNudgeDelayMs("quiet", () => 1)).toBe(300_000);
    expect(idleNudgeDelayMs("balanced", () => 0.5)).toBe(90_000);
    expect(idleNudgeDelayMs("lively", () => Number.NaN)).toBe(20_000);
  });
});
