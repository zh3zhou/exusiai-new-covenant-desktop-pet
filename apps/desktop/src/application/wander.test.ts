import { describe, expect, it, vi } from "vitest";
import { WanderSession } from "./wander";

describe("wander cancellation protocol", () => {
  it("cancels a late begin without ever issuing a step", async () => {
    let resolve!: (id: number) => void;
    const host = { beginWander: vi.fn(() => new Promise<number>((done) => { resolve = done; })), stepWander: vi.fn(async () => true), cancelWander: vi.fn(async () => undefined) };
    const motion = new WanderSession(host);
    const begin = motion.begin(1, 22);
    await motion.cancel();
    resolve(42);
    expect(await begin).toBe(false);
    expect(await motion.step()).toBe(false);
    expect(host.stepWander).not.toHaveBeenCalled();
    expect(host.cancelWander).toHaveBeenCalledExactlyOnceWith(42);
  });
  it("serializes steps and invalidates a running result after cancellation", async () => {
    let resolve!: (active: boolean) => void;
    const host = { beginWander: vi.fn(async () => 7), stepWander: vi.fn(() => new Promise<boolean>((done) => { resolve = done; })), cancelWander: vi.fn(async () => undefined) };
    const motion = new WanderSession(host);
    await motion.begin(-1, 18);
    const step = motion.step();
    expect(await motion.step()).toBe(false);
    await motion.cancel();
    resolve(true);
    expect(await step).toBe(false);
    expect(host.stepWander).toHaveBeenCalledTimes(1);
  });
});
