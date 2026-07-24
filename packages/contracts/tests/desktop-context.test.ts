import { describe, expect, it } from "vitest";

import { parseHostPetMachineEvent, parseHostTrayAction, validateDesktopContextSnapshot } from "../src/domain";

const VALID_CONTEXT = {
  foregroundProcess: "Code.exe",
  windowTitle: "private project",
  collectedAt: "2026-07-12T08:00:00.000Z",
  consentId: "consent-1",
  excludedFields: ["password", "clipboard"],
  expiresAt: "2026-07-12T08:05:00.000Z",
};

describe("desktop context boundary", () => {
  it("accepts a current metadata-only preview", () => {
    expect(validateDesktopContextSnapshot(VALID_CONTEXT, new Date("2026-07-12T08:01:00.000Z"))).toEqual({
      ok: true,
      value: VALID_CONTEXT,
    });
  });

  it("rejects expired context and blind screenshots", () => {
    expect(validateDesktopContextSnapshot(VALID_CONTEXT, new Date("2026-07-12T08:06:00.000Z")).ok).toBe(false);
    expect(validateDesktopContextSnapshot({ ...VALID_CONTEXT, screenshotRef: "capture-1" }, new Date("2026-07-12T08:01:00.000Z")).ok).toBe(false);
  });

  it("only accepts authority-free host lifecycle events", () => {
    expect(parseHostPetMachineEvent({ type: "system.locked" })).toEqual({ type: "system.locked" });
    expect(parseHostPetMachineEvent({ type: "codex.turn.completed", status: "failed" })).toEqual({
      type: "codex.turn.completed",
      status: "failed",
    });
    expect(parseHostPetMachineEvent({ type: "user.form.select", form: "apple-remiel" })).toBeNull();
    expect(parseHostPetMachineEvent({ type: "codex.item.started", kind: "shell" })).toBeNull();
  });

  it("validates tray actions before they reach application state", () => {
    expect(parseHostTrayAction({ action: "select-form", form: "apple-remiel" })).toEqual({
      type: "tray.form.select",
      form: "apple-remiel",
    });
    expect(parseHostTrayAction({ action: "toggle-form-lock" })).toEqual({
      type: "tray.form.lock.toggle",
    });
    expect(parseHostTrayAction({ action: "click-through-changed", enabled: true })).toEqual({
      type: "tray.clickThrough.changed",
      enabled: true,
    });
    expect(parseHostTrayAction({ action: "open-dialogue" })).toEqual({
      type: "tray.dialogue.open",
    });
    expect(parseHostTrayAction({ action: "always-on-top-changed", enabled: false })).toEqual({
      type: "tray.alwaysOnTop.changed",
      enabled: false,
    });
    expect(parseHostTrayAction({ action: "select-form", form: "unknown" })).toBeNull();
  });
});
