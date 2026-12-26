import { describe, expect, it } from "vitest";
import { PresentationController, type PresentationInput } from "../src";

const idle: PresentationInput = { form: "child-remiel", activity: "IDLE", presence: "settled", reducedMotion: false };

describe("presentation instance authority", () => {
  it("does not restart on duplicate updates, task work changes or irrelevant direction", () => {
    const director = new PresentationController();
    const first = director.update({ ...idle, activity: "WORKING" });
    expect(director.update({ ...idle, activity: "THINKING", dragDirection: "left" })).toBe(first);
  });
  it("rejects stale and duplicate one-shot completion", () => {
    const director = new PresentationController();
    const hover = director.update({ ...idle, presence: "hovering" });
    const drag = director.update({ ...idle, activity: "DRAGGING" });
    expect(director.complete(hover.sequence)).toBe(false);
    expect(director.complete(drag.sequence)).toBe(false);
    const next = director.update({ ...idle, presence: "hovering" });
    expect(director.complete(next.sequence)).toBe(true);
    expect(director.complete(next.sequence)).toBe(false);
  });
  it.each(["READY_UNREAD", "BLOCKED", "WAITING_INPUT"] as const)("plays %s once and preserves acknowledgement across overlays", (activity) => {
    const director = new PresentationController();
    const input = { ...idle, activity };
    const feedback = director.update(input);
    expect(feedback.loop).toBe(false);
    expect(director.complete(feedback.sequence)).toBe(true);
    expect(director.update(input).clip).toBe("idle");
    director.update({ ...idle, activity: "DRAGGING" });
    expect(director.update(input).clip).toBe("idle");
    director.update({ ...idle, activity: "SLEEPING" });
    expect(director.update(input).clip).toBe("idle");
    director.update({ ...idle, activity: "WORKING" });
    expect(director.update(input).loop).toBe(false);
  });
  it("leaves task state above companion and gaze", () => {
    const director = new PresentationController();
    expect(director.update({ ...idle, activity: "WAITING_INPUT", presence: "hovering", lookAngle: "090" }).clip).toBe("waiting");
  });
});
