import type { PetForm, PresenceMode } from "@apulupie/contracts";

const IDLE_NUDGE_DELAYS_MS: Readonly<Record<PresenceMode, readonly [number, number]>> = {
  quiet: [180_000, 300_000],
  balanced: [60_000, 120_000],
  lively: [20_000, 45_000],
};

/** Apple Remiel always remains low-interruption without overwriting the user's preference. */
export function effectivePresenceMode(form: PetForm, requested: PresenceMode): PresenceMode {
  return form === "apple-remiel" ? "quiet" : requested;
}

export function idleNudgeDelayMs(mode: PresenceMode, random: () => number = Math.random): number {
  const [min, max] = IDLE_NUDGE_DELAYS_MS[mode];
  const sample = random();
  return Math.round(min + Math.max(0, Math.min(1, Number.isFinite(sample) ? sample : 0)) * (max - min));
}
