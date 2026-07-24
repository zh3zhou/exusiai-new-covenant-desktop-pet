import { describe, expect, it, vi } from "vitest";

import { loadPreferences, savePreferences } from "./persistence";

describe("companion preferences", () => {
  it("keeps notifications opt-in and validates presence/focus settings", () => {
    const storage = {
      getItem: vi.fn(() => JSON.stringify({
        form: "apple-remiel",
        presenceMode: "lively",
        focusWorkMinutes: 999,
        focusBreakMinutes: 0,
        notificationsEnabled: true,
      })),
    };
    expect(loadPreferences(storage)).toMatchObject({
      form: "apple-remiel",
      presenceMode: "lively",
      focusWorkMinutes: 180,
      focusBreakMinutes: 1,
      notificationsEnabled: true,
    });
  });

  it("does not invent notification consent for old settings", () => {
    expect(loadPreferences({ getItem: () => JSON.stringify({ form: "child-remiel" }) }))
      .not.toHaveProperty("notificationsEnabled");
  });

  it("persists only the explicit preference contract", () => {
    const setItem = vi.fn();
    savePreferences({
      form: "new-covenant-angel",
      formLocked: false,
      alwaysOnTop: true,
      presenceMode: "balanced",
      focusWorkMinutes: 25,
      focusBreakMinutes: 5,
      notificationsEnabled: false,
    }, { setItem });
    const saved = JSON.parse(setItem.mock.calls[0]?.[1] as string);
    expect(saved).not.toHaveProperty("chatHistory");
    expect(saved).not.toHaveProperty("nickname");
    expect(saved.notificationsEnabled).toBe(false);
  });
});
