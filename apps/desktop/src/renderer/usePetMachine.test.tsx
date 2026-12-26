import { act, renderHook } from "@testing-library/react";
import { StrictMode } from "react";
import { describe, expect, it } from "vitest";
import { usePetMachine } from "./usePetMachine";

describe("Companion lifecycle", () => {
  it("uses saved form, lock and quietness on the very first render, not after a paint", () => {
    const painted: string[] = [];
    const { result, unmount } = renderHook(() => {
      const model = usePetMachine({form:"apple-remiel", formLocked:true, presenceMode:"quiet"});
      painted.push([model.form,model.presenceMode,model.formLocked].join("/"));
      return model;
    }, {wrapper: StrictMode});
    expect(painted[0]).toBe("apple-remiel/quiet/true");
    act(() => result.current.actor.send({type:"user.form.select",form:"child-remiel"}));
    expect(result.current.form).toBe("apple-remiel");
    expect(result.current.machineNotice).toContain("锁定");
    unmount();
  });

  it("isolates remounts and stops old actors without breaking a StrictMode effect replay", async () => {
    const {result, unmount} = renderHook(() => usePetMachine({}), {wrapper:StrictMode});
    const old = result.current.actor;
    await act(async () => { await Promise.resolve(); });
    act(() => old.send({type:"user.form.select",form:"child-remiel"}));
    expect(result.current.form).toBe("child-remiel");
    unmount();
    const other = renderHook(() => usePetMachine({}));
    await act(async () => { await Promise.resolve(); });
    expect(other.result.current.actor).not.toBe(old);
    expect(other.result.current.form).toBe("new-covenant-angel");
    expect(old.getSnapshot().status).toBe("stopped");
    other.unmount();
  });
});
