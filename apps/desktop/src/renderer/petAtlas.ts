import {
  getAnimationClipSpec,
  getClipFrameRects,
  resolveAnimationFrame,
  type AnimationClip,
  type FrameRect,
} from "@apulupie/animation-runtime";
import type { ActivityId, FormId } from "./types";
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
  switch (activity) {
    case "THINKING":
    case "WORKING":
      return "running";
    case "REVIEWING":
      return "review";
    case "WAITING_INPUT":
      return "waiting";
    case "READY_UNREAD":
      return "waving";
    case "BLOCKED":
      return "failed";
    case "DRAGGING":
      return dragDirection === "left" ? "running-left" : "running-right";
    default:
      return "idle";
  }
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
  if (activity === "READY_UNREAD" && presence === "celebrating") return "jumping";
  if (activity !== "IDLE" && activity !== "LISTENING") {
    return activityToClip(activity, dragDirection);
  }
  if (presence === "hovering") return "jumping";
  if (presence === "celebrating") return "jumping";
  if (presence === "reacting") return "waving";
  if (focus === "focusing") return "running";
  if (focus === "break") return "waiting";
  return activityToClip(activity, dragDirection);
}

export function presentationShouldLoop(
  activity: ActivityId,
  presence: PresenceState,
): boolean {
  const companionOwnsPresentation = activity === "IDLE" || activity === "LISTENING";
  const finiteReaction = presence === "hovering"
    || presence === "reacting"
    || presence === "celebrating";
  const completionCelebration = activity === "READY_UNREAD" && presence === "celebrating";
  return !((companionOwnsPresentation && finiteReaction) || completionCelebration);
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
