import type { PetForm, PresenceMode } from "@apulupie/contracts";

const IDLE_NUDGE_DELAYS_MS: Readonly<Record<PresenceMode, number>> = {
  quiet: 180_000,
  balanced: 90_000,
  lively: 45_000,
};

/** Apple Remiel always remains low-interruption without overwriting the user's preference. */
export function effectivePresenceMode(form: PetForm, requested: PresenceMode): PresenceMode {
  return form === "apple-remiel" ? "quiet" : requested;
}

export function idleNudgeDelayMs(mode: PresenceMode): number {
  return IDLE_NUDGE_DELAYS_MS[mode];
}
