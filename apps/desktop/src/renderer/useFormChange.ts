import { CODEX_V2_ATLAS } from "@apulupie/animation-runtime";
import type { PetForm } from "@apulupie/contracts";
import { useCallback, useEffect, useRef, useState } from "react";
import { PUBLIC_PET_ATLAS_URLS } from "./petAtlas";

type Pending = { image: HTMLImageElement; target: PetForm; timeout: number };

/** A selection is a request, not a change of persona until its sheet is ready.
 * Keep only the most recent decoder; the state machine still decides what is legal.
 */
export function useFormChange(commit: (form: PetForm) => void, report: (msg:string|null)=>void) {
  const active = useRef<Pending | null>(null);
  const [pending, setPending] = useState<PetForm | null>(null);
  const dispose = useCallback(() => {
    const request = active.current;
    if (!request) return;
    active.current = null;
    window.clearTimeout(request.timeout);
    request.image.removeAttribute?.("src");
  }, []);
  useEffect(() => dispose, [dispose]);
  const cancel = useCallback(() => {
    dispose();
    setPending(null);
  }, [dispose]);

  const select = useCallback((target: PetForm) => {
    if (active.current?.target === target) return;
    cancel();
    const img = new Image();
    if (typeof img.decode !== "function") {
      commit(target); // older engines still have the stage's load/error guards
      return;
    }
    const request:Pending = { image:img, target, timeout:0 };
    active.current = request;
    setPending(target);
    const fail = () => {
      if (active.current !== request) return;
      cancel();
      report("这套新衣服还没准备好，已保留当前形态。再点一次即可重试。");
    };
    request.timeout = window.setTimeout(fail, 4000);
    img.src = PUBLIC_PET_ATLAS_URLS[target];
    void img.decode().then(() => {
      if (active.current !== request) return;
      if (img.naturalWidth !== CODEX_V2_ATLAS.width || img.naturalHeight !== CODEX_V2_ATLAS.height) {
        fail();
        return;
      }
      active.current = null;
      window.clearTimeout(request.timeout);
      setPending(null);
      commit(target);
    }, fail);
  }, [cancel, commit, report]);
  return {pending, select, cancel};
}
