import type { ActivityState, PetForm } from "@apulupie/contracts";

export interface FramePolicyInput {
  form: PetForm;
  activity: ActivityState;
  visible: boolean;
  reducedMotion: boolean;
}

export function getFramePolicy(input: FramePolicyInput): { running: boolean; maxFps: 8 | 12 | 30 } {
  if (!input.visible || input.activity === "SLEEPING" || input.reducedMotion) {
    return { running: false, maxFps: input.form === "apple-remiel" ? 8 : 12 };
  }

  if (input.activity === "IDLE") {
    return { running: true, maxFps: input.form === "apple-remiel" ? 8 : 12 };
  }

  return {
    running: true,
    maxFps: 30,
  };
}
