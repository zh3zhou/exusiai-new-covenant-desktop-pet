import { PET_FORMS, validateModelResponse } from "@apulupie/contracts";
import { describe, expect, it } from "vitest";

import { classifyMockIntent, createMockResponse, SAFE_INVALID_OUTPUT_FALLBACK } from "../src";

describe("deterministic local Mock", () => {
  it("returns the same frozen value for the same form and intent", () => {
    const first = createMockResponse({ form: "new-covenant-angel", message: "请检查一下" });
    const second = createMockResponse({ form: "new-covenant-angel", message: "请检查一下" });
    expect(first).toEqual(second);
    expect(Object.isFrozen(first)).toBe(true);
  });

  it("keeps the three form voices distinct", () => {
    const replies = PET_FORMS.map((form) => createMockResponse({ form, message: "你好" }).bubbleText);
    expect(new Set(replies).size).toBe(3);
  });

  it("always produces schema-valid output", () => {
    for (const form of PET_FORMS) {
      for (const message of ["", "报错了", "请 review", "完成了", "为什么？", "随便聊聊"]) {
        expect(validateModelResponse(createMockResponse({ form, message }))).toMatchObject({ ok: true });
      }
    }
    expect(validateModelResponse(SAFE_INVALID_OUTPUT_FALLBACK)).toMatchObject({ ok: true });
  });

  it("classifies input without copying it into the response", () => {
    const secret = "TOP-SECRET-UNTRUSTED-CONTEXT";
    expect(classifyMockIntent("Why?")).toBe("question");
    expect(createMockResponse({ form: "apple-remiel", message: secret }).bubbleText).not.toContain(secret);
  });
});
