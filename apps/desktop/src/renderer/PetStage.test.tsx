import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("pixi.js", () => ({
  Application: class {
    async init() {
      throw new Error("synthetic WebGL initialization failure");
    }
  },
  Assets: {},
  Container: class {},
  Graphics: class {},
  Rectangle: class {},
  Sprite: class {},
  Texture: class {},
}));

import { PetStage } from "./PetStage";

afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

describe("PetStage startup recovery", () => {
  it("keeps an inline pet visible when both Pixi and the public atlas fail", async () => {
    const onReady = vi.fn();
    render(
      <PetStage
        form="new-covenant-angel"
        activity="IDLE"
        dragDirection="right"
        reducedMotion={false}
        onActivate={vi.fn()}
        onDragStart={vi.fn()}
        onDragMove={vi.fn()}
        onDragEnd={vi.fn()}
        onReady={onReady}
      />,
    );

    const stage = screen.getByRole("button", { name: /蕾缪乐桌宠/ });
    expect(stage.getAttribute("data-renderer-mode")).toBe("static-loading");
    const fallback = stage.querySelector<HTMLElement>(".pet-static-fallback");
    expect(fallback).not.toBeNull();
    const atlas = stage.querySelector<HTMLImageElement>(".pet-static-atlas-crop img");
    expect(atlas?.getAttribute("src")).toContain(
      "/pets/exusiai-new-covenant/spritesheet.webp",
    );
    expect(stage.querySelector('[data-last-resort="true"]')).toBeNull();

    fireEvent.error(atlas!);
    expect(stage.getAttribute("data-renderer-mode")).toBe("emergency");
    expect(stage.getAttribute("data-static-atlas-status")).toBe("error");
    expect(stage.querySelector('[data-last-resort="true"]')).not.toBeNull();
    await waitFor(() => expect(onReady).toHaveBeenCalledTimes(1));
  });

  it("promotes a correctly sized public atlas after its load event", async () => {
    render(
      <PetStage
        form="child-remiel"
        activity="IDLE"
        dragDirection="right"
        reducedMotion={false}
        onActivate={vi.fn()}
        onDragStart={vi.fn()}
        onDragMove={vi.fn()}
        onDragEnd={vi.fn()}
        onReady={vi.fn()}
      />,
    );

    const stage = screen.getByRole("button", { name: /蕾缪乐桌宠/ });
    const atlas = stage.querySelector<HTMLImageElement>(".pet-static-atlas-crop img")!;
    Object.defineProperties(atlas, {
      naturalWidth: { value: 1536 },
      naturalHeight: { value: 2288 },
    });
    fireEvent.load(atlas);

    await waitFor(() => expect(stage.getAttribute("data-renderer-mode")).toBe("static-atlas"));
    expect(stage.querySelector(".pet-static-fallback")?.classList.contains("is-atlas-ready")).toBe(true);
  });

  it("rejects a loaded atlas with unexpected v2 dimensions", () => {
    render(
      <PetStage
        form="apple-remiel"
        activity="IDLE"
        dragDirection="right"
        reducedMotion={false}
        onActivate={vi.fn()}
        onDragStart={vi.fn()}
        onDragMove={vi.fn()}
        onDragEnd={vi.fn()}
        onReady={vi.fn()}
      />,
    );

    const stage = screen.getByRole("button", { name: /蕾缪乐桌宠/ });
    const atlas = stage.querySelector<HTMLImageElement>(".pet-static-atlas-crop img")!;
    Object.defineProperties(atlas, {
      naturalWidth: { value: 192 },
      naturalHeight: { value: 208 },
    });
    fireEvent.load(atlas);

    expect(stage.getAttribute("data-renderer-mode")).toBe("emergency");
  });

  it("reports sustained left and right movement until pointer release", () => {
    const onDragStart = vi.fn();
    const onDragMove = vi.fn();
    const onDragEnd = vi.fn();
    render(
      <PetStage
        form="new-covenant-angel"
        activity="IDLE"
        dragDirection="right"
        reducedMotion={false}
        onActivate={vi.fn()}
        onDragStart={onDragStart}
        onDragMove={onDragMove}
        onDragEnd={onDragEnd}
        onReady={vi.fn()}
      />,
    );

    const stage = screen.getByRole("button", { name: /蕾缪乐桌宠/ });
    fireEvent.pointerDown(stage, { pointerId: 7, button: 0, clientX: 100, clientY: 100, screenX: 100, screenY: 100 });
    fireEvent.pointerMove(stage, { pointerId: 7, clientX: 90, clientY: 100, screenX: 90, screenY: 100 });
    expect(onDragStart).toHaveBeenCalledWith("left");
    expect(onDragMove).toHaveBeenLastCalledWith(-10, 0, "left");

    fireEvent.pointerMove(stage, { pointerId: 7, clientX: 112, clientY: 100, screenX: 112, screenY: 100 });
    expect(onDragMove).toHaveBeenLastCalledWith(22, 0, "right");

    fireEvent.pointerUp(stage, { pointerId: 7 });
    expect(onDragEnd).toHaveBeenCalledTimes(1);
  });

  it("animates the decoded static atlas while dragging and switches direction rows", async () => {
    vi.useFakeTimers();
    const view = render(
      <PetStage
        form="new-covenant-angel"
        activity="DRAGGING"
        dragDirection="right"
        reducedMotion={false}
        onActivate={vi.fn()}
        onDragStart={vi.fn()}
        onDragMove={vi.fn()}
        onDragEnd={vi.fn()}
        onReady={vi.fn()}
      />,
    );

    const stage = screen.getByRole("button", { name: /蕾缪乐桌宠/ });
    const atlas = stage.querySelector<HTMLImageElement>('[data-atlas-preload="true"]')
      ?? stage.querySelector<HTMLImageElement>(".pet-static-atlas-crop img")!;
    Object.defineProperties(atlas, {
      naturalWidth: { value: 1536 },
      naturalHeight: { value: 2288 },
    });
    fireEvent.load(atlas);

    const crop = stage.querySelector<HTMLElement>(".pet-static-atlas-crop")!;
    const displayedAtlas = stage.querySelector<HTMLImageElement>('[data-atlas-displayed="true"]')
      ?? stage.querySelector<HTMLImageElement>(".pet-static-atlas-crop img")!;
    expect(crop.style.getPropertyValue("--pet-row-y")).toBe("-208px");
    expect(displayedAtlas.style.transform).toContain("translate(0px, -208px)");

    await vi.advanceTimersByTimeAsync(120);
    expect(displayedAtlas.style.transform).toContain("translate(-192px, -208px)");

    view.rerender(
      <PetStage
        form="new-covenant-angel"
        activity="DRAGGING"
        dragDirection="left"
        reducedMotion={false}
        onActivate={vi.fn()}
        onDragStart={vi.fn()}
        onDragMove={vi.fn()}
        onDragEnd={vi.fn()}
        onReady={vi.fn()}
      />,
    );

    await vi.advanceTimersByTimeAsync(0);
    const updatedCrop = stage.querySelector<HTMLElement>(".pet-static-atlas-crop")!;
    expect(updatedCrop.style.getPropertyValue("--pet-row-y")).toBe("-416px");
    const updatedAtlas = stage.querySelector<HTMLImageElement>('[data-atlas-displayed="true"]')
      ?? stage.querySelector<HTMLImageElement>(".pet-static-atlas-crop img")!;
    expect(updatedAtlas.style.transform).toContain("translate(0px, -416px)");
  });

  it("retains the previous decoded atlas until a requested form is fully loaded", async () => {
    const view = render(
      <PetStage
        form="new-covenant-angel"
        activity="IDLE"
        dragDirection="right"
        reducedMotion={false}
        onActivate={vi.fn()}
        onDragStart={vi.fn()}
        onDragMove={vi.fn()}
        onDragEnd={vi.fn()}
        onReady={vi.fn()}
      />,
    );
    const stage = screen.getByRole("button", { name: /蕾缪乐桌宠/ });
    const initial = stage.querySelector<HTMLImageElement>('[data-atlas-preload="true"]')
      ?? stage.querySelector<HTMLImageElement>(".pet-static-atlas-crop img")!;
    Object.defineProperties(initial, {
      naturalWidth: { value: 1536 },
      naturalHeight: { value: 2288 },
    });
    fireEvent.load(initial);

    view.rerender(
      <PetStage
        form="child-remiel"
        activity="IDLE"
        dragDirection="right"
        reducedMotion={false}
        onActivate={vi.fn()}
        onDragStart={vi.fn()}
        onDragMove={vi.fn()}
        onDragEnd={vi.fn()}
        onReady={vi.fn()}
      />,
    );

    const retained = stage.querySelector<HTMLImageElement>('[data-atlas-displayed="true"]');
    expect(retained?.getAttribute("src")).toContain("exusiai-new-covenant");
    const requested = stage.querySelector<HTMLImageElement>('[data-atlas-preload="true"]');
    expect(requested?.getAttribute("src")).toContain("young-exusiai");
  });

  it("keeps a click-sized pointer movement out of drag state", () => {
    const onDragStart = vi.fn();
    render(
      <PetStage
        form="apple-remiel"
        activity="IDLE"
        dragDirection="right"
        reducedMotion={false}
        onActivate={vi.fn()}
        onDragStart={onDragStart}
        onDragMove={vi.fn()}
        onDragEnd={vi.fn()}
        onReady={vi.fn()}
      />,
    );

    const stage = screen.getByRole("button", { name: /蕾缪乐桌宠/ });
    fireEvent.pointerDown(stage, { pointerId: 8, button: 0, clientX: 30, clientY: 30, screenX: 30, screenY: 30 });
    fireEvent.pointerMove(stage, { pointerId: 8, clientX: 33, clientY: 31, screenX: 33, screenY: 31 });
    fireEvent.pointerUp(stage, { pointerId: 8 });
    expect(onDragStart).not.toHaveBeenCalled();
  });

  it("reports one hover entry per pointer boundary and cancels it when dragging starts", () => {
    const onHoverStart = vi.fn();
    const onHoverCancel = vi.fn();
    render(
      <PetStage
        form="child-remiel"
        activity="IDLE"
        dragDirection="right"
        reducedMotion={false}
        onActivate={vi.fn()}
        onHoverStart={onHoverStart}
        onHoverCancel={onHoverCancel}
        onDragStart={vi.fn()}
        onDragMove={vi.fn()}
        onDragEnd={vi.fn()}
        onReady={vi.fn()}
      />,
    );

    const stage = screen.getByRole("button", { name: /蕾缪乐桌宠/ });
    fireEvent.pointerEnter(stage, { pointerId: 11 });
    fireEvent.pointerEnter(stage, { pointerId: 11 });
    expect(onHoverStart).toHaveBeenCalledTimes(1);

    fireEvent.pointerLeave(stage, { pointerId: 11 });
    fireEvent.pointerEnter(stage, { pointerId: 11 });
    expect(onHoverStart).toHaveBeenCalledTimes(2);

    fireEvent.pointerDown(stage, {
      pointerId: 11,
      button: 0,
      screenX: 50,
      screenY: 50,
    });
    fireEvent.pointerMove(stage, {
      pointerId: 11,
      screenX: 60,
      screenY: 50,
    });
    expect(onHoverCancel).toHaveBeenCalledTimes(1);
  });
});
