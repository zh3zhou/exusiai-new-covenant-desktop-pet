import { StrictMode } from "react";
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { usePetMachine } from "./usePetMachine";

describe("usePetMachine", () => {
  it("keeps accepting form events after the StrictMode effect cycle", () => {
    const { result } = renderHook(() => usePetMachine({}), {
      wrapper: StrictMode,
    });

    act(() => {
      result.current.actor.send({ type: "user.form.select", form: "child-remiel" });
    });

    expect(result.current.form).toBe("child-remiel");
  });
});
