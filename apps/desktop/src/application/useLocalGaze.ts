import { LOOK_ANGLES, type LookAngle } from "@apulupie/animation-runtime";
import type { PetForm } from "@apulupie/contracts";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { resolveGaze } from "./gaze";

import { stageEyePoint } from "./stageRegistration";

type Point = { x: number; y: number };

export function useLocalGaze(form: PetForm, enabled: boolean) {
  const [angle, setAngle] = useState<LookAngle | null>(null);
  const current = useRef<LookAngle | null>(null);
  const target = useRef<LookAngle | null>(null);
  const turn = useRef<number | undefined>(undefined);
  const rest = useRef<number | undefined>(undefined);

  const reset = useCallback(() => {
    window.clearTimeout(turn.current);
    window.clearTimeout(rest.current);
    turn.current = rest.current = undefined;
    current.current = target.current = null;
    setAngle(null);
  }, []);

  useLayoutEffect(() => {
    reset();
    return () => {
      window.clearTimeout(turn.current);
      window.clearTimeout(rest.current);
    };
  }, [form, enabled, reset]);

  const observe = useCallback((point: Point | null) => {
    if (!point || !enabled) { reset(); return; }
    const eye = stageEyePoint(form);
    const next = resolveGaze(point.x - eye.x, point.y - eye.y, target.current);
    if (target.current === next) return;
    if (!next) { reset(); return; }

    target.current = next;
    window.clearTimeout(rest.current);
    rest.current = window.setTimeout(reset, form === "apple-remiel" ? 1350 : 1950);

    // Coalesce pointer events and walk the short arc across the 337.5° seam.
    // After arrival the player paints a still cell, with no recurring ticks.
    function step() {
      turn.current = undefined;
      const to = target.current;
      if (!to) return;
      const from = current.current;
      let pose = to;
      if (from !== null && from !== to) {
        const origin = LOOK_ANGLES.indexOf(from);
        const distance = (LOOK_ANGLES.indexOf(to) - origin + 16) % 16;
        pose = LOOK_ANGLES[(origin + (distance > 8 ? 15 : 1)) % 16];
      }
      current.current = pose;
      setAngle(pose);
      if (pose !== to) turn.current = window.setTimeout(step, 56);
    }
    turn.current ??= window.setTimeout(step, 56);
  }, [enabled, form, reset]);

  return { angle: enabled ? angle : null, observe, reset };
}
