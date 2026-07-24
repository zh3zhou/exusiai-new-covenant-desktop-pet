import { describe, expect, it } from "vitest";

import {
  DEFAULT_FOCUS_TIMER_SETTINGS,
  durationSecondsForPhase,
  formatFocusTime,
  normalizeFocusMinutes,
} from "./focusTimer";

describe("local focus timer", () => {
  it("defaults to a 25/5 cycle", () => {
    expect(durationSecondsForPhase("focusing", DEFAULT_FOCUS_TIMER_SETTINGS)).toBe(1_500);
    expect(durationSecondsForPhase("break", DEFAULT_FOCUS_TIMER_SETTINGS)).toBe(300);
  });

  it("bounds user-provided durations", () => {
    expect(normalizeFocusMinutes(0, 25)).toBe(1);
    expect(normalizeFocusMinutes(999, 25)).toBe(180);
    expect(normalizeFocusMinutes(Number.NaN, 25)).toBe(25);
  });

  it("formats stable countdown text", () => {
    expect(formatFocusTime(1_500)).toBe("25:00");
    expect(formatFocusTime(-2)).toBe("00:00");
  });
});
