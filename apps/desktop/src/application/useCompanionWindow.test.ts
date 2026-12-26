import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { HostAdapter } from "../adapters/host";
import { useCompanionWindow } from "./useCompanionWindow";

it("serializes 200 open/close cycles, never leaking a resize or leaving the shell expanded", async () => {
  let inProgress = 0;
  let peak = 0;
  const changes: boolean[] = [];
  const host = {setDialogueOpen: async (expanded:boolean) => {
    peak = Math.max(peak, ++inProgress);
    await Promise.resolve();
    changes.push(expanded);
    inProgress--;
  }} as unknown as HostAdapter;
  const report = vi.fn();
  const hook = renderHook(() => useCompanionWindow(host, report));
  await act(async () => {
    for(let i=0;i<200;i++) {
      hook.result.current.change(true);
      hook.result.current.change(true);
      hook.result.current.change(false);
    }
  });
  expect(peak).toBe(1);
  expect(changes).toEqual(Array.from({length:400},(_,i)=>i%2===0));
  expect(hook.result.current.open).toBe(false);
  expect(report).not.toHaveBeenCalled();
  hook.unmount();
});
