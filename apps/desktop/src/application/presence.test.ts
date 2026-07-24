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
    expect(idleNudgeDelayMs("lively")).toBeGreaterThanOrEqual(45_000);
  });
});
