import type { AnimationClip, StandardAnimationClip } from "./atlas";

export interface AnimationClipSpec {
  readonly clip: AnimationClip;
  /** Desktop exposure sheet. Absent for the canonical 1:1 Codex timeline. */
  readonly frameOrder?: readonly number[];
  readonly frameDurationsMs: readonly number[];
  readonly loop: boolean;
}

export interface AnimationPlaybackKey {
  readonly form: string;
  readonly clip: AnimationClip;
  readonly dragDirection: "left" | "right";
  readonly reducedMotion: boolean;
  readonly loop: boolean;
}

export interface ResolvedAnimationFrame {
  readonly frameIndex: number;
  readonly frameStartMs: number;
  readonly loopElapsedMs: number;
  readonly loopDurationMs: number;
  readonly nextFrameInMs: number | null;
}

const frameSpec = <T extends StandardAnimationClip>(
  clip: T,
  frameDurationsMs: readonly number[],
): AnimationClipSpec & { readonly clip: T } => ({
  clip,
  frameDurationsMs,
  loop: true,
});

export const ANIMATION_CLIP_SPECS = {
  idle: frameSpec("idle", [280, 110, 110, 140, 140, 320]),
  "running-right": frameSpec("running-right", [120, 120, 120, 120, 120, 120, 120, 220]),
  "running-left": frameSpec("running-left", [120, 120, 120, 120, 120, 120, 120, 220]),
  waving: frameSpec("waving", [140, 140, 140, 280]),
  jumping: frameSpec("jumping", [140, 140, 140, 140, 280]),
  failed: frameSpec("failed", [140, 140, 140, 140, 140, 140, 140, 240]),
  waiting: frameSpec("waiting", [150, 150, 150, 150, 150, 260]),
  running: frameSpec("running", [120, 120, 120, 120, 120, 220]),
  review: frameSpec("review", [150, 150, 150, 150, 150, 280]),
} as const satisfies Readonly<Record<StandardAnimationClip, AnimationClipSpec>>;

export function getAnimationClipSpec(
  clip: AnimationClip,
  options: { readonly loop?: boolean } = {},
): AnimationClipSpec {
  const spec: AnimationClipSpec = clip.startsWith("look-")
    ? { clip, frameDurationsMs: [0], loop: false }
    : ANIMATION_CLIP_SPECS[clip as StandardAnimationClip];
  if (options.loop === undefined || options.loop === spec.loop) return spec;
  return { ...spec, loop: options.loop };
}

export function getAnimationClipDurationMs(clip: AnimationClip): number {
  const spec = getAnimationClipSpec(clip);
  return spec.frameDurationsMs.reduce((total, duration) => total + duration, 0);
}

export function createAnimationPlaybackKey(key: AnimationPlaybackKey): string {
  return `${key.form}:${key.clip}:${key.dragDirection}:${key.reducedMotion ? "reduced" : "animated"}:${key.loop ? "loop" : "once"}`;
}

export function resolveAnimationFrame(
  spec: AnimationClipSpec,
  elapsedMs: number,
  reducedMotion = false,
): ResolvedAnimationFrame {
  const durations = spec.frameDurationsMs;
  if (durations.length === 0) {
    throw new RangeError(`animation clip ${spec.clip} has no frames`);
  }
  if (reducedMotion || durations.length === 1) {
    return {
      frameIndex: 0,
      frameStartMs: 0,
      loopElapsedMs: 0,
      loopDurationMs: durations.reduce((total, duration) => total + duration, 0),
      nextFrameInMs: null,
    };
  }

  const loopDurationMs = durations.reduce((total, duration) => {
    if (!Number.isFinite(duration) || duration <= 0) {
      throw new RangeError(`animation clip ${spec.clip} contains an invalid frame duration`);
    }
    return total + duration;
  }, 0);
  const safeElapsedMs = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
  const loopElapsedMs = spec.loop
    ? safeElapsedMs % loopDurationMs
    : Math.min(safeElapsedMs, loopDurationMs);

  let frameStartMs = 0;
  for (let frameIndex = 0; frameIndex < durations.length; frameIndex += 1) {
    const durationMs = durations[frameIndex];
    if (durationMs === undefined) {
      throw new RangeError(`animation clip ${spec.clip} is missing frame ${frameIndex}`);
    }
    const frameEndMs = frameStartMs + durationMs;
    if (loopElapsedMs < frameEndMs || frameIndex === durations.length - 1) {
      const finished = !spec.loop && safeElapsedMs >= loopDurationMs;
      return {
        frameIndex,
        frameStartMs,
        loopElapsedMs,
        loopDurationMs,
        nextFrameInMs: finished ? null : Math.max(1, frameEndMs - loopElapsedMs),
      };
    }
    frameStartMs = frameEndMs;
  }

  throw new Error(`unable to resolve animation frame for ${spec.clip}`);
}

export interface AnimationClockOptions {
  readonly maxCatchUpMs?: number;
}

export class AnimationClock {
  readonly #maxCatchUpMs: number;
  #key: string | null = null;
  #elapsedMs = 0;
  #lastTimestampMs: number | null = null;
  #running = false;

  constructor(options: AnimationClockOptions = {}) {
    const maxCatchUpMs = options.maxCatchUpMs ?? 500;
    if (!Number.isFinite(maxCatchUpMs) || maxCatchUpMs <= 0) {
      throw new RangeError("maxCatchUpMs must be a positive finite number");
    }
    this.#maxCatchUpMs = maxCatchUpMs;
  }

  get elapsedMs(): number {
    return this.#elapsedMs;
  }

  get running(): boolean {
    return this.#running;
  }

  setKey(key: string, timestampMs: number): boolean {
    if (this.#key === key) return false;
    this.#key = key;
    this.#elapsedMs = 0;
    this.#lastTimestampMs = this.#safeTimestamp(timestampMs);
    this.#running = true;
    return true;
  }

  reset(timestampMs?: number): void {
    this.#elapsedMs = 0;
    this.#lastTimestampMs = timestampMs === undefined ? null : this.#safeTimestamp(timestampMs);
  }

  pause(): void {
    this.#running = false;
    this.#lastTimestampMs = null;
  }

  resume(timestampMs: number, options: { readonly reset?: boolean } = {}): void {
    if (options.reset) this.#elapsedMs = 0;
    this.#lastTimestampMs = this.#safeTimestamp(timestampMs);
    this.#running = true;
  }

  tick(timestampMs: number): number {
    if (!this.#running) return this.#elapsedMs;
    const current = this.#safeTimestamp(timestampMs);
    if (this.#lastTimestampMs === null) {
      this.#lastTimestampMs = current;
      return this.#elapsedMs;
    }
    const deltaMs = current - this.#lastTimestampMs;
    this.#lastTimestampMs = current;
    if (deltaMs < 0 || deltaMs > this.#maxCatchUpMs) {
      // Drop clock corrections and long scheduler stalls without rewinding the
      // visible pose. Explicit visibility/context recovery still resets to a
      // safe first frame through resume({ reset: true }).
      return this.#elapsedMs;
    }
    this.#elapsedMs += deltaMs;
    return this.#elapsedMs;
  }

  #safeTimestamp(timestampMs: number): number {
    return Number.isFinite(timestampMs) ? timestampMs : 0;
  }
}
