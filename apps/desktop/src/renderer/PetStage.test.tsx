import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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
  it("completes only after the loaded fallback actually plays its terminal frame", async () => {
    vi.useFakeTimers();
    const complete = vi.fn();
    const callbacks = { onActivate: vi.fn(), onDragStart: vi.fn(), onDragMove: vi.fn(), onDragEnd: vi.fn(), onReady: vi.fn() };
    const { container } = render(<PetStage form="child-remiel" activity="IDLE" presenceState="hovering" dragDirection="right" reducedMotion={false} onAnimationComplete={complete} {...callbacks} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    expect(complete).not.toHaveBeenCalled();
    const image = container.querySelector('[data-atlas-preload]')!;
    Object.defineProperties(image, { naturalWidth: { value: 1536 }, naturalHeight: { value: 2288 } });
    fireEvent.load(image);
    await act(async () => { await vi.advanceTimersByTimeAsync(839); });
    expect(complete).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(complete).toHaveBeenCalledExactlyOnceWith(0);
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it("requires six pixels of reversal before changing drag animation direction", () => {
    const { stage, onDragMove } = renderDragStage();
    fireEvent.pointerDown(stage, { pointerId: 1, button: 0, screenX: 100, screenY: 100 });
    fireEvent.pointerMove(stage, { pointerId: 1, screenX: 120, screenY: 100 });
    fireEvent.pointerMove(stage, { pointerId: 1, screenX: 117, screenY: 100 });
    expect(onDragMove).toHaveBeenLastCalledWith(-3, 0, "right");
    fireEvent.pointerMove(stage, { pointerId: 1, screenX: 114, screenY: 100 });
    expect(onDragMove).toHaveBeenLastCalledWith(-3, 0, "left");
  });
  it("pets once after a steady hold, suppresses its click and keeps keyboard activation", async () => {
    vi.useFakeTimers();
    const { stage, onPetting, onActivate, onDragStart } = renderDragStage();
    fireEvent.pointerDown(stage, { pointerId: 8, button: 0, screenX: 100, screenY: 100 });
    fireEvent.pointerMove(stage, { pointerId: 8, screenX: 103, screenY: 104 });
    await act(() => vi.advanceTimersByTimeAsync(449));
    expect(onPetting).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(onPetting).toHaveBeenCalledTimes(1);
    await act(() => vi.advanceTimersByTimeAsync(900));
    fireEvent.pointerUp(stage, { pointerId: 8 });
    fireEvent.click(stage);
    expect(onPetting).toHaveBeenCalledTimes(1);
    expect(onActivate).not.toHaveBeenCalled();
    expect(onDragStart).not.toHaveBeenCalled();
    fireEvent.keyDown(stage, { key: "Enter" });
    expect(onActivate).toHaveBeenCalledTimes(1);
    fireEvent.pointerDown(stage, { pointerId: 9, button: 0, screenX: 100, screenY: 100 });
    fireEvent.pointerUp(stage, { pointerId: 9 });
    fireEvent.click(stage);
    expect(onActivate).toHaveBeenCalledTimes(2);
  });

  it("lets only the first pointer pet, then drag without starting a second hold", async () => {
    vi.useFakeTimers();
    const { stage, onPetting, onActivate, onDragMove, onDragEnd } = renderDragStage();
    fireEvent.pointerDown(stage, { pointerId: 1, button: 0, screenX: 100, screenY: 100 });
    fireEvent.pointerDown(stage, { pointerId: 2, button: 0, screenX: 200, screenY: 200 });
    fireEvent.pointerCancel(stage, { pointerId: 2 });
    await act(() => vi.advanceTimersByTimeAsync(450));
    expect(onPetting).toHaveBeenCalledTimes(1);
    fireEvent.pointerMove(stage, { pointerId: 1, screenX: 94, screenY: 100 });
    expect(onDragMove).toHaveBeenCalledExactlyOnceWith(-6, 0, "left");
    fireEvent.pointerUp(window, { pointerId: 1 });
    fireEvent.click(stage);
    expect(onDragEnd).toHaveBeenCalledTimes(1);
    expect(onActivate).not.toHaveBeenCalled();
  });

  it.each(["up", "cancel", "lost", "blur", "escape", "hide", "drag", "unmount"])(
    "cancels a pending hold on %s", async (reason) => {
      vi.useFakeTimers();
      const { stage, onPetting, unmount } = renderDragStage();
      fireEvent.pointerDown(stage, { pointerId: 2, button: 0, screenX: 10, screenY: 10 });
      await act(() => vi.advanceTimersByTimeAsync(400));
      if (reason === "up") fireEvent.pointerUp(window, { pointerId: 2 });
      if (reason === "cancel") fireEvent.pointerCancel(stage, { pointerId: 2 });
      if (reason === "lost") fireEvent.lostPointerCapture(stage, { pointerId: 2 });
      if (reason === "blur") fireEvent(window, new Event("blur"));
      if (reason === "escape") fireEvent.keyDown(window, { key: "Escape" });
      if (reason === "hide") {
        const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
        fireEvent(document, new Event("visibilitychange"));
        hidden.mockRestore();
      }
      if (reason === "drag") fireEvent.pointerMove(stage, { pointerId: 2, screenX: 16, screenY: 10 });
      if (reason === "unmount") unmount();
      await act(() => vi.advanceTimersByTimeAsync(100));
      expect(onPetting).not.toHaveBeenCalled();
    },
  );

  function renderDragStage() {
    const callbacks = { onActivate: vi.fn(), onPetting: vi.fn(), onDragStart: vi.fn(), onDragMove: vi.fn(), onDragEnd: vi.fn(), onReady: vi.fn() };
    const { unmount } = render(<PetStage form="child-remiel" activity="IDLE" dragDirection="right" reducedMotion={false} {...callbacks} />);
    const stage = screen.getByRole("button", { name: /蕾缪乐桌宠/ });
    return { stage, unmount, ...callbacks };
  }

  it.each(["lostpointercapture", "blur", "hidden", "escape", "released-buttons"])("ends interrupted dragging exactly once: %s", (interruption) => {
    const { stage, onDragEnd, onDragMove, onActivate } = renderDragStage();
    fireEvent.pointerDown(stage, { pointerId: 8, button: 0, screenX: 100, screenY: 100 });
    fireEvent.pointerMove(stage, { pointerId: 8, screenX: 120, screenY: 100 });
    if (interruption === "lostpointercapture") fireEvent.lostPointerCapture(stage, { pointerId: 8 });
    if (interruption === "blur") fireEvent(window, new Event("blur"));
    if (interruption === "escape") fireEvent.keyDown(window, { key: "Escape" });
    if (interruption === "released-buttons") fireEvent.pointerMove(stage, { pointerId: 8, pointerType: "mouse", buttons: 0, screenX: 130, screenY: 100 });
    if (interruption === "hidden") {
      const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
      try {
        fireEvent(document, new Event("visibilitychange"));
      } finally {
        hidden.mockRestore();
      }
    }
    expect(onDragEnd).toHaveBeenCalledTimes(1);
    fireEvent.pointerUp(stage, { pointerId: 8 });
    fireEvent.pointerMove(stage, { pointerId: 8, screenX: 150, screenY: 100 });
    expect(onDragEnd).toHaveBeenCalledTimes(1);
    expect(onDragMove).toHaveBeenCalledTimes(1);
    fireEvent.click(stage);
    expect(onActivate).not.toHaveBeenCalled();
    // An explicit new click/drag must work after recovery.
    fireEvent.pointerDown(stage, { pointerId: 9, button: 0, screenX: 100, screenY: 100 });
    fireEvent.pointerMove(stage, { pointerId: 9, screenX: 80, screenY: 100 });
    expect(onDragMove).toHaveBeenLastCalledWith(-20, 0, "left");
    fireEvent.pointerUp(stage, { pointerId: 9 });
    expect(onDragEnd).toHaveBeenCalledTimes(2);
  });

  it("falls back to window events when pointer capture is unavailable", () => {
    const { stage, onDragMove, onDragEnd } = renderDragStage();
    stage.setPointerCapture = vi.fn(() => { throw new DOMException("capture unavailable", "NotFoundError"); });
    fireEvent.pointerDown(stage, { pointerId: 8, button: 0, screenX: 100, screenY: 100 });
    fireEvent.pointerMove(window, { pointerId: 8, screenX: 120, screenY: 100 });
    expect(onDragMove).toHaveBeenLastCalledWith(20, 0, "right");
    fireEvent.pointerUp(window, { pointerId: 8 });
    expect(onDragEnd).toHaveBeenCalledTimes(1);
  });

  it("ignores a second pointer and releases even if native capture release fails", () => {
    const { stage, onDragMove, onDragEnd } = renderDragStage();
    stage.hasPointerCapture = vi.fn(() => true);
    stage.releasePointerCapture = vi.fn(() => { throw new DOMException("already lost", "NotFoundError"); });
    fireEvent.pointerDown(stage, { pointerId: 8, button: 0, screenX: 100, screenY: 100 });
    fireEvent.pointerDown(stage, { pointerId: 9, button: 0, screenX: 300, screenY: 300 });
    fireEvent.pointerMove(stage, { pointerId: 8, screenX: 120, screenY: 100 });
    expect(onDragMove).toHaveBeenLastCalledWith(20, 0, "right");
    fireEvent.pointerUp(stage, { pointerId: 8 });
    expect(onDragEnd).toHaveBeenCalledTimes(1);
  });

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
