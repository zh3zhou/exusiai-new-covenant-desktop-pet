import { describe, expect, it } from "vitest";
import { createTeaBreak } from "./characters";
import { PET_FORMS } from "@apulupie/contracts";

describe("a pie for three", () => {
  it("gives the last slice to whoever came last, only once", () => {
    for (const last of PET_FORMS) {
      const serve = createTeaBreak();
      for (const other of PET_FORMS.filter(name => name !== last)) {
        expect(serve(other, 5)).toBeUndefined();
        expect(serve(other, 7)).toBeUndefined();
      }
      expect(serve(last, 180_004)).toContain("最后一块");
      expect(serve(last, 180_005)).toBeUndefined();
    }
  });
  it("does not extend the three-minute window on a repeated visit", () => {
    const serve = createTeaBreak();
    serve("apple-remiel", 1000);
    serve("child-remiel", 40_000);
    serve("child-remiel", 180_999);
    expect(serve("new-covenant-angel", 181_000)).toBeUndefined();
    expect(serve("apple-remiel", 181_001)).toBeUndefined();
    expect(serve("child-remiel", 181_002)).toContain("最后一块");
  });
});
