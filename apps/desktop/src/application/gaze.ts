import { LOOK_ANGLES, type LookAngle } from "@apulupie/animation-runtime";

/** Coordinates relative to this pet window only. 000 is up, never neutral. */
export function resolveGaze(x: number, y: number, previous: LookAngle | null): LookAngle | null {
  if (!Number.isFinite(x) || !Number.isFinite(y) || Math.hypot(x, y) < (previous ? 12 : 20)) return null;
  const angle = (Math.atan2(x, -y) * 180 / Math.PI + 360) % 360;
  if (previous !== null) {
    const difference = Math.abs(((angle - Number(previous) + 540) % 360) - 180);
    if (difference < 17) return previous;
  }
  return LOOK_ANGLES[Math.round(angle / 22.5) % 16];
}
