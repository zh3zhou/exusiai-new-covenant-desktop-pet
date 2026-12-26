import {
  AnimationClock,
  createAnimationPlaybackKey,
  getPerformanceSpec,
  resolveAnimationFrame,
  type AnimationCommand,
} from "@apulupie/animation-runtime";
import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { frameForSpec } from "./petAtlas";
import { createPixiAtlas } from "./pixiAtlas";
import { getFramePolicy } from "./state";
import { hasGazeArt } from "./artEdition";
import type { ActivityId, FormId } from "./types";

interface Playback {
  command: AnimationCommand;
  form: FormId;
  activity: ActivityId;
  reducedMotion: boolean;
  staticForm: FormId | null;
  staticError: boolean;
  onAnimationComplete?: (sequence: number) => void;
  onReady: () => void;
}

function playbackKey({ command, form, reducedMotion }: Playback) {
  return createAnimationPlaybackKey({
    form,
    clip: command.clip,
    dragDirection: command.clip === "running-left" ? "left" : "right",
    loop: command.loop,
    reducedMotion,
  }) + `:${command.sequence}`;
}

/**
 * One clock, one outstanding deadline. A decoder or renderer handoff is not
 * a new command. Paint both targets from the same resolved pose so a WebGL
 * loss can reveal the HTML image immediately, without a one-frame rewind.
 */
export function usePetPlayback(hostRef: RefObject<HTMLDivElement | null>, input: Playback) {
  const [pixiVisible, setPixiVisible] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const cropRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const committed = useRef(input);
  const refresh = useRef<() => void>(() => {});
  const signalled = useRef(false);
  const completed = useRef<string | null>(null);
  const key = playbackKey(input);

  useLayoutEffect(() => { committed.current = input; });

  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const clock = new AnimationClock({ maxCatchUpMs: 500 });
    let disposed = false;
    let timer: number | undefined;
    let deadline: number | undefined;
    let waitingFor: FormId | undefined;
    let expired = false;
    let showing = false;
    let pixi: ReturnType<typeof createPixiAtlas>;

    function update() {
      if (disposed) return;
      window.clearTimeout(timer);
      const current = committed.current;
      const { form, activity, command, reducedMotion, staticForm, staticError } = current;
      const activeKey = playbackKey(current);
      const now = performance.now();
      if (clock.setKey(activeKey, now) && completed.current !== activeKey) completed.current = null;

      const visible = !document.hidden && document.visibilityState !== "hidden";
      const sleeping = activity === "SLEEPING";
      const policy = getFramePolicy({ form, activity, visible, reducedMotion });
      if (!policy.running) {
        clock.pause();
        clock.reset();
      }
      // Native readiness must be able to finish even on a hidden cold start.
      if (!visible && signalled.current) {
        window.clearTimeout(deadline);
        waitingFor = undefined;
        return;
      }

      if (visible && !sleeping) pixi.request(form);
      const staticReady = staticForm === form;
      const spec = getPerformanceSpec(command, { portrait: hasGazeArt });
      // Once acknowledged, keep the terminal pose even if the renderer or
      // visibility changes before the state machine replaces this command.
      const elapsed = completed.current === activeKey
        ? spec.frameDurationsMs.reduce((total, ms) => total + ms, 0)
        : clock.tick(now);
      const resolved = resolveAnimationFrame(spec, elapsed, !policy.running);
      const pose = frameForSpec(spec, resolved.frameIndex);
      if (staticReady && imageRef.current) {
        const transform = `translate(${-pose.x}px, ${-pose.y}px)`;
        if (imageRef.current.style.transform !== transform) {
          cropRef.current?.style.setProperty("--pet-row-y", `${-pose.y}px`);
          imageRef.current.style.transform = transform;
        }
      }

      const painted = visible && !sleeping && pixi.paint(form, pose);
      if (!painted && staticReady) pixi.hide();
      const canvasVisible = pixi.showing();
      if (showing !== canvasVisible) {
        showing = canvasVisible;
        setPixiVisible(showing);
      }

      const ready = painted || staticReady;
      const unavailable = staticError && (sleeping || pixi.unavailable(form));
      if (ready || unavailable || waitingFor !== form) {
        window.clearTimeout(deadline);
        waitingFor = undefined;
        if (expired) setTimedOut(false);
        expired = false;
      }
      if (!ready && !unavailable && !waitingFor) {
        waitingFor = form;
        // A stalled decoder or GPU must not leave a transparent host or an
        // unacknowledged one-shot forever. Late successful loads still work.
        deadline = window.setTimeout(() => {
          expired = true;
          setTimedOut(true);
          update();
        }, 2_500);
      }
      const failed = expired || unavailable;
      if (!signalled.current && (ready || failed || staticError)) {
        signalled.current = true;
        current.onReady();
      }
      if (disposed || !visible || sleeping) return;
      if (!ready) {
        clock.pause();
        if (!failed) return;
      } else if (policy.running && resolved.nextFrameInMs !== null) {
        if (!clock.running) clock.resume(now);
        const delay = Math.max(1, Math.ceil(resolved.nextFrameInMs - (performance.now() - now)));
        timer = window.setTimeout(update, delay);
        return;
      }
      clock.pause();
      if (!command.loop && !command.clip.startsWith("look-") && completed.current !== activeKey) {
        completed.current = activeKey;
        current.onAnimationComplete?.(command.sequence);
      }
    }

    pixi = createPixiAtlas(host, update);
    refresh.current = update;
    document.addEventListener("visibilitychange", update);
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      window.clearTimeout(deadline);
      document.removeEventListener("visibilitychange", update);
      pixi.dispose();
    };
  }, [hostRef]);

  useLayoutEffect(() => {
    refresh.current();
  }, [key, input.activity, input.staticForm, input.staticError]);

  return { pixiVisible, timedOut, cropRef, imageRef };
}
