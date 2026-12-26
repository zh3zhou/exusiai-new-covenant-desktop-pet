import type { PetForm } from "@apulupie/contracts";
import type { AnimationCommand } from "./command";
import { getAnimationClipSpec, type AnimationClipSpec } from "./playback";

// Exposures are authored in ms. Split long holds so the scheduler can tell
// intentional stillness from a stalled WebView without advancing on wake.
function score(clip: AnimationClipSpec["clip"], loop: boolean, beats: readonly [number, number][]): AnimationClipSpec {
  const frameDurationsMs: number[] = [];
  const frameOrder: number[] = [];
  for (const [frame, duration] of beats) {
    const parts = Math.ceil(duration / 400);
    for (let i = 0; i < parts; ++i) {
      frameOrder.push(frame);
      frameDurationsMs.push(Math.floor(duration * (i + 1) / parts) - Math.floor(duration * i / parts));
    }
  }
  return { clip, loop, frameDurationsMs, frameOrder };
}

const breaths: Record<PetForm, AnimationClipSpec> = {
  "new-covenant-angel": score("idle", true, [[0,1420],[1,680],[2,92],[3,54],[4,720],[5,1100]]),
  "child-remiel": score("idle", true, [[0,1450],[1,96],[2,150],[3,92],[4,106],[5,2020],[0,850],[1,125],[2,1820]]),
  "apple-remiel": score("idle", true, [[0,2800],[1,840],[2,540],[3,205],[4,930],[5,2580]]),
};

// Closed-eye cells are not in the same columns in the three masters.
// Let her settle, pause, then reopen her eyes without looping a sleepy blink.
const goodnight: Record<PetForm, AnimationClipSpec> = {
  "new-covenant-angel": score("idle", false, [[0,320],[1,360],[2,210],[3,4800],[4,260],[5,320],[0,140]]),
  "child-remiel": score("idle", false, [[0,240],[1,235],[2,360],[1,4100],[2,310],[0,240]]),
  "apple-remiel": score("idle", false, [[0,440],[1,260],[2,320],[3,6750],[4,420],[5,350],[0,160]]),
};

/** Independent desktop player only. Never ship these interpretations in pet.json. */
export function getPerformanceSpec(command: AnimationCommand, art: { portrait?: boolean } = {}): AnimationClipSpec {
  const { clip, loop, form } = command;
  const workClip = form === "apple-remiel" && clip === "running" && !art.portrait ? "review" : clip;
  if (clip === "idle" && loop) return breaths[form];
  if (command.performance === "goodnight") return goodnight[form];
  if (command.performance === "focus") {
    // Do not act busy in a frantic one-second loop for an entire focus session.
    return score(workClip, true, [[0,1680],[1,275],[2,900],[3,245],[4,490],[5,1890]]);
  }
  if (command.performance === "petting") {
    return form === "apple-remiel"
      ? score("idle", false, [[0,100],[2,135],[3,910],[4,185],[5,170]])
      : score("jumping", false, [[0,96],[1,180],[2,730],[3,224],[4,270]]);
  }
  if (command.performance === "sharing") {
    return form === "apple-remiel"
      ? score("waving", false, [[0,310],[1,300],[2,880],[3,270],[0,140]])
      : score("jumping", false, [[0,270],[1,360],[2,630],[3,340],[4,300]]);
  }
  if (command.performance === "playing") {
    return score("waving", false, [[0,140],[1,155],[2,355],[1,140],[2,300],[3,270],[0,140]]);
  }
  if (command.performance === "hover" && form === "apple-remiel") {
    return score("jumping", false, [[0,180],[1,145],[2,170],[3,175],[4,250]]);
  }
  if (clip === "running-left" || clip === "running-right") {
    // In the new child strips poses 1→2 and 7→0 are close. Shorten those
    // holds but keep 408ms per footfall, including across a reversal.
    if (form === "child-remiel" && art.portrait) {
      return { clip, loop, frameDurationsMs: [116, 82, 106, 104, 110, 104, 112, 82] };
    }
    // A run has no end hold: keep equal footfalls through the wrap.
    const beat = form === "child-remiel" ? 102 : form === "apple-remiel" ? 132 : 115;
    return { clip, loop, frameDurationsMs: Array(8).fill(beat) };
  }
  return getAnimationClipSpec(workClip, { loop });
}
