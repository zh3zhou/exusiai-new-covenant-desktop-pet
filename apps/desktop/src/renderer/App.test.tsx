import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { HostAdapter } from "../adapters/host";
import { App } from "./App";

vi.mock("./PetStage", () => ({
  PetStage: ({
    onActivate,
    onHoverStart,
    onHoverCancel,
    onReady,
    onDragStart,
    onDragMove,
    onDragEnd,
    presenceState,
  }: {
    onActivate: () => void;
    onHoverStart: () => void;
    onHoverCancel: () => void;
    onReady: () => void;
    onDragStart: (direction: "left" | "right") => void;
    onDragMove: (deltaX: number, deltaY: number, direction: "left" | "right") => void;
    onDragEnd: () => void;
    presenceState: string;
  }) => (
    <>
      <button
        type="button"
        data-presence-state={presenceState}
        onClick={onActivate}
        onPointerEnter={onHoverStart}
        onLoad={onReady}
      >测试桌宠</button>
      <button type="button" aria-label="模拟向左拖动" onClick={() => {
        onHoverCancel();
        onDragStart("left");
        onDragMove(-12, 3, "left");
        onDragEnd();
      }}>拖动</button>
    </>
  ),
}));

const PREVIEW = {
  foregroundProcess: "Code.exe",
  windowTitle: "private project",
  collectedAt: new Date().toISOString(),
  consentId: "consent-one-shot",
  excludedFields: ["password", "clipboard"],
  expiresAt: new Date(Date.now() + 60_000).toISOString(),
};

function bridge(overrides: Partial<HostAdapter> = {}): HostAdapter {
  const providerSnapshot = {
    profiles: [
      {
        id: "codex-local",
        displayName: "本地 Codex 登录",
        kind: "codex-app-server" as const,
        protocol: "responses" as const,
        enabled: true,
        credentialState: "present" as const,
      },
    ],
    routing: {
      activeProfileId: "codex-local",
      formModelOverrides: {},
    },
    busy: false,
  };
  return {
    runtimeStatus: vi.fn(async () => ({ mode: "mock" as const, connected: false })),
    providerSnapshot: vi.fn(async () => providerSnapshot),
    saveProviderProfile: vi.fn(async () => providerSnapshot),
    deleteProviderProfile: vi.fn(async () => providerSnapshot),
    setDialogueRouting: vi.fn(async (routing) => ({ ...providerSnapshot, routing })),
    listProviderModels: vi.fn(async () => []),
    probeProvider: vi.fn(async () => providerSnapshot),
    promptProviderCredential: vi.fn(async () => providerSnapshot),
    deleteProviderCredential: vi.fn(async () => providerSnapshot),
    systemLocked: vi.fn(async () => false),
    setAlwaysOnTop: vi.fn(async () => undefined),
    setClickThrough: vi.fn(async () => undefined),
    setDialogueOpen: vi.fn(async () => undefined),
    showWhenReady: vi.fn(async () => undefined),
    moveWindowBy: vi.fn(async () => undefined),
    hideWindow: vi.fn(async () => undefined),
    sendDialogue: vi.fn(async () => null),
    getForegroundContext: vi.fn(async () => PREVIEW),
    releaseContext: vi.fn(async () => undefined),
    subscribeEvents: vi.fn(async () => () => undefined),
    ...overrides,
  };
}

async function openDialogue(): Promise<void> {
  fireEvent.click(screen.getByRole("button", { name: "测试桌宠" }));
  await screen.findByRole("region", { name: "与蕾缪乐对话" });
}

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  delete window.__APULUPIE_HOST__;
  delete window.__REMIEL_HOST__;
  localStorage.clear();
});

describe("App pet-only shell", () => {
  it("plays exactly one hover reaction and permits a new one only after completion", async () => {
    vi.useFakeTimers();
    window.__APULUPIE_HOST__ = bridge();
    render(<App />);

    const pet = screen.getByRole("button", { name: "测试桌宠" });
    expect(pet.getAttribute("data-presence-state")).toBe("settled");

    fireEvent.pointerEnter(pet);
    expect(pet.getAttribute("data-presence-state")).toBe("hovering");
    await act(async () => vi.advanceTimersByTimeAsync(500));

    fireEvent.pointerEnter(pet);
    await act(async () => vi.advanceTimersByTimeAsync(340));
    expect(pet.getAttribute("data-presence-state")).toBe("settled");

    fireEvent.pointerEnter(pet);
    expect(pet.getAttribute("data-presence-state")).toBe("hovering");
    fireEvent.click(screen.getByRole("button", { name: "模拟向左拖动" }));
    expect(pet.getAttribute("data-presence-state")).toBe("settled");
  });

  it("opens provider settings and can explicitly select offline Mock routing", async () => {
    const host = bridge();
    window.__APULUPIE_HOST__ = host;
    render(<App />);

    await openDialogue();
    fireEvent.click(screen.getByRole("button", { name: "模型与连接设置" }));
    await waitFor(() => expect(host.providerSnapshot).toHaveBeenCalledTimes(1));

    fireEvent.change(screen.getByLabelText("当前回答来源"), { target: { value: "mock" } });
    await waitFor(() => expect(host.setDialogueRouting).toHaveBeenCalledWith({
      activeProfileId: "mock",
      defaultModelId: undefined,
      formModelOverrides: {},
    }));
  });

  it("moves the native window incrementally without entering a modal drag loop", async () => {
    const host = bridge();
    window.__APULUPIE_HOST__ = host;
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "模拟向左拖动" }));

    await waitFor(() => expect(host.moveWindowBy).toHaveBeenCalledWith(-12, 3));
  });

  it("keeps Codex lazy, expands on activation, and connects only on request", async () => {
    const host = bridge();
    window.__APULUPIE_HOST__ = host;
    render(<App />);

    expect(host.runtimeStatus).not.toHaveBeenCalled();
    expect(screen.queryByRole("banner")).toBeNull();
    expect(screen.queryByRole("contentinfo")).toBeNull();
    expect(screen.queryByRole("region", { name: "与蕾缪乐对话" })).toBeNull();

    await openDialogue();
    expect(screen.getByRole("region", { name: "与蕾缪乐对话" })).toBeTruthy();
    await waitFor(() => expect(host.setDialogueOpen).toHaveBeenCalledWith(true));
    expect(host.runtimeStatus).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "重新连接 Codex" }));
    await waitFor(() => expect(host.runtimeStatus).toHaveBeenCalledTimes(1));

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("region", { name: "与蕾缪乐对话" })).toBeNull());
    expect(host.setDialogueOpen).toHaveBeenLastCalledWith(false);
  });

  it("serializes rapid dialogue resize requests in the same order as the UI", async () => {
    const releases: Array<() => void> = [];
    const setDialogueOpen = vi.fn(() => new Promise<void>((resolve) => releases.push(resolve)));
    const host = bridge({ setDialogueOpen });
    window.__APULUPIE_HOST__ = host;
    render(<App />);

    await openDialogue();
    fireEvent.click(screen.getByRole("button", { name: "收起对话" }));

    await waitFor(() => expect(setDialogueOpen).toHaveBeenCalledTimes(1));
    expect(setDialogueOpen).toHaveBeenNthCalledWith(1, true);
    releases.shift()?.();
    await waitFor(() => expect(setDialogueOpen).toHaveBeenCalledTimes(2));
    expect(setDialogueOpen).toHaveBeenNthCalledWith(2, false);
    releases.shift()?.();
  });

  it("does not submit Enter while a Chinese IME composition is active", async () => {
    const host = bridge();
    window.__APULUPIE_HOST__ = host;
    render(<App />);

    await openDialogue();
    const input = screen.getByRole("textbox", { name: "发送给蕾缪乐的消息" });
    fireEvent.change(input, { target: { value: "测试" } });
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });

    await Promise.resolve();
    expect(host.sendDialogue).not.toHaveBeenCalled();
  });

  it("uses traditional local Mock immediately until the user explicitly connects", async () => {
    const host = bridge();
    window.__APULUPIE_HOST__ = host;
    render(<App />);

    await openDialogue();
    fireEvent.change(screen.getByRole("textbox", { name: "发送给蕾缪乐的消息" }), {
      target: { value: "继续工作" },
    });
    fireEvent.click(screen.getByRole("button", { name: "发送" }));

    expect((await screen.findByRole("alert")).textContent).toContain("Mock");
    expect(host.sendDialogue).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "重新连接 Codex" })).toBeTruthy();
  });

  it("shows a visible Mock fallback when an explicitly connected Codex request fails", async () => {
    const host = bridge({
      runtimeStatus: vi.fn(async () => ({ mode: "codex" as const, connected: true, modelLabel: "Test Codex" })),
      sendDialogue: vi.fn(async () => Promise.reject(new Error("offline"))),
    });
    window.__APULUPIE_HOST__ = host;
    render(<App />);

    await openDialogue();
    fireEvent.click(screen.getByRole("button", { name: "重新连接 Codex" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "重新连接 Codex" }).textContent).toBe("Test Codex"));
    fireEvent.change(screen.getByRole("textbox", { name: "发送给蕾缪乐的消息" }), {
      target: { value: "继续工作" },
    });
    fireEvent.click(screen.getByRole("button", { name: "发送" }));

    expect((await screen.findByRole("alert")).textContent).toContain("Mock");
    expect(host.sendDialogue).toHaveBeenCalledTimes(1);
  });

  it("renders a schema-valid Codex reply in the dialogue bubble", async () => {
    const host = bridge({
      runtimeStatus: vi.fn(async () => ({ mode: "codex" as const, connected: true, modelLabel: "Test Codex" })),
      sendDialogue: vi.fn(async () => ({
        schemaVersion: 1,
        bubbleText: "Codex 连接与结构化回复正常。",
        detailText: null,
        emotion: "calm",
        animationHint: "idle",
        followUps: [],
      })),
    });
    window.__APULUPIE_HOST__ = host;
    render(<App />);

    await openDialogue();
    fireEvent.click(screen.getByRole("button", { name: "重新连接 Codex" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "重新连接 Codex" }).textContent).toBe("Test Codex"));
    fireEvent.change(screen.getByRole("textbox", { name: "发送给蕾缪乐的消息" }), {
      target: { value: "连接测试" },
    });
    fireEvent.click(screen.getByRole("button", { name: "发送" }));

    expect(await screen.findByText("Codex 连接与结构化回复正常。")).toBeTruthy();
    expect(host.sendDialogue).toHaveBeenCalledWith(expect.objectContaining({ text: "连接测试" }));
  });

  it("rejects authority fields and never renders an invalid Codex reply", async () => {
    const host = bridge({
      runtimeStatus: vi.fn(async () => ({ mode: "codex" as const, connected: true, modelLabel: "Test Codex" })),
      sendDialogue: vi.fn(async () => ({
        schemaVersion: 1,
        bubbleText: "恶意回复：已替你切换形态。",
        detailText: null,
        emotion: "calm",
        animationHint: "idle",
        followUps: [],
        form: "apple-remiel",
      })),
    });
    window.__APULUPIE_HOST__ = host;
    render(<App />);

    await openDialogue();
    fireEvent.click(screen.getByRole("button", { name: "重新连接 Codex" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "重新连接 Codex" }).textContent).toBe("Test Codex"));
    fireEvent.change(screen.getByRole("textbox", { name: "发送给蕾缪乐的消息" }), {
      target: { value: "不要接受越权字段" },
    });
    fireEvent.click(screen.getByRole("button", { name: "发送" }));

    expect(await screen.findByText("这次回复没有通过安全校验，我先保留在本地 Mock 模式。")).toBeTruthy();
    expect(screen.queryByText("恶意回复：已替你切换形态。")).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("Schema 校验");
  });
});

describe("App context consent", () => {
  it("releases a prepared preview when the user cancels", async () => {
    const host = bridge();
    window.__APULUPIE_HOST__ = host;
    render(<App />);

    await openDialogue();
    fireEvent.click(screen.getByRole("button", { name: "读取窗口预览" }));
    expect(await screen.findByRole("dialog", { name: "发送前确认窗口信息" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "取消" }));

    await waitFor(() => expect(host.releaseContext).toHaveBeenCalledWith(PREVIEW.consentId));
  });

  it("consumes authorization before awaiting a failing dialogue and requests cleanup", async () => {
    const host = bridge({
      runtimeStatus: vi.fn(async () => ({ mode: "codex" as const, connected: true, modelLabel: "Test Codex" })),
      sendDialogue: vi.fn(async () => Promise.reject(new Error("offline"))),
    });
    window.__APULUPIE_HOST__ = host;
    render(<App />);

    await openDialogue();
    fireEvent.click(screen.getByRole("button", { name: "重新连接 Codex" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "重新连接 Codex" }).textContent).toBe("Test Codex"));
    fireEvent.click(screen.getByRole("button", { name: "读取窗口预览" }));
    fireEvent.click(await screen.findByRole("button", { name: "同意加入下一条消息" }));
    fireEvent.change(screen.getByRole("textbox", { name: "发送给蕾缪乐的消息" }), {
      target: { value: "检查这个窗口" },
    });
    fireEvent.click(screen.getByRole("button", { name: "发送" }));

    await waitFor(() => expect(host.sendDialogue).toHaveBeenCalledTimes(1));
    expect(host.sendDialogue).toHaveBeenCalledWith(expect.objectContaining({ context: PREVIEW }));
    expect(screen.queryByText(/已授权一次/)).toBeNull();
    await waitFor(() => expect(host.releaseContext).toHaveBeenCalledWith(PREVIEW.consentId));
  });

  it("releases unused one-shot context when the message stays in local Mock", async () => {
    const host = bridge();
    window.__APULUPIE_HOST__ = host;
    render(<App />);

    await openDialogue();
    fireEvent.click(screen.getByRole("button", { name: "读取窗口预览" }));
    fireEvent.click(await screen.findByRole("button", { name: "同意加入下一条消息" }));
    fireEvent.change(screen.getByRole("textbox", { name: "发送给蕾缪乐的消息" }), {
      target: { value: "只在本地记录" },
    });
    fireEvent.click(screen.getByRole("button", { name: "发送" }));

    await waitFor(() => expect(host.releaseContext).toHaveBeenCalledWith(PREVIEW.consentId));
    expect(host.sendDialogue).not.toHaveBeenCalled();
  });
});
