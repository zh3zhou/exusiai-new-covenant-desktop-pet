import { CODEX_V2_ATLAS, type FrameRect } from "@apulupie/animation-runtime";
import { Application, Assets, Rectangle, Sprite, Texture } from "pixi.js";
import { PUBLIC_PET_ATLAS_URLS, releaseInactiveFrameTextures, resolvePetStageScale } from "./petAtlas";
import { stageRegistration } from "../application/stageRegistration";
import type { FormId } from "./types";

// Assets is process-wide. A late StrictMode cleanup must not unload a texture
// already in use by another stage, nor let a new request race an old unload.
const sources = new Map<FormId, { texture: Promise<Texture>; users: number }>();
const unloading = new Map<FormId, Promise<void>>();

function acquireSource(form: FormId) {
  const url = PUBLIC_PET_ATLAS_URLS[form];
  let entry = sources.get(form);
  if (!entry) {
    const texture = Promise.resolve(unloading.get(form)).then(() => Assets.load<Texture>(url));
    entry = { texture, users: 0 };
    sources.set(form, entry);
  }
  const source = entry;
  source.users++;
  return {
    form,
    texture: source.texture,
    release() {
      if (--source.users > 0) return;
      sources.delete(form);
      const done = source.texture.then(() => Assets.unload(url)).catch(() => undefined);
      unloading.set(form, done);
      void done.then(() => {
        if (unloading.get(form) === done) unloading.delete(form);
      });
    },
  };
}

interface Atlas {
  source: ReturnType<typeof acquireSource>;
  texture?: Texture;
}

/** A passive draw target: loading and resize invalidate it, never advance time. */
export function createPixiAtlas(host: HTMLDivElement, invalidate: () => void) {
  let disposed = false;
  let contextLost = false;
  let started = false;
  let app: Application | undefined;
  let sprite: Sprite | undefined;
  let observer: ResizeObserver | undefined;
  let requested: FormId | undefined;
  let loading: Atlas | undefined;
  let displayed: Atlas | undefined;
  let lastFrame: Texture | undefined;
  const frames = new Map<string, Texture>();

  const onLost = (event: Event) => {
    event.preventDefault();
    contextLost = true;
    lastFrame = undefined;
    hide();
    invalidate();
  };
  const onRestored = () => {
    contextLost = false;
    invalidate();
  };
  function hide() {
    if (app) app.canvas.style.visibility = "hidden";
  }

  function dispose() {
    disposed = true;
    observer?.disconnect();
    if (app) {
      app.canvas.removeEventListener("webglcontextlost", onLost);
      app.canvas.removeEventListener("webglcontextrestored", onRestored);
      app.destroy(true, { children: true });
      app = undefined;
    }
    releaseInactiveFrameTextures(frames, null);
    loading?.source.release();
    displayed?.source.release();
    loading = displayed = undefined;
  }

  async function init() {
    try {
      const instance = new Application();
      await instance.init({
        antialias: true,
        backgroundAlpha: 0,
        preference: "webgl",
        autoStart: false,
        gcActive: false,
        resolution: Math.min(window.devicePixelRatio || 1, 2),
      });
      if (disposed) {
        instance.destroy(true, { children: true });
        return;
      }
      app = instance;
      // Pixi v8 registers its own interaction and GC listeners on Ticker.system
      // even with autoStart:false. React owns input and we release every atlas
      // explicitly, so detach these two listeners on this instance only.
      // setTargetElement documents null for detaching even though its d.ts omits it.
      instance.renderer.events?.setTargetElement(null!);
      instance.renderer.scheduler?.destroy();
      const canvas = instance.canvas;
      canvas.setAttribute("aria-hidden", "true");
      canvas.style.visibility = "hidden";
      canvas.addEventListener("webglcontextlost", onLost);
      canvas.addEventListener("webglcontextrestored", onRestored);
      host.appendChild(canvas);
      sprite = new Sprite();
      sprite.anchor.set(0.5);
      instance.stage.addChild(sprite);
      if (typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(invalidate);
        observer.observe(host);
      }
    } catch {
      dispose();
    }
    invalidate();
  }

  function request(form: FormId) {
    if (disposed || requested === form) return;
    if (!started) {
      started = true;
      void Promise.resolve().then(() => { if (!disposed) return init(); });
    }
    if (!app) return;
    requested = form;
    loading?.source.release();
    loading = undefined;
    if (displayed?.source.form === form) return;
    const candidate: Atlas = { source: acquireSource(form) };
    loading = candidate;
    void candidate.source.texture.then((texture) => {
      if (loading !== candidate) return;
      if (texture.width !== CODEX_V2_ATLAS.width || texture.height !== CODEX_V2_ATLAS.height) {
        loading = undefined;
        candidate.source.release();
      } else {
        candidate.texture = texture;
      }
      invalidate();
    }, () => {
      if (loading !== candidate) return;
      loading = undefined;
      candidate.source.release();
      invalidate();
    });
  }

  function paint(form: FormId, frame: FrameRect): boolean {
    const atlas = loading?.source.form === form ? loading : displayed;
    if (!app || !sprite || contextLost || atlas?.source.form !== form || !atlas.texture) return false;

    try {
      const key = `${form}:${frame.x}:${frame.y}`;
      let texture = frames.get(key);
      if (!texture) {
        texture = new Texture({
          source: atlas.texture.source,
          frame: new Rectangle(frame.x, frame.y, frame.width, frame.height),
        });
        frames.set(key, texture);
      }
      const width = Math.max(1, Math.round(host.clientWidth));
      const height = Math.max(1, Math.round(host.clientHeight));
      const resize = app.screen.width !== width || app.screen.height !== height;
      if (resize) app.renderer.resize(width, height);
      if (resize || texture !== lastFrame) {
        sprite.texture = texture;
        const factor = resolvePetStageScale(width, height);
        const { scale, offsetY } = stageRegistration(form);
        sprite.position.set(width / 2, height / 2 + offsetY * factor);
        sprite.scale.set(scale * factor);
        app.renderer.render(app.stage);
        lastFrame = texture;
      }
      // Keep the previous source alive until the new frame has been painted.
      if (displayed !== atlas) {
        releaseInactiveFrameTextures(frames, form);
        displayed?.source.release();
        displayed = atlas;
        loading = undefined;
      }
      if (app.canvas.style.visibility !== "visible") app.canvas.style.visibility = "visible";
      return true;
    } catch {
      hide();
      dispose();
      return false;
    }
  }

  return {
    request, paint, hide, dispose,
    showing: () => app?.canvas.style.visibility === "visible",
    unavailable: (form: FormId) => disposed || contextLost
      || (requested === form && !loading && displayed?.source.form !== form),
  };
}
