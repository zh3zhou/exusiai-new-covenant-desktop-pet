import type { PetForm } from "@apulupie/contracts";

// Stage-local pixels, relative to the centre of the 192 × 208 source cell.
// The apple covers ~26k opaque pixels, against 8–9k for the two people. An
// exposure-independent 5/8 step yields a crisp 120 × 130 box. Register the
// sole at y=200, not the centre: switching forms must never lift the feet.
const base = { scale: 1, offsetY: 0 };
const apple = { scale: 5 / 8, offsetY: (1 - 5 / 8) * 96 };
const eyes: Record<PetForm, readonly [number, number]> = {
  "new-covenant-angel": [-3, -71],
  "child-remiel": [0, -66],
  "apple-remiel": [-24, 40],
};

export function stageRegistration(form: PetForm) {
  return form === "apple-remiel" ? apple : base;
}

export function stageEyePoint(form: PetForm) {
  const { scale, offsetY } = stageRegistration(form);
  return { x: eyes[form][0] * scale, y: eyes[form][1] * scale + offsetY };
}
