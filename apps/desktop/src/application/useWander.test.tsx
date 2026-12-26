import { act, cleanup, fireEvent, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useWander } from "./useWander";

afterEach(() => { cleanup(); vi.useRealTimers(); });

it("re-arms after focus without restarting cooldown on every idle reaction", async () => {
  vi.useFakeTimers();
  const host = { beginWander: vi.fn(async () => 1), stepWander: vi.fn(async () => false), cancelWander: vi.fn(async () => undefined) };
  const { rerender } = renderHook(({ eligible }) => useWander(host, eligible), { initialProps: { eligible: true } });
  await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
  rerender({ eligible: false });
  rerender({ eligible: true });
  await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
  fireEvent(window, new Event("blur"));
  await act(async () => { await vi.advanceTimersByTimeAsync(40_000); });
  expect(host.beginWander).not.toHaveBeenCalled();
  fireEvent(window, new Event("focus"));
  await act(async () => { await vi.advanceTimersByTimeAsync(1); });
  expect(host.beginWander).toHaveBeenCalledTimes(1);
});
