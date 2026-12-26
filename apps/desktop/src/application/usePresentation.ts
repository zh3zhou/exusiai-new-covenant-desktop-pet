import { PresentationController, type PresentationInput } from "@apulupie/animation-runtime";
import { useCallback, useRef, useState } from "react";

export function usePresentation(input: PresentationInput, onCompleted: () => void) {
  const controller = useRef(new PresentationController());
  const [, refresh] = useState(0);
  const callback = useRef(onCompleted);
  callback.current = onCompleted;
  const command = controller.current.update(input);
  const complete = useCallback((sequence: number) => {
    if (!controller.current.complete(sequence)) return;
    callback.current();
    refresh((revision) => revision + 1);
  }, []);
  return { command, complete };
}
