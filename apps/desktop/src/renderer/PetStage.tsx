import {
  AnimationClock,
  createAnimationPlaybackKey,
  getAnimationClipSpec,
  resolveAnimationFrame,
} from "@apulupie/animation-runtime";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Application, Assets, Rectangle, Sprite, Texture } from "pixi.js";
import {
  frameForPresentation,
  presentationToClip,
  presentationShouldLoop,
  PUBLIC_PET_ATLAS_URLS,
  releaseInactiveFrameTextures,
  resolvePetStageScale,
} from "./petAtlas";
import { getFramePolicy } from "./state";
import type { ActivityId, FormId } from "./types";
import type { FocusPhase, PresenceState } from "@apulupie/contracts";

interface PetStageProps {
  form: FormId;
  activity: ActivityId;
  presenceState?: PresenceState;
  focusPhase?: FocusPhase;
  dragDirection: "left" | "right";
  reducedMotion: boolean;
  onActivate: () => void;
  onHoverStart?: () => void;
  onHoverCancel?: () => void;
  onDragStart: (direction: "left" | "right") => void;
  onDragMove: (deltaX: number, deltaY: number, direction: "left" | "right") => void;
  onDragEnd: () => void;
  onReady: () => void;
}

type StaticAtlasStatus = "loading" | "ready" | "error";

interface StaticAtlasState {
  readonly requestedForm: FormId;
  readonly displayedForm: FormId | null;
  readonly status: StaticAtlasStatus;
}

// Pixi's Assets cache is process-wide. Serializing unload/reload for a form
// keeps React StrictMode remounts from receiving a texture being destroyed by
// the preceding effect instance.
const atlasUnloadPromises = new Map<FormId, Promise<void>>();
const atlasConsumers = new Map<FormId, Set<symbol>>();

function setAtlasConsumer(form: FormId, consumer: symbol, active: boolean): void {
  const consumers = atlasConsumers.get(form) ?? new Set<symbol>();
  if (active) {
    consumers.add(consumer);
    atlasConsumers.set(form, consumers);
    return;
  }
  consumers.delete(consumer);
  if (consumers.size === 0) atlasConsumers.delete(form);
}

function queueAtlasUnload(form: FormId): void {
  const previous = atlasUnloadPromises.get(form) ?? Promise.resolve();
  const pending = previous
    .catch(() => undefined)
    .then(async () => {
      if (atlasConsumers.get(form)?.size) return;
      await Assets.unload(PUBLIC_PET_ATLAS_URLS[form]);
    })
    .catch(() => undefined);
  atlasUnloadPromises.set(form, pending);
  void pending.finally(() => {
    if (atlasUnloadPromises.get(form) === pending) atlasUnloadPromises.delete(form);
  });
}

function EmergencyPet({ form }: { form: FormId }) {
  if (form === "apple-remiel") {
    return (
      <svg className="pet-emergency-fallback" viewBox="0 0 192 208" data-last-resort="true" aria-hidden="true">
        <path d="M100 42c2-17 10-24 19-28" fill="none" stroke="#382a37" strokeWidth="9" strokeLinecap="round" />
        <path d="M108 30c18-13 34-7 39 3-15 9-29 10-39-3Z" fill="#7bc984" stroke="#382a37" strokeWidth="4" />
        <path d="M96 48c43-22 77 12 72 65-4 47-30 76-72 76s-68-29-72-76c-5-53 29-87 72-65Z" fill="#e96878" stroke="#382a37" strokeWidth="6" />
        <path d="M48 106c10-31 30-47 48-47s38 16 48 47v48H48Z" fill="#f7f1ed" />
        <circle cx="75" cy="115" r="7" fill="#e5b84e" stroke="#382a37" strokeWidth="4" />
        <path d="M113 114c10 0 16 6 16 13" fill="none" stroke="#382a37" strokeWidth="5" strokeLinecap="round" />
      </svg>
    );
  }

  if (form === "child-remiel") {
    return (
      <svg className="pet-emergency-fallback" viewBox="0 0 192 208" data-last-resort="true" aria-hidden="true">
        <ellipse cx="96" cy="23" rx="35" ry="9" fill="none" stroke="#f3d878" strokeWidth="5" />
        <path d="M42 191 58 79h76l16 112-54-26Z" fill="#282936" stroke="#171923" strokeWidth="6" strokeLinejoin="round" />
        <circle cx="96" cy="72" r="40" fill="#f7efe9" stroke="#382a37" strokeWidth="6" />
        <path d="M55 71c3-37 24-48 45-46 25 2 40 20 38 49-18-7-29-19-37-33-8 17-25 27-46 30Z" fill="#c94f56" />
        <circle cx="78" cy="80" r="6" fill="#e4b64e" stroke="#382a37" strokeWidth="3" />
        <circle cx="112" cy="80" r="6" fill="#e4b64e" stroke="#382a37" strokeWidth="3" />
        <path d="M86 100c7 6 14 6 21 0" fill="none" stroke="#382a37" strokeWidth="4" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg className="pet-emergency-fallback" viewBox="0 0 192 208" data-last-resort="true" aria-hidden="true">
      <ellipse cx="96" cy="18" rx="38" ry="9" fill="none" stroke="#f1ede0" strokeWidth="5" />
      <path d="M66 105 16 76l30 66 35 8M126 105l50-29-30 66-35 8" fill="#f5f0e5" stroke="#3b3541" strokeWidth="5" strokeLinejoin="round" />
      <path d="M68 107 47 166l49 31 49-31-21-59Z" fill="#252632" stroke="#171923" strokeWidth="6" />
      <circle cx="96" cy="75" r="39" fill="#f7efe9" stroke="#382a37" strokeWidth="6" />
      <path d="M57 74c2-36 26-49 48-45 23 4 37 23 32 48-18-7-28-21-34-34-10 16-25 26-46 31Z" fill="#d84b55" />
      <circle cx="78" cy="82" r="6" fill="#d9a347" stroke="#382a37" strokeWidth="3" />
      <circle cx="112" cy="82" r="6" fill="#d9a347" stroke="#382a37" strokeWidth="3" />
      <path d="M86 101c7 5 14 5 21 0" fill="none" stroke="#382a37" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

export function PetStage({
  form,
  activity,
  presenceState = "settled",
  focusPhase = "idle",
  dragDirection,
  reducedMotion,
  onActivate,
  onHoverStart,
  onHoverCancel,
  onDragStart,
  onDragMove,
  onDragEnd,
  onReady,
}: PetStageProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [pixiReadyForm, setPixiReadyForm] = useState<FormId | null>(null);
  const [staticAtlas, setStaticAtlas] = useState<StaticAtlasState>({
    requestedForm: form,
    displayedForm: null,
    status: "loading",
  });
  const playbackClockRef = useRef<AnimationClock | null>(null);
  if (playbackClockRef.current === null) {
    playbackClockRef.current = new AnimationClock({ maxCatchUpMs: 500 });
  }
  const playbackClip = presentationToClip(activity, presenceState, focusPhase, dragDirection);
  const playbackLoop = presentationShouldLoop(activity, presenceState);
  const playbackKey = useMemo(() => createAnimationPlaybackKey({
    form,
    clip: playbackClip,
    dragDirection,
    reducedMotion,
    loop: playbackLoop,
  }), [dragDirection, form, playbackClip, playbackLoop, reducedMotion]);
  const [staticPlayback, setStaticPlayback] = useState(() => ({
    key: playbackKey,
    elapsedMs: 0,
  }));
  const dragGestureRef = useRef<{
    pointerId: number;
    screenX: number;
    screenY: number;
    direction: "left" | "right";
    started: boolean;
  } | null>(null);
  const suppressActivateRef = useRef(false);
  const hoverInsideRef = useRef(false);
  const suppressResetTimerRef = useRef<number | null>(null);
  const readySignalledRef = useRef(false);
  const valuesRef = useRef({
    form,
    activity,
    presenceState,
    focusPhase,
    dragDirection,
    reducedMotion,
    playbackKey,
    onActivate,
    onReady,
  });
  valuesRef.current = {
    form,
    activity,
    presenceState,
    focusPhase,
    dragDirection,
    reducedMotion,
    playbackKey,
    onActivate,
    onReady,
  };

  const signalHostReady = () => {
    if (readySignalledRef.current) return;
    readySignalledRef.current = true;
    valuesRef.current.onReady();
  };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let disposed = false;
    const atlasConsumer = Symbol("pet-stage-atlas-consumer");
    let app: Application | undefined;
    let readyFallbackTimer: number | undefined;
    let lastReadyForm: FormId | undefined;
    const atlasSources = new Map<FormId, Texture>();
    const frameTextures = new Map<string, Texture>();
    const loadFailures = new Set<FormId>();
    let activeAtlasForm: FormId | undefined;
    let displayedAtlasForm: FormId | undefined;
    let loadingRequest: { form: FormId; id: number } | undefined;
    let loadSequence = 0;

    const signalReady = () => {
      if (disposed) return;
      if (readyFallbackTimer !== undefined) window.clearTimeout(readyFallbackTimer);
      signalHostReady();
    };

    // A visible CSS atlas frame is already mounted below. Never let a failed or
    // stalled GPU initialization keep the native window permanently transparent.
    readyFallbackTimer = window.setTimeout(() => {
      const currentForm = valuesRef.current.form;
      setStaticAtlas((current) => current.requestedForm === currentForm && current.status === "loading"
        ? { ...current, status: "error" }
        : current);
      signalReady();
    }, 2_500);

    void (async () => {
      try {
        const instance = new Application();
        await instance.init({
          antialias: true,
          backgroundAlpha: 0,
          preference: "webgl",
          autoStart: false,
          resolution: Math.min(window.devicePixelRatio || 1, 2),
        });
        if (disposed) {
          instance.destroy(true, { children: true });
          return;
        }

        app = instance;
        instance.canvas.setAttribute("aria-hidden", "true");
        host.appendChild(instance.canvas);

      const atlasSprite = new Sprite();
      atlasSprite.anchor.set(0.5);
      atlasSprite.visible = false;
      instance.stage.addChild(atlasSprite);

      const activateAtlasForm = (form: FormId) => {
        if (activeAtlasForm === form) return;
        if (activeAtlasForm !== undefined && activeAtlasForm !== displayedAtlasForm) {
          setAtlasConsumer(activeAtlasForm, atlasConsumer, false);
          queueAtlasUnload(activeAtlasForm);
        }
        activeAtlasForm = form;
        setAtlasConsumer(form, atlasConsumer, true);
        loadingRequest = undefined;
        loadFailures.delete(form);
        lastReadyForm = undefined;
        setPixiReadyForm(null);
      };

      const ensureAtlas = (form: FormId) => {
        if (atlasSources.has(form) || loadFailures.has(form) || loadingRequest?.form === form) return;
        const request = { form, id: ++loadSequence };
        loadingRequest = request;
        const waitForUnload = atlasUnloadPromises.get(form) ?? Promise.resolve();
        void waitForUnload
          .catch(() => undefined)
          .then(() => Assets.load<Texture>(PUBLIC_PET_ATLAS_URLS[form]))
          .then((texture) => {
            if (disposed) {
              queueAtlasUnload(form);
            } else if (activeAtlasForm === form && loadingRequest?.id === request.id) {
              atlasSources.set(form, texture);
            } else if (activeAtlasForm !== form) {
              queueAtlasUnload(form);
            }
          })
          .catch(() => {
            if (!disposed && activeAtlasForm === form && loadingRequest?.id === request.id) {
              loadFailures.add(form);
            }
          })
          .finally(() => {
            if (loadingRequest?.id === request.id) loadingRequest = undefined;
            if (!disposed && activeAtlasForm === form) {
              render();
              instance.renderer.render(instance.stage);
              signalReady();
            }
          });
      };

      const render = () => {
        const values = valuesRef.current;
        const scale = resolvePetStageScale(host.clientWidth, host.clientHeight);
        activateAtlasForm(values.form);
        ensureAtlas(values.form);
        const atlas = atlasSources.get(values.form);
        if (atlas) {
          const frame = frameForPresentation(
            values.activity,
            values.presenceState,
            values.focusPhase,
            playbackClockRef.current?.elapsedMs ?? 0,
            values.reducedMotion,
            values.dragDirection,
          );
          const key = `${values.form}:${frame.x}:${frame.y}`;
          let texture = frameTextures.get(key);
          if (!texture) {
            texture = new Texture({
              source: atlas.source,
              frame: new Rectangle(frame.x, frame.y, frame.width, frame.height),
            });
            frameTextures.set(key, texture);
          }
          atlasSprite.texture = texture;
          atlasSprite.position.set(instance.screen.width / 2, instance.screen.height / 2);
          atlasSprite.scale.set(scale);
          atlasSprite.visible = true;
          if (displayedAtlasForm !== values.form) {
            const previousDisplayedForm = displayedAtlasForm;
            displayedAtlasForm = values.form;
            releaseInactiveFrameTextures(frameTextures, values.form);
            if (previousDisplayedForm !== undefined) {
              setAtlasConsumer(previousDisplayedForm, atlasConsumer, false);
              atlasSources.delete(previousDisplayedForm);
              queueAtlasUnload(previousDisplayedForm);
            }
          }
          if (lastReadyForm !== values.form) {
            lastReadyForm = values.form;
            setPixiReadyForm(values.form);
            signalReady();
          }
        } else if (loadFailures.has(values.form)) {
          atlasSprite.visible = false;
        }
      };

      instance.ticker.add(() => {
        const clock = playbackClockRef.current;
        if (clock) {
          clock.setKey(valuesRef.current.playbackKey, performance.now());
          clock.tick(performance.now());
        }
        render();
      });

      const applyPolicy = () => {
        const values = valuesRef.current;
        const hostWidth = Math.max(1, Math.round(host.clientWidth));
        const hostHeight = Math.max(1, Math.round(host.clientHeight));
        if (instance.screen.width !== hostWidth || instance.screen.height !== hostHeight) {
          instance.renderer.resize(hostWidth, hostHeight);
        }
        const policy = getFramePolicy({
          form: values.form,
          activity: values.activity,
          visible: document.visibilityState !== "hidden",
          reducedMotion: values.reducedMotion,
        });
        instance.ticker.maxFPS = policy.maxFps;
        const clock = playbackClockRef.current;
        if (clock) {
          clock.setKey(values.playbackKey, performance.now());
          if (policy.running && !clock.running) clock.resume(performance.now());
          if (!policy.running) clock.pause();
        }
        render();
        if (policy.running) instance.ticker.start();
        else {
          instance.ticker.stop();
          instance.renderer.render(instance.stage);
        }
      };

      const onVisibilityChange = () => {
        const clock = playbackClockRef.current;
        if (document.visibilityState === "hidden") {
          clock?.pause();
          clock?.reset();
        } else {
          clock?.resume(performance.now(), { reset: true });
        }
        applyPolicy();
      };
      document.addEventListener("visibilitychange", onVisibilityChange);
      instance.canvas.addEventListener("remiel-policy-change", applyPolicy);
      const onContextLost = (event: Event) => {
        event.preventDefault();
        playbackClockRef.current?.pause();
        playbackClockRef.current?.reset();
        lastReadyForm = undefined;
        setPixiReadyForm(null);
      };
      const onContextRestored = () => {
        playbackClockRef.current?.resume(performance.now(), { reset: true });
        lastReadyForm = undefined;
        applyPolicy();
      };
      instance.canvas.addEventListener("webglcontextlost", onContextLost);
      instance.canvas.addEventListener("webglcontextrestored", onContextRestored);
      let resizeFrame: number | undefined;
      const scheduleResize = () => {
        if (resizeFrame !== undefined) return;
        resizeFrame = window.requestAnimationFrame(() => {
          resizeFrame = undefined;
          applyPolicy();
        });
      };
      const observer = new ResizeObserver(scheduleResize);
      observer.observe(host);
      applyPolicy();

      (instance as Application & { __remielCleanup?: () => void }).__remielCleanup = () => {
        observer.disconnect();
        if (resizeFrame !== undefined) window.cancelAnimationFrame(resizeFrame);
        document.removeEventListener("visibilitychange", onVisibilityChange);
        instance.canvas.removeEventListener("remiel-policy-change", applyPolicy);
        instance.canvas.removeEventListener("webglcontextlost", onContextLost);
        instance.canvas.removeEventListener("webglcontextrestored", onContextRestored);
      };
      } catch {
        if (!disposed) {
          setPixiReadyForm(null);
        }
      }
    })();

    return () => {
      disposed = true;
      if (readyFallbackTimer !== undefined) window.clearTimeout(readyFallbackTimer);
      if (suppressResetTimerRef.current !== null) {
        window.clearTimeout(suppressResetTimerRef.current);
        suppressResetTimerRef.current = null;
      }
      if (app) {
        (app as Application & { __remielCleanup?: () => void }).__remielCleanup?.();
        releaseInactiveFrameTextures(frameTextures, null);
        atlasSources.clear();
        app.destroy(true, { children: true });
      }
      const retainedForms = new Set([activeAtlasForm, displayedAtlasForm]);
      for (const retainedForm of retainedForms) {
        if (retainedForm === undefined) continue;
        setAtlasConsumer(retainedForm, atlasConsumer, false);
        queueAtlasUnload(retainedForm);
      }
    };
  }, []);

  useEffect(() => {
    setStaticAtlas((current) => current.requestedForm === form
      ? current
      : { requestedForm: form, displayedForm: current.displayedForm, status: "loading" });
  }, [form]);

  useEffect(() => {
    const clock = playbackClockRef.current;
    if (!clock) return;
    const spec = getAnimationClipSpec(playbackClip, { loop: playbackLoop });
    let frameTimer: number | undefined;
    let disposed = false;

    const clearFrameTimer = () => {
      if (frameTimer === undefined) return;
      window.clearTimeout(frameTimer);
      frameTimer = undefined;
    };

    const updateStaticFrame = (reset = false) => {
      if (disposed) return;
      clearFrameTimer();
      const now = performance.now();
      clock.setKey(playbackKey, now);
      if (reset) clock.resume(now, { reset: true });
      else if (!clock.running) clock.resume(now);
      const elapsedMs = clock.tick(now);
      setStaticPlayback({ key: playbackKey, elapsedMs });
      const frame = resolveAnimationFrame(spec, elapsedMs, reducedMotion);
      if (
        frame.nextFrameInMs !== null
        && !reducedMotion
        && pixiReadyForm !== form
        && document.visibilityState !== "hidden"
      ) {
        frameTimer = window.setTimeout(() => updateStaticFrame(), frame.nextFrameInMs);
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        clearFrameTimer();
        clock.pause();
        clock.reset();
        setStaticPlayback({ key: playbackKey, elapsedMs: 0 });
      } else {
        updateStaticFrame(true);
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    updateStaticFrame(true);
    return () => {
      disposed = true;
      clearFrameTimer();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [form, pixiReadyForm, playbackClip, playbackKey, playbackLoop, reducedMotion]);

  useEffect(() => {
    const canvas = hostRef.current?.querySelector("canvas");
    if (!canvas) return;
    canvas.dispatchEvent(new Event("remiel-policy-change"));
  }, [activity, dragDirection, focusPhase, form, presenceState, reducedMotion]);

  const fallbackElapsedMs = staticPlayback.key === playbackKey ? staticPlayback.elapsedMs : 0;
  const fallbackFrame = frameForPresentation(
    activity,
    presenceState,
    focusPhase,
    fallbackElapsedMs,
    reducedMotion,
    dragDirection,
  );
  const staticAtlasStatus = staticAtlas.requestedForm === form ? staticAtlas.status : "loading";
  const hasStaticAtlas = staticAtlas.displayedForm !== null;
  const rendererMode = pixiReadyForm === form
    ? "pixi"
    : hasStaticAtlas
      ? "static-atlas"
      : staticAtlasStatus === "error"
        ? "emergency"
        : "static-loading";

  return (
    <div
      ref={hostRef}
      className="pet-stage"
      role="button"
      tabIndex={0}
      aria-label="蕾缪乐桌宠。点击打开或收起对话。"
      onPointerEnter={() => {
        if (hoverInsideRef.current || dragGestureRef.current !== null) return;
        hoverInsideRef.current = true;
        onHoverStart?.();
      }}
      onPointerLeave={() => {
        hoverInsideRef.current = false;
      }}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture?.(event.pointerId);
        dragGestureRef.current = {
          pointerId: event.pointerId,
          screenX: event.screenX,
          screenY: event.screenY,
          direction: dragDirection,
          started: false,
        };
      }}
      onPointerMove={(event) => {
        const gesture = dragGestureRef.current;
        if (!gesture || gesture.pointerId !== event.pointerId) return;
        const deltaX = event.screenX - gesture.screenX;
        const deltaY = event.screenY - gesture.screenY;
        if (!gesture.started && Math.hypot(deltaX, deltaY) < 6) return;

        if (deltaX !== 0) gesture.direction = deltaX < 0 ? "left" : "right";
        gesture.screenX = event.screenX;
        gesture.screenY = event.screenY;
        if (!gesture.started) {
          gesture.started = true;
          onHoverCancel?.();
          suppressActivateRef.current = true;
          if (suppressResetTimerRef.current !== null) {
            window.clearTimeout(suppressResetTimerRef.current);
            suppressResetTimerRef.current = null;
          }
          onDragStart(gesture.direction);
        }
        onDragMove(deltaX, deltaY, gesture.direction);
      }}
      onPointerUp={(event) => {
        const gesture = dragGestureRef.current;
        if (gesture?.pointerId !== event.pointerId) return;
        dragGestureRef.current = null;
        if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
          event.currentTarget.releasePointerCapture?.(event.pointerId);
        }
        if (!gesture.started) return;
        onDragEnd();
        suppressResetTimerRef.current = window.setTimeout(() => {
          suppressActivateRef.current = false;
          suppressResetTimerRef.current = null;
        }, 350);
      }}
      onPointerCancel={(event) => {
        const gesture = dragGestureRef.current;
        if (gesture?.pointerId !== event.pointerId) return;
        dragGestureRef.current = null;
        if (gesture.started) {
          onDragEnd();
          suppressActivateRef.current = false;
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onActivate();
        }
      }}
      onClick={() => {
        if (suppressActivateRef.current) {
          suppressActivateRef.current = false;
          return;
        }
        onActivate();
      }}
      data-renderer-mode={rendererMode}
      data-static-atlas-status={staticAtlasStatus}
      data-playback-clip={playbackClip}
      data-playback-loop={playbackLoop ? "true" : "false"}
    >
      <div
        className={`pet-static-fallback${pixiReadyForm === form ? " is-pixi-ready" : ""}${hasStaticAtlas ? " is-atlas-ready" : ""}`}
        aria-hidden="true"
      >
        {staticAtlasStatus === "error" && !hasStaticAtlas && <EmergencyPet form={form} />}
        <div
          className={`pet-static-atlas-crop${hasStaticAtlas ? " is-ready" : ""}`}
          style={{ "--pet-row-y": `${-fallbackFrame.y}px` } as CSSProperties}
        >
          {staticAtlas.displayedForm !== null && (
            <img
              key={`displayed-${staticAtlas.displayedForm}`}
              data-atlas-displayed="true"
              src={PUBLIC_PET_ATLAS_URLS[staticAtlas.displayedForm]}
              alt=""
              draggable={false}
              width={1536}
              height={2288}
              style={{ transform: `translate(${-fallbackFrame.x}px, ${-fallbackFrame.y}px)` }}
            />
          )}
          {staticAtlas.displayedForm !== staticAtlas.requestedForm && staticAtlas.status !== "error" && (
            <img
              key={`preload-${staticAtlas.requestedForm}`}
              data-atlas-preload="true"
              src={PUBLIC_PET_ATLAS_URLS[staticAtlas.requestedForm]}
              alt=""
              draggable={false}
              width={1536}
              height={2288}
              className="pet-static-atlas-preload"
              onLoad={(event) => {
                const requestedForm = staticAtlas.requestedForm;
                const image = event.currentTarget;
                const valid = image.naturalWidth === 1536 && image.naturalHeight === 2288;
                setStaticAtlas((current) => current.requestedForm === requestedForm
                  ? {
                      requestedForm,
                      displayedForm: valid ? requestedForm : current.displayedForm,
                      status: valid ? "ready" : "error",
                    }
                  : current);
                signalHostReady();
              }}
              onError={() => {
                const requestedForm = staticAtlas.requestedForm;
                setStaticAtlas((current) => current.requestedForm === requestedForm
                  ? { ...current, status: "error" }
                  : current);
                signalHostReady();
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
