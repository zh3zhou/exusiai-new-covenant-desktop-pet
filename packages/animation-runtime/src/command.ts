import type { ActivityState, PetForm, PresenceState, FocusPhase, Ritual } from "@apulupie/contracts";

import type { AnimationClip, LookAngle } from "./atlas";

export type AnimationInterruptPolicy = "immediate" | "after-frame" | "after-loop";

export interface AnimationCommand {
  readonly version: 1;
  readonly sequence: number;
  readonly form: PetForm;
  readonly clip: AnimationClip;
  readonly loop: boolean;
  readonly priority: number;
  readonly interruptPolicy: AnimationInterruptPolicy;
  readonly lookAngle: LookAngle | null;
  /** Optional local choreography; never populated from a model reply. */
  readonly performance?: Ritual | "hover" | "focus" | "goodnight";
}

export interface AnimationStateInput {
  readonly sequence: number;
  readonly form: PetForm;
  readonly activity: ActivityState;
  readonly dragDirection?: "left" | "right";
  readonly presence?: PresenceState;
  readonly focus?: FocusPhase;
  readonly lookAngle?: LookAngle | null;
  readonly feedbackSettled?: boolean;
  readonly wanderDirection?: "left" | "right" | null;
}

interface AnimationDecision {
  readonly clip: AnimationClip;
  readonly loop: boolean;
  readonly priority: number;
  readonly interruptPolicy: AnimationInterruptPolicy;
}

const ACTIVITY_ANIMATION: Readonly<Record<Exclude<ActivityState, "DRAGGING">, AnimationDecision>> = {
  BOOTING: { clip: "idle", loop: true, priority: 10, interruptPolicy: "immediate" },
  IDLE: { clip: "idle", loop: true, priority: 10, interruptPolicy: "after-loop" },
  LISTENING: { clip: "idle", loop: true, priority: 20, interruptPolicy: "after-frame" },
  THINKING: { clip: "running", loop: true, priority: 30, interruptPolicy: "immediate" },
  WORKING: { clip: "running", loop: true, priority: 30, interruptPolicy: "immediate" },
  REVIEWING: { clip: "review", loop: true, priority: 35, interruptPolicy: "immediate" },
  WAITING_INPUT: { clip: "waiting", loop: true, priority: 60, interruptPolicy: "immediate" },
  READY_UNREAD: { clip: "waving", loop: true, priority: 50, interruptPolicy: "immediate" },
  BLOCKED: { clip: "failed", loop: true, priority: 55, interruptPolicy: "immediate" },
  SLEEPING: { clip: "idle", loop: false, priority: 70, interruptPolicy: "immediate" },
};

/**
 * Converts app-owned state to the only command shape accepted by the renderer.
 * Model animation hints deliberately are not an input to this function.
 */
export function createAnimationCommand(input: AnimationStateInput): AnimationCommand {
  if (!Number.isSafeInteger(input.sequence) || input.sequence < 0) {
    throw new RangeError("animation sequence must be a non-negative safe integer");
  }

  let decision: AnimationDecision =
    input.activity === "DRAGGING"
      ? {
          clip: input.dragDirection === "left" ? "running-left" : "running-right",
          loop: true,
          priority: 65,
          interruptPolicy: "immediate",
        }
      : ACTIVITY_ANIMATION[input.activity];

  let performance: AnimationCommand["performance"];
  const terminal = ["READY_UNREAD", "BLOCKED", "WAITING_INPUT"].includes(input.activity);
  if (terminal) {
    decision = input.feedbackSettled
      ? { ...decision, clip: "idle", loop: true }
      : { ...decision, loop: false };
  } else if (input.activity === "IDLE" || input.activity === "LISTENING") {
    if (input.presence === "dozing") {
      performance = "goodnight";
      decision = { ...decision, clip: "idle", loop: false };
    } else if (input.presence && input.presence !== "settled") {
      if (input.presence === "hovering") performance = "hover";
      if (input.presence === "petting" || input.presence === "sharing" || input.presence === "playing") {
        performance = input.presence;
      }
      const greet = input.presence === "reacting" || input.presence === "playing";
      decision = { ...decision, clip: greet ? "waving" : "jumping", loop: false };
    } else if (input.focus === "focusing" || input.focus === "break") {
      performance = "focus";
      decision = { ...decision, clip: input.focus === "focusing" ? "running" : "waiting" };
    } else if (input.lookAngle) {
      decision = { ...decision, clip: `look-${input.lookAngle}`, loop: false };
    } else if (input.wanderDirection) {
      decision = { ...decision, clip: input.wanderDirection === "left" ? "running-left" : "running-right" };
    }
  }

  return {
    version: 1,
    sequence: input.sequence,
    form: input.form,
    ...(performance ? { performance } : {}),
    ...decision,
    lookAngle: decision.clip.startsWith("look-")
      ? (decision.clip.slice(5) as LookAngle)
      : null,
  };
}
