import { describe, expect, it } from "vitest";
import { PET_FORMS } from "@apulupie/contracts";
import { PresentationController } from "../src";
import { createAnimationCommand, getAnimationClipSpec, getPerformanceSpec, resolveAnimationFrame } from "../src";

describe("desktop performances", () => {
  it.each(["left","right"] as const)("carries the short passing poses across the %s loop without losing either beat", (dragDirection) => {
    const command = createAnimationCommand({sequence:1,form:"child-remiel",activity:"DRAGGING",dragDirection});
    const {frameDurationsMs: ms} = getPerformanceSpec(command, {portrait:true});
    const sum = (x:readonly number[]) => x.reduce((s,d)=>s+d,0);
    expect(ms).toHaveLength(8);
    expect(sum(ms.slice(0,4))).toEqual(sum(ms.slice(4)));
    expect(sum(ms)).toBe(816);
    expect(ms[1]).toBeLessThan(ms[0] ?? 0);
    expect(ms[7]).toBeLessThan(ms[6] ?? 0);
    expect(Math.min(...ms)).toBeGreaterThanOrEqual(75);
    expect(getPerformanceSpec(command).frameDurationsMs).toEqual(Array(8).fill(102));
    expect(getAnimationClipSpec(command.clip).frameDurationsMs.at(-1)).toBe(220);
  });
  it.each(PET_FORMS)("holds the actual closed eyes and wakes up on a single, interruptible beat for %s", (form) => {
    const command = createAnimationCommand({ sequence: 1, form, activity: "IDLE", presence: "dozing" });
    expect(command.clip).toBe("idle");
    const spec = getPerformanceSpec(command, {portrait:true});
    expect(spec.loop).toBe(false);
    const {frameIndex} = resolveAnimationFrame(spec, 2200);
    expect(spec.frameOrder?.[frameIndex]).toBe(
      { "new-covenant-angel":3, "child-remiel":1, "apple-remiel":3 }[form]);
    expect(spec.frameOrder?.at(-1)).toBe(0);
    expect(createAnimationCommand({sequence:2,form,activity:"WAITING_INPUT",presence:"dozing"}).clip).toBe("waiting");
  });
  it("restarts on a different gesture in the same row, not on rerender", () => {
    const director = new PresentationController();
    const input = {form:"child-remiel",activity:"IDLE",reducedMotion:false} as const;
    const hover = director.update({...input, presence:"hovering"});
    const pet = director.update({...input, presence:"petting"});
    expect(hover.clip).toBe(pet.clip);
    expect(hover.sequence).not.toBe(pet.sequence);
    expect(director.complete(hover.sequence)).toBe(false);
    expect(director.update({...input,presence:"petting"})).toBe(pet);
    expect(director.update({...input,presence:"petting",activity:"WORKING"}).performance).toBeUndefined();
  });
  it("rests long enough between blinks, without changing Codex row durations", () => {
    const periods = PET_FORMS.map(form => {
      const spec = getPerformanceSpec(createAnimationCommand({ sequence: 1, form, activity: "IDLE" }));
      const period = spec.frameDurationsMs.reduce((a, b) => a + b);
      expect(period).toBeGreaterThan(2800);
      expect(spec.frameOrder?.[0]).toBe(0);
      expect(resolveAnimationFrame(spec, period).frameIndex).toBe(0);
      return period;
    });
    expect(new Set(periods).size).toBe(3);
    expect(periods[2]).toBe(Math.max(...periods));
    expect(getAnimationClipSpec("idle").frameDurationsMs).toEqual([280,110,110,140,140,320]);
  });
  it.each(PET_FORMS)("never references a spacer cell for %s", (form) => {
    for (const activity of ["IDLE", "DRAGGING", "WORKING", "BLOCKED", "READY_UNREAD"] as const) {
      const spec = getPerformanceSpec(createAnimationCommand({ sequence: 1, form, activity }));
      expect(spec.frameDurationsMs.every(d => d > 0 && d <= 400)).toBe(true);
      if (spec.frameOrder) {
        expect(spec.frameOrder).toHaveLength(spec.frameDurationsMs.length);
        expect(Math.max(...spec.frameOrder)).toBeLessThan(getAnimationClipSpec(spec.clip).frameDurationsMs.length);
      }
    }
  });
});
