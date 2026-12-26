import type { AnimationCommand, AnimationStateInput } from "./command";
import { createAnimationCommand } from "./command";

export type PresentationInput = Omit<AnimationStateInput, "sequence" | "feedbackSettled"> & {
  readonly reducedMotion: boolean;
};

/** Local presentation only. Never changes authoritative form or task state. */
export class PresentationController {
  private sequence = 0;
  private key = "";
  private command: AnimationCommand | null = null;
  private completedSequence = -1;
  private settledFeedback = new Set<string>();
  private currentFeedback: string | null = null;

  update(input: PresentationInput): AnimationCommand {
    const terminal = ["READY_UNREAD", "BLOCKED", "WAITING_INPUT"].includes(input.activity);
    // Drag/sleep are temporary overlays, not a new task/notification episode.
    if (["THINKING", "WORKING", "REVIEWING", "IDLE", "LISTENING"].includes(input.activity)) {
      this.settledFeedback.clear();
    }
    this.currentFeedback = terminal ? `${input.form}:${input.activity}` : null;
    const decision = createAnimationCommand({
      ...input,
      sequence: this.sequence,
      feedbackSettled: this.currentFeedback !== null && this.settledFeedback.has(this.currentFeedback),
    });
    const key = `${decision.form}:${decision.clip}:${decision.loop}:${decision.performance ?? ""}:${input.reducedMotion}`;
    if (this.key !== key || this.command === null) {
      this.key = key;
      this.command = { ...decision, sequence: ++this.sequence };
    }
    return this.command;
  }

  complete(sequence: number): boolean {
    if (!this.command || this.command.loop || this.command.sequence !== sequence
      || this.completedSequence === sequence || this.command.clip.startsWith("look-")) return false;
    this.completedSequence = sequence;
    if (this.currentFeedback !== null) this.settledFeedback.add(this.currentFeedback);
    return true;
  }
}
