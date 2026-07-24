import { describe, expect, it } from "vitest";

import dialogueResponseSchema from "../schemas/dialogue-response.schema.json";
import { validateModelResponse } from "../src/model-response";

const validResponse = {
  schemaVersion: 1,
  bubbleText: "我在这里。",
  detailText: null,
  emotion: "calm",
  animationHint: "idle",
  followUps: ["继续"],
} as const;

describe("validateModelResponse", () => {
  it("uses an explicit integer type for structured-output schemaVersion", () => {
    expect(dialogueResponseSchema.properties.schemaVersion).toEqual({ type: "integer", const: 1 });
    expect(dialogueResponseSchema.required).toContain("detailText");
  });

  it("accepts the exact model contract", () => {
    expect(validateModelResponse(validResponse)).toMatchObject({ ok: true, errors: [] });
  });

  it("requires detailText so the contract matches structured-output requirements", () => {
    const missingDetailText: Record<string, unknown> = { ...validResponse };
    delete missingDetailText.detailText;
    expect(validateModelResponse(missingDetailText)).toMatchObject({
      ok: false,
      errors: expect.arrayContaining(["missing required property: detailText"]),
    });
  });

  it.each(["form", "requestedForm", "shell", "approval", "windowAction"])(
    "rejects authority-bearing property %s",
    (property) => {
      expect(validateModelResponse({ ...validResponse, [property]: "apple-remiel" })).toMatchObject({
        ok: false,
      });
    },
  );

  it("does not coerce malformed or oversized fields", () => {
    expect(validateModelResponse({ ...validResponse, bubbleText: "x".repeat(241) }).ok).toBe(false);
    expect(validateModelResponse({ ...validResponse, schemaVersion: "1" }).ok).toBe(false);
    expect(validateModelResponse({ ...validResponse, followUps: [""] }).ok).toBe(false);
  });

  it("measures string limits in Unicode code points like JSON Schema", () => {
    expect(validateModelResponse({ ...validResponse, bubbleText: "😀".repeat(121) }).ok).toBe(true);
    expect(validateModelResponse({ ...validResponse, bubbleText: "😀".repeat(241) }).ok).toBe(false);
  });
});
