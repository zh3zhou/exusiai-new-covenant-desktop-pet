import { useCallback, useLayoutEffect, useRef, type DOMAttributes, type RefObject } from "react";

const DRAG_THRESHOLD_PX = 6;
const PET_HOLD_MS = 450;

export interface PetGestureProps {
  dragDirection: "left" | "right";
  onPetting?: () => void;
  onActivate: () => void;
  onHoverStart?: () => void;
  onHoverCancel?: () => void;
  onPointerPresence?: (inside: boolean) => void;
  onLook?: (point: { x: number; y: number } | null) => void;
  onPointerPress?: () => void;
  onDragStart: (direction: "left" | "right") => void;
  onDragMove: (deltaX: number, deltaY: number, direction: "left" | "right") => void;
  onDragEnd: () => void;
}

export function usePetGesture(
  hostRef: RefObject<HTMLDivElement | null>,
  callbacks: PetGestureProps,
): DOMAttributes<HTMLDivElement> {
  const { onActivate, onPointerPresence, onHoverStart, onPointerPress, dragDirection } = callbacks;
  const dragGestureRef = useRef<{
    pointerId: number;
    screenX: number;
    screenY: number;
    direction: "left" | "right";
    started: boolean;
    reversal: number;
    holdTimer?: number;
  } | null>(null);
  const suppressActivateRef = useRef(false);
  const hoverInsideRef = useRef(false);
  const suppressResetTimerRef = useRef<number | null>(null);
  const dragCallbacksRef = useRef(callbacks);
  useLayoutEffect(() => {
    dragCallbacksRef.current = callbacks;
  });
  const finishDrag = useCallback((pointerId?: number) => {
    const gesture = dragGestureRef.current;
    if (!gesture || (pointerId !== undefined && gesture.pointerId !== pointerId)) return;
    // Clear first: releasing capture can synchronously cause another cancellation.
    dragGestureRef.current = null;
    window.clearTimeout(gesture.holdTimer);
    try {
      if (hostRef.current?.hasPointerCapture?.(gesture.pointerId)) {
        hostRef.current.releasePointerCapture(gesture.pointerId);
      }
    } catch {
      // Capture may already have been revoked by the OS/window transition.
    }
    if (gesture.started) dragCallbacksRef.current.onDragEnd();
    if (!suppressActivateRef.current) return;
    if (suppressResetTimerRef.current !== null) window.clearTimeout(suppressResetTimerRef.current);
    suppressResetTimerRef.current = window.setTimeout(() => {
      suppressActivateRef.current = false;
      suppressResetTimerRef.current = null;
    }, 350);
  }, [hostRef]);

  const moveDrag = useCallback((event: Pick<PointerEvent, "pointerId" | "pointerType" | "buttons" | "screenX" | "screenY">) => {
    const gesture = dragGestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    if (event.pointerType === "mouse" && (event.buttons & 1) === 0) {
      finishDrag(event.pointerId);
      return;
    }
    const deltaX = event.screenX - gesture.screenX;
    const deltaY = event.screenY - gesture.screenY;
    if (!Number.isFinite(deltaX) || !Number.isFinite(deltaY)) return;
    if (deltaX === 0 && deltaY === 0) return;
    if (!gesture.started && Math.hypot(deltaX, deltaY) < DRAG_THRESHOLD_PX) return;
    if (!gesture.started && deltaX !== 0) gesture.direction = deltaX < 0 ? "left" : "right";
    else if (deltaX !== 0) {
      const reversing = (deltaX < 0 ? "left" : "right") !== gesture.direction;
      gesture.reversal = reversing ? gesture.reversal + Math.abs(deltaX) : 0;
      if (gesture.reversal >= DRAG_THRESHOLD_PX) {
        gesture.direction = deltaX < 0 ? "left" : "right";
        gesture.reversal = 0;
      }
    }
    gesture.screenX = event.screenX;
    gesture.screenY = event.screenY;
    if (!gesture.started) {
      gesture.started = true;
      window.clearTimeout(gesture.holdTimer);
      dragCallbacksRef.current.onHoverCancel?.();
      suppressActivateRef.current = true;
      dragCallbacksRef.current.onDragStart(gesture.direction);
    }
    dragCallbacksRef.current.onDragMove(deltaX, deltaY, gesture.direction);
  }, [finishDrag]);

  useLayoutEffect(() => {
    const end = (event: PointerEvent) => finishDrag(event.pointerId);
    const cancel = () => finishDrag();
    const visibility = () => { if (document.hidden || document.visibilityState === "hidden") cancel(); };
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") cancel(); };
    // Also receive out-of-stage events if WebView pointer capture is unavailable.
    const outsideMove = (event: PointerEvent) => {
      if (!(event.target instanceof Node) || !hostRef.current?.contains(event.target)) moveDrag(event);
    };
    window.addEventListener("pointermove", outsideMove);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    window.addEventListener("blur", cancel);
    window.addEventListener("keydown", key);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("pointermove", outsideMove);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("keydown", key);
      document.removeEventListener("visibilitychange", visibility);
      window.clearTimeout(dragGestureRef.current?.holdTimer);
      dragGestureRef.current = null;
      if (suppressResetTimerRef.current !== null) window.clearTimeout(suppressResetTimerRef.current);
    };
  }, [finishDrag, hostRef, moveDrag]);

  return {
    onPointerEnter: () => {
      if (hoverInsideRef.current || dragGestureRef.current !== null) return;
      hoverInsideRef.current = true;
      onPointerPresence?.(true);
      onHoverStart?.();
    },
    onPointerLeave: () => {
      hoverInsideRef.current = false;
      onPointerPresence?.(false);
      callbacks.onLook?.(null);
    },
    onPointerDown: (event) => {
      if (event.button !== 0 || dragGestureRef.current !== null) return;
      callbacks.onLook?.(null);
      onPointerPress?.();
      event.preventDefault();
      if (suppressResetTimerRef.current !== null) window.clearTimeout(suppressResetTimerRef.current);
      suppressResetTimerRef.current = null;
      suppressActivateRef.current = false;
      dragGestureRef.current = {
        pointerId: event.pointerId,
        screenX: event.screenX,
        screenY: event.screenY,
        direction: dragDirection,
        started: false,
        reversal: 0,
      };
      const gesture = dragGestureRef.current;
      if (callbacks.onPetting) {
        gesture.holdTimer = window.setTimeout(() => {
          const pet = dragCallbacksRef.current.onPetting;
          if (!pet || gesture !== dragGestureRef.current || gesture.started
            || document.hidden || document.visibilityState === "hidden") return;
          suppressActivateRef.current = true;
          pet();
        }, PET_HOLD_MS);
      }
      try {
        event.currentTarget.setPointerCapture?.(event.pointerId);
      } catch {
        // Window events cover a recoverable capture failure.
      }
    },
    onPointerMove: (event) => {
      if (dragGestureRef.current) { moveDrag(event); return; }
      if (!callbacks.onLook || event.pointerType === "touch" || event.buttons) return;
      const box = event.currentTarget.getBoundingClientRect();
      callbacks.onLook({ x: event.clientX - box.left - box.width / 2, y: event.clientY - box.top - box.height / 2 });
    },
    onPointerUp: (event) => finishDrag(event.pointerId),
    onPointerCancel: (event) => finishDrag(event.pointerId),
    onLostPointerCapture: (event) => finishDrag(event.pointerId),
    onKeyDown: (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        if (!event.repeat) onActivate();
      }
    },
    onClick: () => {
      if (dragGestureRef.current) return;
      if (suppressActivateRef.current) {
        suppressActivateRef.current = false;
        return;
      }
      onActivate();
    },
  };
}
