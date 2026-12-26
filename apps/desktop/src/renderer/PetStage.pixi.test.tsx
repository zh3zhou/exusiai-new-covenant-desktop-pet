import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { createAnimationCommand, getPerformanceSpec, resolveAnimationFrame } from "@apulupie/animation-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PetStage } from "./PetStage";
import { frameForCommand, PUBLIC_PET_ATLAS_URLS } from "./petAtlas";

const gpu = vi.hoisted(() => ({
  init: vi.fn(),
  load: vi.fn(),
  unload: vi.fn(),
  draw: vi.fn(),
  destroy: vi.fn(),
  detachEvents: vi.fn(),
  detachScheduler: vi.fn(),
  start: vi.fn(),
}));

interface MockSprite {
  texture?: { source: string; frame: { x: number; y: number } };
}

vi.mock("pixi.js", () => ({
  Application: class {
    init = gpu.init;
    canvas = document.createElement("canvas");
    screen = { width: 1, height: 1 };
    ticker = { add: vi.fn(), start: gpu.start, stop: vi.fn() };
    stage = { addChild: (sprite: MockSprite) => { this.sprite = sprite; } };
    sprite?: MockSprite;
    renderer = {
      events: { setTargetElement: gpu.detachEvents },
      scheduler: { destroy: gpu.detachScheduler },
      render: () => {
        const texture = this.sprite?.texture;
        gpu.draw(texture?.source, texture?.frame.x, texture?.frame.y);
      },
      resize: (width: number, height: number) => { this.screen = { width, height }; },
    };
    destroy() {
      gpu.destroy();
      this.canvas.remove();
    }
  },
  Assets: { load: gpu.load, unload: gpu.unload },
  Sprite: class {
    anchor = { set: vi.fn() };
    position = { set: vi.fn() };
    scale = { set: vi.fn() };
  },
  Rectangle: class {
    constructor(public x: number, public y: number) {}
  },
  Texture: class {
    constructor(options: object) { Object.assign(this, options); }
    destroy = vi.fn();
  },
}));

const form = "new-covenant-angel";
const source = PUBLIC_PET_ATLAS_URLS[form];
const command = createAnimationCommand({ sequence: 11, form, activity: "IDLE", presence: "hovering" });
const texture = (url: string) => ({ width: 1536, height: 2288, source: url });
function pendingLoad() {
  let resolve!: (value: ReturnType<typeof texture>) => void;
  const promise = new Promise<ReturnType<typeof texture>>((accept) => { resolve = accept; });
  gpu.load.mockReturnValueOnce(promise);
  return async (url = source) => act(async () => { resolve(texture(url)); });
}

function show() {
  const props = {
    command, form, activity: "IDLE", dragDirection: "right", reducedMotion: false,
    onActivate: vi.fn(), onDragStart: vi.fn(), onDragMove: vi.fn(), onDragEnd: vi.fn(),
    onReady: vi.fn(), onAnimationComplete: vi.fn(),
  } as const;
  const view = render(<PetStage {...props} />);
  const stage = view.container.querySelector<HTMLElement>(".pet-stage")!;
  const loadImage = () => {
    const image = stage.querySelector<HTMLImageElement>("[data-atlas-preload]")!;
    Object.defineProperties(image, { naturalWidth: { value: 1536 }, naturalHeight: { value: 2288 } });
    fireEvent.load(image);
    return image;
  };
  return { ...view, props, stage, loadImage };
}

const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const totalMs = () => getPerformanceSpec(command).frameDurationsMs.reduce((sum, ms) => sum + ms, 0);

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  gpu.load.mockImplementation(async (url: string) => texture(url));
});
afterEach(async () => {
  cleanup();
  await vi.advanceTimersByTimeAsync(0);
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("on-demand stage playback", () => {
  it("promotes an already decoded node and paints the current pose on a late GPU handoff", async () => {
    const loaded = pendingLoad();
    const { stage, props, loadImage } = show();
    const image = loadImage();
    const elapsed = getPerformanceSpec(command).frameDurationsMs[0] + 20;
    await advance(elapsed);
    const pose = frameForCommand(command, elapsed, false);
    expect(stage.querySelector("[data-atlas-displayed]")).toBe(image);
    expect(image.style.transform).toBe(`translate(${-pose.x}px, ${-pose.y}px)`);
    expect(gpu.draw).not.toHaveBeenCalled();
    await loaded();
    expect(gpu.draw).toHaveBeenCalledExactlyOnceWith(source, pose.x, pose.y);
    expect(stage.dataset.rendererMode).toBe("pixi");
    expect(props.onReady).toHaveBeenCalledTimes(1);
    await advance(totalMs() - elapsed - 1);
    expect(props.onAnimationComplete).not.toHaveBeenCalled();
    await advance(1);
    expect(props.onAnimationComplete).toHaveBeenCalledExactlyOnceWith(11);
    const last = frameForCommand(command, totalMs(), false);
    expect(gpu.draw).toHaveBeenLastCalledWith(source, last.x, last.y);
    const draws = gpu.draw.mock.calls.length;
    await advance(5000);
    expect(gpu.draw).toHaveBeenCalledTimes(draws);
    expect(props.onAnimationComplete).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("detaches Pixi background tickers and never runs a permanent RAF", async () => {
    const raf = vi.spyOn(window, "requestAnimationFrame");
    const { unmount } = show();
    await advance(0);
    expect(gpu.init).toHaveBeenCalledWith(expect.objectContaining({ autoStart: false, gcActive: false }));
    expect(gpu.detachEvents).toHaveBeenCalledWith(null);
    expect(gpu.detachScheduler).toHaveBeenCalledTimes(1);
    expect(gpu.start).not.toHaveBeenCalled();
    expect(raf).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    await advance(0);
    expect(vi.getTimerCount()).toBe(0);
    expect(gpu.destroy).toHaveBeenCalledExactlyOnceWith();
    expect(gpu.unload).toHaveBeenCalledExactlyOnceWith(source);
  });

  it("keeps time on context loss, recovers without rewinding and completes only once", async () => {
    const { stage, loadImage, props } = show();
    const image = loadImage();
    const elapsed = getPerformanceSpec(command).frameDurationsMs[0] + 10;
    await advance(elapsed);
    const canvas = stage.querySelector("canvas")!;
    const lost = new Event("webglcontextlost", { cancelable: true });
    fireEvent(canvas, lost);
    expect(lost.defaultPrevented).toBe(true);
    expect(stage.dataset.rendererMode).toBe("static-atlas");
    const draws = gpu.draw.mock.calls.length;
    const next = resolveAnimationFrame(getPerformanceSpec(command), elapsed).nextFrameInMs!;
    await advance(next);
    const pose = frameForCommand(command, elapsed + next, false);
    expect(image.style.transform).toBe(`translate(${-pose.x}px, ${-pose.y}px)`);
    expect(gpu.draw).toHaveBeenCalledTimes(draws);
    fireEvent(canvas, new Event("webglcontextrestored"));
    expect(gpu.draw).toHaveBeenLastCalledWith(source, pose.x, pose.y);
    expect(stage.dataset.rendererMode).toBe("pixi");
    await advance(totalMs() - elapsed - next);
    expect(props.onAnimationComplete).toHaveBeenCalledExactlyOnceWith(11);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("cancels stale sequence completion, hides safely, resumes from a safe frame", async () => {
    const { props, rerender } = show();
    await advance(totalMs() - 1);
    rerender(<PetStage {...props} command={{ ...command, sequence: 12 }} />);
    await advance(100);
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    fireEvent(document, new Event("visibilitychange"));
    const draws = gpu.draw.mock.calls.length;
    await advance(10_000);
    expect(gpu.draw).toHaveBeenCalledTimes(draws);
    expect(props.onAnimationComplete).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    hidden.mockRestore();
    fireEvent(document, new Event("visibilitychange"));
    await advance(totalMs() - 1);
    expect(props.onAnimationComplete).not.toHaveBeenCalled();
    await advance(1);
    expect(props.onAnimationComplete).toHaveBeenCalledExactlyOnceWith(12);
  });

  it("ignores stale GPU loads while retaining the last valid image through rapid form changes", async () => {
    const { props, rerender, stage, loadImage } = show();
    loadImage();
    await advance(0);
    const child = "child-remiel";
    const apple = "apple-remiel";
    const loadChild = pendingLoad();
    rerender(<PetStage {...props} form={child} command={{ ...command, form: child, sequence: 12 }} />);
    await advance(0);
    const loadApple = pendingLoad();
    rerender(<PetStage {...props} form={apple} command={{ ...command, form: apple, sequence: 13 }} />);
    await advance(0);
    const canvas = stage.querySelector("canvas")!;
    expect(canvas.style.visibility).toBe("visible");
    await loadChild(PUBLIC_PET_ATLAS_URLS[child]);
    expect(gpu.draw).toHaveBeenCalledTimes(1);
    expect(gpu.unload).toHaveBeenCalledWith(PUBLIC_PET_ATLAS_URLS[child]);
    const image = loadImage();
    expect(stage.dataset.rendererMode).toBe("static-atlas");
    expect(canvas.style.visibility).toBe("hidden");
    expect(image.src).toContain(PUBLIC_PET_ATLAS_URLS[apple]);
    await loadApple(PUBLIC_PET_ATLAS_URLS[apple]);
    expect(stage.dataset.rendererMode).toBe("pixi");
    expect(gpu.draw.mock.calls.at(-1)?.[0]).toBe(PUBLIC_PET_ATLAS_URLS[apple]);
    expect(gpu.unload).toHaveBeenCalledWith(source);
    expect(props.onReady).toHaveBeenCalledTimes(1);
  });

  it("never promotes a GPU atlas with invalid dimensions", async () => {
    gpu.load.mockResolvedValueOnce({ ...texture(source), width: 192 });
    const { loadImage, stage } = show();
    loadImage();
    await advance(0);
    expect(stage.dataset.rendererMode).toBe("static-atlas");
    expect(gpu.draw).not.toHaveBeenCalled();
    expect(gpu.unload).toHaveBeenCalledExactlyOnceWith(source);
  });

  it("keeps the fallback active after a GPU draw failure", async () => {
    gpu.draw.mockImplementationOnce(() => { throw new Error("lost context"); });
    const { props, stage, loadImage } = show();
    loadImage();
    await advance(totalMs());
    expect(stage.dataset.rendererMode).toBe("static-atlas");
    expect(gpu.destroy).toHaveBeenCalledTimes(1);
    expect(props.onAnimationComplete).toHaveBeenCalledExactlyOnceWith(11);
  });

  it("freezes reduced motion once and does not draw or complete while sleeping", async () => {
    const { props, rerender, loadImage } = show();
    loadImage();
    await advance(0);
    rerender(<PetStage {...props} activity="SLEEPING" />);
    const draws = gpu.draw.mock.calls.length;
    await advance(5000);
    expect(gpu.draw).toHaveBeenCalledTimes(draws);
    expect(props.onAnimationComplete).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    rerender(<PetStage {...props} reducedMotion />);
    expect(props.onAnimationComplete).toHaveBeenCalledExactlyOnceWith(11);
    const still = gpu.draw.mock.calls.length;
    await advance(5000);
    expect(gpu.draw).toHaveBeenCalledTimes(still);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("paints an extended hold only once until the next distinct exposure", async () => {
    const idle = createAnimationCommand({ sequence: 14, form, activity: "IDLE" });
    const spec = getPerformanceSpec(idle);
    const step = spec.frameOrder!.findIndex((index) => index !== spec.frameOrder![0]);
    expect(step).toBeGreaterThan(1);
    const hold = spec.frameDurationsMs.slice(0, step).reduce((sum, ms) => sum + ms, 0);
    const { props, rerender, loadImage } = show();
    rerender(<PetStage {...props} command={idle} />);
    const image = loadImage();
    await advance(hold - 1);
    const first = frameForCommand(idle, 0, false);
    expect(gpu.draw).toHaveBeenCalledExactlyOnceWith(source, first.x, first.y);
    await advance(1);
    const next = frameForCommand(idle, hold, false);
    expect(gpu.draw).toHaveBeenCalledTimes(2);
    expect(gpu.draw).toHaveBeenLastCalledWith(source, next.x, next.y);
    expect(image.style.transform).toBe(`translate(${-next.x}px, ${-next.y}px)`);
    expect(props.onAnimationComplete).not.toHaveBeenCalled();
  });

  it("does not consume a timer stall as playback time", async () => {
    const { props } = show();
    await advance(0);
    const first = getPerformanceSpec(command).frameDurationsMs[0];
    const now = performance.now.bind(performance);
    vi.spyOn(performance, "now").mockImplementation(() => now() + 1000);
    await advance(first);
    expect(gpu.draw).toHaveBeenCalledTimes(1);
    expect(props.onAnimationComplete).not.toHaveBeenCalled();
    await advance(totalMs() - 1);
    expect(props.onAnimationComplete).not.toHaveBeenCalled();
    await advance(1);
    expect(props.onAnimationComplete).toHaveBeenCalledExactlyOnceWith(11);
  });

  it("does not draw or signal from a GPU request resolved after unmount", async () => {
    const loaded = pendingLoad();
    const { unmount, props } = show();
    await advance(0);
    unmount();
    await loaded();
    expect(gpu.draw).not.toHaveBeenCalled();
    expect(gpu.unload).toHaveBeenCalledExactlyOnceWith(source);
    expect(props.onReady).not.toHaveBeenCalled();
    expect(props.onAnimationComplete).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("signals a hidden host when decoded without initializing Pixi or consuming a one-shot", async () => {
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    const { props, loadImage } = show();
    loadImage();
    await advance(5000);
    expect(props.onReady).toHaveBeenCalledTimes(1);
    expect(props.onAnimationComplete).not.toHaveBeenCalled();
    expect(gpu.init).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    hidden.mockRestore();
    fireEvent(document, new Event("visibilitychange"));
    await advance(totalMs());
    expect(gpu.init).toHaveBeenCalledTimes(1);
    expect(props.onAnimationComplete).toHaveBeenCalledExactlyOnceWith(11);
    expect(props.onReady).toHaveBeenCalledTimes(1);
  });

  it("honours the startup deadline while hidden even if decoding never returns", async () => {
    vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    const { props, stage } = show();
    await advance(2500);
    expect(props.onReady).toHaveBeenCalledTimes(1);
    expect(stage.dataset.rendererMode).toBe("emergency");
    expect(gpu.init).not.toHaveBeenCalled();
    expect(props.onAnimationComplete).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("falls back when both decoders stall, then promotes a late image", async () => {
    const loaded = pendingLoad();
    const { props, stage, loadImage } = show();
    await advance(2499);
    expect(props.onAnimationComplete).not.toHaveBeenCalled();
    await advance(1);
    expect(stage.dataset.rendererMode).toBe("emergency");
    expect(props.onReady).toHaveBeenCalledTimes(1);
    expect(props.onAnimationComplete).toHaveBeenCalledExactlyOnceWith(11);
    loadImage();
    expect(stage.dataset.rendererMode).toBe("static-atlas");
    expect(props.onReady).toHaveBeenCalledTimes(1);
    await loaded();
  });
});
