import type { FocusPhase } from "@apulupie/contracts";

export interface FocusTimerSettings {
  readonly workMinutes: number;
  readonly breakMinutes: number;
}

export const DEFAULT_FOCUS_TIMER_SETTINGS: FocusTimerSettings = {
  workMinutes: 25,
  breakMinutes: 5,
};

export function normalizeFocusMinutes(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(180, Math.max(1, Math.round(value)));
}

export function durationSecondsForPhase(
  phase: FocusPhase,
  settings: FocusTimerSettings,
): number {
  if (phase === "break") return normalizeFocusMinutes(settings.breakMinutes, 5) * 60;
  if (phase === "completed") return 0;
  return normalizeFocusMinutes(settings.workMinutes, 25) * 60;
}

export function formatFocusTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const minutes = Math.floor(safe / 60).toString().padStart(2, "0");
  const seconds = (safe % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
}
