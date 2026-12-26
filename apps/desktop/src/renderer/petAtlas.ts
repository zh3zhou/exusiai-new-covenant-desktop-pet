import {
  getAnimationClipSpec,
  getPerformanceSpec,
  type AnimationClipSpec,
  getClipFrameRects,
  resolveAnimationFrame,
  createAnimationCommand,
  type AnimationCommand,
  type AnimationClip,
  type FrameRect,
} from "@apulupie/animation-runtime";
import type { ActivityId, FormId } from "./types";
import { hasGazeArt } from "./artEdition";
import type { FocusPhase, PresenceState } from "@apulupie/contracts";

interface DestroyableTexture {
  destroy(destroySource?: boolean): void;
}

export const PUBLIC_PET_ATLAS_URLS: Readonly<Record<FormId, string>> = {
  "new-covenant-angel": "/pets/exusiai-new-covenant/spritesheet.webp",
  "child-remiel": "/pets/young-exusiai/spritesheet.webp",
  "apple-remiel": "/pets/apulupie/spritesheet.webp",
};

/**
 * Keep the standalone pet close to one native 192x208 frame at the compact
 * 260x300 window size. Codex owns the scale of custom pets, so matching the
 * perceived area is more useful than matching the outer window dimensions.
 */
export function resolvePetStageScale(width: number, height: number): number {
  return Math.max(0.72, Math.min(width / 260, height / 260, 1.1));
}

export function activityToClip(
  activity: ActivityId,
  dragDirection: "left" | "right" = "right",
): AnimationClip {
  return createAnimationCommand({ sequence: 0, form: "new-covenant-angel", activity, dragDirection }).clip;
}

export function frameForActivity(
  activity: ActivityId,
  elapsedMs: number,
  reducedMotion: boolean,
  dragDirection: "left" | "right" = "right",
): FrameRect {
  const clip = activityToClip(activity, dragDirection);
  const frames = getClipFrameRects(clip);
  const resolved = resolveAnimationFrame(getAnimationClipSpec(clip), elapsedMs, reducedMotion);
  return frames[resolved.frameIndex];
}

export function presentationToClip(
  activity: ActivityId,
  presence: PresenceState,
  focus: FocusPhase,
  dragDirection: "left" | "right" = "right",
): AnimationClip {
  return createAnimationCommand({ sequence: 0, form: "new-covenant-angel", activity, presence, focus, dragDirection }).clip;
}

export function presentationShouldLoop(
  activity: ActivityId,
  presence: PresenceState,
): boolean {
  return createAnimationCommand({ sequence: 0, form: "new-covenant-angel", activity, presence }).loop;
}

export function frameForSpec(spec: AnimationClipSpec, timelineIndex: number): FrameRect {
  const atlasIndex = spec.frameOrder?.[timelineIndex] ?? timelineIndex;
  return getClipFrameRects(spec.clip)[atlasIndex];
}

export function frameForCommand(command: AnimationCommand, elapsedMs: number, reducedMotion: boolean): FrameRect {
  const spec = getPerformanceSpec(command, { portrait: hasGazeArt });
  return frameForSpec(spec, resolveAnimationFrame(spec, elapsedMs, reducedMotion).frameIndex);
}

export function frameForPresentation(
  activity: ActivityId,
  presence: PresenceState,
  focus: FocusPhase,
  elapsedMs: number,
  reducedMotion: boolean,
  dragDirection: "left" | "right" = "right",
): FrameRect {
  const clip = presentationToClip(activity, presence, focus, dragDirection);
  const frames = getClipFrameRects(clip);
  const resolved = resolveAnimationFrame(
    getAnimationClipSpec(clip, { loop: presentationShouldLoop(activity, presence) }),
    elapsedMs,
    reducedMotion,
  );
  return frames[resolved.frameIndex];
}

export function releaseInactiveFrameTextures<T extends DestroyableTexture>(
  textures: Map<string, T>,
  activeForm: FormId | null,
): void {
  for (const [key, texture] of textures) {
    if (activeForm !== null && key.startsWith(`${activeForm}:`)) continue;
    texture.destroy(false);
    textures.delete(key);
  }
}
