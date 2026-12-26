import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useLocalGaze } from "./useLocalGaze";

const point = (x: number, y: number) => ({ x, y });

afterEach(() => vi.useRealTimers());

describe("Short, local-only gaze", () => {
  it("keeps a small apple's visible eye, not its taller stage, as the pivot", () => {
    vi.useFakeTimers();
    const { result, unmount } = renderHook(() => useLocalGaze("apple-remiel", true));
    act(() => result.current.observe(point(-15, 61)));
    act(() => vi.advanceTimersByTime(65));
    expect(result.current.angle).toBeNull();
    act(() => result.current.observe(point(60, 61)));
    act(() => vi.advanceTimersByTime(65));
    expect(result.current.angle).toBe("090");
    unmount();
  });
  it("uses the face as pivot, ignores jitter and rests after curiosity fades", () => {
    vi.useFakeTimers();
    const { result, unmount } = renderHook(() => useLocalGaze("new-covenant-angel", true));
    act(() => result.current.observe(point(0, -70)));
    expect(result.current.angle).toBe(null);
    act(() => result.current.observe(point(70, -70)));
    act(() => vi.advanceTimersByTime(70));
    expect(result.current.angle).toBe("090");
    act(() => result.current.observe(point(70, -68)));
    act(() => vi.advanceTimersByTime(2400));
    expect(result.current.angle).toBe(null);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("turns by the short arc and never schedules a perpetual idle loop", () => {
    vi.useFakeTimers();
    const { result, rerender, unmount } = renderHook(
      ({allow}) => useLocalGaze("apple-remiel", allow), { initialProps:{allow:true} });
    act(() => result.current.observe(point(-15 - 40, 61 - 104)));
    act(() => vi.advanceTimersByTime(75));
    expect(result.current.angle).toBe("337.5");
    act(() => result.current.observe(point(-15 + 80, 61 - 76)));
    act(() => vi.advanceTimersByTime(65));
    expect(result.current.angle).toBe("000");
    act(() => vi.advanceTimersByTime(500));
    expect(result.current.angle).toBe("045");
    rerender({allow:false});
    expect(result.current.angle).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
    rerender({allow:true});
    expect(result.current.angle).toBeNull();
    unmount();
  });

  it("lets a short hello finish without tracking outside, stops on leave or a form change", () => {
    vi.useFakeTimers();
    const { result, rerender, unmount } = renderHook(({ form }: {form:"child-remiel"|"apple-remiel"}) =>
      useLocalGaze(form, true), {initialProps:{form:"child-remiel" as "child-remiel"|"apple-remiel"}});
    act(() => result.current.observe(point(-78,-70)));
    act(() => vi.advanceTimersByTime(100));
    expect(result.current.angle).toBe("270");
    act(() => result.current.observe(null));
    expect(result.current.angle).toBeNull();
    act(() => result.current.observe(point(-78,-70)));
    act(() => vi.advanceTimersByTime(100));
    rerender({form:"apple-remiel"});
    expect(result.current.angle).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
    unmount();
  });
});
