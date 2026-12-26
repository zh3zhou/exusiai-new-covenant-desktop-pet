import type { ModelResponse, PetForm } from "@apulupie/contracts";
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createHostAdapter, type HostAdapter } from "../adapters/host";
import type { DialogueRouting, ProviderSnapshot } from "../renderer/types";
import { Chat } from "../renderer/Chat";
import { useConversation } from "./useConversation";

function snapshot(overrides: Partial<DialogueRouting> = {}): ProviderSnapshot {
  return {
    profiles: [{
      id: "local", kind: "codex-app-server", displayName: "本地 Codex", protocol: "responses",
      enabled: true, credentialState: "present",
    }],
    routing: { activeProfileId: "local", formModelOverrides: {}, ...overrides },
    busy: false,
  };
}

function setup(overrides: Partial<HostAdapter> = {}) {
  const host: HostAdapter = {
    ...createHostAdapter(),
    runtimeStatus: vi.fn(async () => ({ mode: "codex" as const, connected: true, modelLabel: "Default" })),
    providerSnapshot: vi.fn(async () => snapshot()),
    listProviderModels: vi.fn(async () => []),
    getForegroundContext: vi.fn(async () => ({
      consentId: "one", collectedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 1000).toISOString(),
      foregroundProcess: "example.exe", windowTitle: "temporary", excludedFields: [],
    })),
    releaseContext: vi.fn(async () => {}),
    sendDialogue: vi.fn(async () => null),
    ...overrides,
  };
  const report = vi.fn();
  const hook = renderHook(({ form }: { form: PetForm }) =>
    useConversation(host, form, report, vi.fn(), vi.fn(), vi.fn()),
    { initialProps: { form: "new-covenant-angel" as PetForm } });
  return { ...hook, host, report };
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("one-shot window information", () => {
  it.each([false, true])("removes expired context and blocks unannounced text-only sends (approved: %s)", async approved => {
    vi.useFakeTimers();
    const { result, host, report, unmount } = setup();
    await act(() => result.current.connect());
    act(() => result.current.setMessage("draft"));
    await act(() => result.current.consent.request());
    if (approved) act(() => result.current.consent.approve());
    act(() => { vi.advanceTimersByTime(1000); });
    expect(result.current.consent.preview).toBeNull();
    expect(result.current.consent.approved).toBeNull();
    expect(host.releaseContext).toHaveBeenCalledWith("one");
    expect(report).toHaveBeenLastCalledWith(expect.stringContaining("过期"));
    await act(() => result.current.submit("draft"));
    expect(host.sendDialogue).not.toHaveBeenCalled();
    expect(host.getForegroundContext).toHaveBeenCalledTimes(1);
    expect(result.current.message).toBe("draft");
    act(() => result.current.consent.cancel());
    expect(host.sendDialogue).not.toHaveBeenCalled();
    await act(() => result.current.submit("draft"));
    expect(host.sendDialogue).toHaveBeenCalledWith(expect.objectContaining({ text: "draft", context: undefined }));
    unmount();
    expect(host.releaseContext).toHaveBeenCalledTimes(1);
  });

  it("hides the title and blocks Enter until the expired attachment is explicitly dismissed", async () => {
    vi.useFakeTimers();
    const { result, host } = setup();
    await act(() => result.current.connect());
    act(() => result.current.setMessage("keep this"));
    await act(() => result.current.consent.request());
    act(() => result.current.consent.approve());
    const chat = () => <Chat form="new-covenant-angel" conversation={result.current}
      interact={vi.fn()} interactive activity="IDLE" notice={null} />;
    const { rerender } = render(chat());
    expect(screen.getByText(/temporary/)).toBeTruthy();
    act(() => { vi.advanceTimersByTime(1000); });
    rerender(chat());
    expect(screen.queryByText(/temporary/)).toBeNull();
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter" });
    expect(host.sendDialogue).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /移除过期授权/ }));
    rerender(chat());
    expect(host.sendDialogue).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue("keep this")).toBeTruthy();
    expect((screen.getByRole("button", { name: "发送" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it.each(["approve", "send"])("checks the clock again at %s if timers have not fired", async step => {
    vi.useFakeTimers();
    const { result, host } = setup();
    await act(() => result.current.connect());
    await act(() => result.current.consent.request());
    if (step === "send") act(() => result.current.consent.approve());
    vi.setSystemTime(Date.now() + 1000);
    if (step === "approve") {
      act(() => result.current.consent.approve());
      expect(result.current.consent.approved).toBeNull();
      expect(host.releaseContext).toHaveBeenCalledTimes(1);
    }
    await act(() => result.current.submit("never send"));
    expect(result.current.consent.approved).toBeNull();
    expect(result.current.consent.preview).toBeNull();
    expect(host.releaseContext).toHaveBeenCalledTimes(1);
    expect(host.sendDialogue).not.toHaveBeenCalled();
  });

  it("does not expire a replacement when the previous timer was due", async () => {
    vi.useFakeTimers();
    const { result, host } = setup();
    await act(() => result.current.consent.request());
    act(() => { vi.advanceTimersByTime(500); });
    await act(() => result.current.consent.request());
    act(() => result.current.consent.approve());
    act(() => { vi.advanceTimersByTime(500); });
    expect(result.current.consent.approved?.windowTitle).toBe("temporary");
    expect(host.releaseContext).toHaveBeenCalledTimes(1);
    act(() => { vi.advanceTimersByTime(500); });
    expect(host.releaseContext).toHaveBeenCalledTimes(2);
  });
});

describe("form-specific conversation state", () => {
  it("delivers a late answer only to its original form and keeps one reply per form", async () => {
    let finish!: (value: ModelResponse) => void;
    const pending = new Promise<ModelResponse>(resolve => { finish = resolve; });
    const { result, rerender } = setup({ sendDialogue: vi.fn(() => pending) });
    await act(() => result.current.submit("你好"));
    const original = result.current.reply;
    await act(() => result.current.connect());
    let task!: Promise<void>;
    act(() => { task = result.current.submit("new question"); });
    expect(result.current.answering).toBe(true);
    rerender({ form: "apple-remiel" });
    expect(result.current.answering).toBe(false);
    expect(result.current.reply).toBeNull();
    await act(async () => {
      finish({ schemaVersion: 1, bubbleText: "first form only", detailText: null,
        emotion: "calm", animationHint: "idle", followUps: [] });
      await task;
    });
    expect(result.current.reply).toBeNull();
    act(() => result.current.invalidateRuntime());
    await act(() => result.current.submit("晚安"));
    const apple = result.current.reply;
    expect(apple?.bubbleText).toContain("晚安");
    rerender({ form: "new-covenant-angel" });
    expect(result.current.reply).not.toEqual(original);
    expect(result.current.reply?.bubbleText).toBe("first form only");
    rerender({ form: "apple-remiel" });
    expect(result.current.reply).toEqual(apple);
  });

  it("shows override, global or service default without probing on form switches", async () => {
    const providerSnapshot = vi.fn()
      .mockResolvedValueOnce(snapshot({ defaultModelId: "A", formModelOverrides: { "child-remiel": "B" } }))
      .mockResolvedValueOnce(snapshot());
    const { result, rerender, host } = setup({ providerSnapshot });
    expect(providerSnapshot).not.toHaveBeenCalled();
    expect(host.runtimeStatus).not.toHaveBeenCalled();
    await act(() => result.current.connect());
    expect(result.current.runtime.modelLabel).toBe("A");
    rerender({ form: "child-remiel" });
    expect(result.current.runtime.modelLabel).toBe("B");
    rerender({ form: "apple-remiel" });
    expect(result.current.runtime.modelLabel).toBe("A");
    expect(providerSnapshot).toHaveBeenCalledTimes(1);
    expect(host.runtimeStatus).toHaveBeenCalledTimes(1);
    act(() => result.current.invalidateRuntime());
    expect(result.current.runtime.modelLabel).toBeUndefined();
    await act(() => result.current.connect());
    expect(result.current.runtime.modelLabel).toBe("Default");
    expect(host.listProviderModels).not.toHaveBeenCalled();
  });

  it("does not expose stale model names if a different service is active", async () => {
    const { result } = setup({
      runtimeStatus: vi.fn(async () => ({ mode: "openai" as const, connected: true, modelLabel: "old" })),
    });
    await act(() => result.current.connect());
    expect(result.current.runtime.modelLabel).toBe("OpenAI");
  });

  it("uses a service name if routing is unknown", async () => {
    const { result } = setup({ providerSnapshot: vi.fn().mockRejectedValue(new Error("offline")) });
    await act(() => result.current.connect());
    expect(result.current.runtime).toMatchObject({ connected: true, modelLabel: "Codex" });
  });
});
