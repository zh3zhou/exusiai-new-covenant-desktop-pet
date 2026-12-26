import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { HostAdapter } from "../adapters/host";
import { App } from "./App";

vi.mock("./PetStage", () => ({
  PetStage: ({
    onActivate,
    onPetting,
    onHoverStart,
    onHoverCancel,
    onReady,
    onDragStart,
    onDragMove,
    onDragEnd,
    presenceState,
    command,
    onAnimationComplete,
  }: {
    onActivate: () => void;
    onPetting: () => void;
    onHoverStart: () => void;
    onHoverCancel: () => void;
    onReady: () => void;
    onDragStart: (direction: "left" | "right") => void;
    onDragMove: (deltaX: number, deltaY: number, direction: "left" | "right") => void;
    onDragEnd: () => void;
    presenceState: string;
    command: { sequence: number };
    onAnimationComplete: (sequence: number) => void;
  }) => (
    <>
      <button
        type="button"
        data-presence-state={presenceState}
        onClick={onActivate}
        onDoubleClick={onPetting}
        onPointerEnter={onHoverStart}
        onLoad={onReady}
      >测试桌宠</button>
      <button type="button" onClick={() => onAnimationComplete(command.sequence)}>播放完成</button>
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
    beginWander: vi.fn(async () => 1),
    stepWander: vi.fn(async () => false),
    cancelWander: vi.fn(async () => undefined),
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
  vi.unstubAllGlobals();
  vi.useRealTimers();
  cleanup();
  delete window.__APULUPIE_HOST__;
  delete window.__REMIEL_HOST__;
  localStorage.clear();
});

describe("App pet-only shell", () => {
  it("keeps the pie pass local across three different forms and forgets it on restart", async () => {
    const host = bridge();
    window.__APULUPIE_HOST__ = host;
    const view = render(<App/>);
    await openDialogue();
    const click = (name:string) => fireEvent.click(screen.getByRole("button",{name}));
    const share = () => {
      click("分一块苹果派");
      click("播放完成");
    };
    share();
    click("幼年");
    share();
    expect(screen.getByText(/七小块/)).toBeTruthy();
    share();
    expect(screen.queryByText(/最后一块/)).toBeNull();
    click("苹果");
    share();
    expect(screen.getByText(/最后一块/)).toBeTruthy();
    expect(host.sendDialogue).not.toHaveBeenCalled();
    expect(host.runtimeStatus).not.toHaveBeenCalled();
    view.unmount();
    render(<App/>);
    await openDialogue();
    click("苹果");
    share();
    expect(screen.getByText("我可不是馅。")).toBeTruthy();
  });

  it("uses the current portrait only while chatting and never keeps the old one", async () => {
    window.__APULUPIE_HOST__ = bridge();
    const { container } = render(<App/>);
    const badge = () => container.querySelector(".identity .portrait");
    expect(badge()).toBeNull();
    await openDialogue();
    expect(badge()?.getAttribute("aria-hidden")).toBe("true");
    expect(badge()?.getAttribute("style")).toContain("exusiai-new-covenant");
    fireEvent.click(screen.getByRole("button",{name:"苹果"}));
    expect(badge()?.getAttribute("style")).toContain("apulupie/spritesheet.webp");
    expect(container.querySelectorAll(".identity .portrait")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button",{name:"收起对话"}));
    expect(badge()).toBeNull();
  });

  it("gives a private, quiet goodnight or a matching gesture instead of feigning Codex success", async () => {
    const host = bridge();
    window.__APULUPIE_HOST__ = host;
    render(<App />);
    await openDialogue();
    const pet = screen.getByRole("button", { name:"测试桌宠" });
    for (const [message, state] of [["晚安", "dozing"], ["先别打扰我","settled"], ["要吃苹果派","sharing"], ["击掌","playing"], ["抱抱","petting"]]) {
      fireEvent.change(screen.getByRole("textbox"), { target: { value: message } });
      fireEvent.click(screen.getByRole("button", {name:"发送"}));
      expect(pet.dataset.presenceState).toBe(state);
    }
    expect(host.sendDialogue).not.toHaveBeenCalled();
    expect(host.runtimeStatus).not.toHaveBeenCalled();
  });

  it("keeps separate in-memory drafts and drops a window grant before going click-through", async () => {
    let emit!: Parameters<HostAdapter["subscribeEvents"]>[0];
    const host = bridge({subscribeEvents:vi.fn(async handler => { emit = handler; return () => undefined; })});
    window.__APULUPIE_HOST__ = host;
    render(<App />);
    await openDialogue();
    fireEvent.change(screen.getByRole("textbox"), {target:{value:"draft_one"}});
    act(() => emit({type:"tray.form.select",form:"apple-remiel"}));
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("");
    fireEvent.change(screen.getByRole("textbox"), {target:{value:"draft_two"}});
    act(() => emit({type:"tray.form.select",form:"new-covenant-angel"}));
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("draft_one");
    fireEvent.click(screen.getByRole("button",{name:"读取窗口预览"}));
    fireEvent.click(await screen.findByRole("button",{name:"同意加入下一条消息"}));
    act(() => emit({type:"tray.clickThrough.changed",enabled:true}));
    expect(screen.queryByRole("textbox")).toBeNull();
    await waitFor(() => expect(host.releaseContext).toHaveBeenCalledWith(PREVIEW.consentId));
    act(() => emit({type:"tray.clickThrough.changed",enabled:false}));
    await openDialogue();
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("draft_one");
    expect(screen.queryByText(/已授权一次/)).toBeNull();
    expect(JSON.stringify(localStorage)).not.toContain("draft_");
  });

  it("does not reopen the bubble from a pending touch after the tray switches to pass-through", async () => {
    vi.useFakeTimers();
    let emit!: Parameters<HostAdapter["subscribeEvents"]>[0];
    const host = bridge({subscribeEvents:vi.fn(async handler => { emit = handler; return () => undefined; })});
    window.__APULUPIE_HOST__ = host;
    render(<App />);
    fireEvent.click(screen.getByRole("button", {name:"测试桌宠"}));
    act(() => emit({type:"tray.clickThrough.changed",enabled:true}));
    await act(async () => vi.advanceTimersByTimeAsync(500));
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(host.setDialogueOpen).not.toHaveBeenCalled();
  });

  it("waits for the chosen artwork and ignores a late or cancelled decode", async () => {
    const requests: Array<{ resolve:()=>void; reject:()=>void }> = [];
    vi.stubGlobal("Image", class {
      naturalWidth = 1536;
      naturalHeight = 2288;
      src = "";
      decode() { return new Promise<void>((resolve,reject)=>requests.push({resolve,reject})); }
    });
    window.__APULUPIE_HOST__ = bridge();
    render(<App />);
    await openDialogue();
    const select = (name:string) => fireEvent.click(screen.getByRole("button",{name}));
    const current = () => screen.getByRole("main").dataset.form;
    select("幼年");
    expect(current()).toBe("new-covenant-angel");
    expect(screen.getByRole("button",{name:"幼年"}).getAttribute("aria-busy")).toBe("true");
    select("苹果");
    await act(async () => requests[1]!.resolve());
    expect(current()).toBe("apple-remiel");
    await act(async () => requests[0]!.resolve());
    expect(current()).toBe("apple-remiel");
    select("幼年");
    select("苹果");
    await act(async () => requests[2]!.resolve());
    expect(current()).toBe("apple-remiel");
    select("新约");
    select("锁定形态");
    await act(async () => requests[3]!.resolve());
    expect(current()).toBe("apple-remiel");
    select("解锁形态");
    select("新约");
    await act(async () => requests[4]!.reject());
    expect(current()).toBe("apple-remiel");
    expect(screen.getByRole("alert").textContent).toContain("保留");
    expect(screen.getByRole("button",{name:"新约"}).getAttribute("aria-busy")).not.toBe("true");
  });

  it("completes the pocket story from a real action chip without a provider", async () => {
    const host = bridge();
    window.__APULUPIE_HOST__ = host;
    render(<App />);
    await openDialogue();
    fireEvent.click(screen.getByRole("button",{name:"幼年"}));
    fireEvent.click(screen.getByRole("button",{name:"一起想点子"}));
    fireEvent.click(screen.getByRole("button",{name:"带风去屋顶"}));
    expect(screen.getByText(/帆船/)).toBeTruthy();
    expect(host.sendDialogue).not.toHaveBeenCalled();
    expect(screen.getByRole("button",{name:"测试桌宠"}).dataset.presenceState).toBe("hovering");
  });

  it("makes exit a deliberate, native-only choice and never equates it with folding chat", async () => {
    const quit = vi.fn(async () => undefined);
    window.__APULUPIE_HOST__ = bridge({nativeShell:true, quit});
    render(<App/>);
    await openDialogue();
    const click = (name:string) => fireEvent.click(screen.getByRole("button", {name}));
    click("陪伴偏好");
    click("退出桌宠");
    expect(quit).not.toHaveBeenCalled();
    expect(screen.getByText(/未发送的草稿/)).toBeTruthy();
    click("继续陪我");
    click("收起对话");
    expect(quit).not.toHaveBeenCalled();
    await openDialogue();
    click("陪伴偏好");
    click("退出桌宠");
    click("确认退出");
    expect(quit).toHaveBeenCalledTimes(1);
  });

  it("preserves the native stage during the small-viewport part of an open transition", async () => {
    const host = bridge({ setDialogueOpen: vi.fn(() => new Promise<void>(() => {})) });
    window.__APULUPIE_HOST__ = { ...host, nativeShell: true };
    render(<App />);
    const pet = screen.getByRole("button", { name: "测试桌宠" });
    await openDialogue();
    expect(screen.getByRole("main").dataset.surface).toBe("native");
    expect(screen.getByRole("button", { name: "测试桌宠" })).toBe(pet);
  });
  it("pets locally without opening chat, consumes one gesture and stays offline", async () => {
    const host = bridge();
    window.__APULUPIE_HOST__ = host;
    render(<App />);
    const pet = screen.getByRole("button",{name:"测试桌宠"});
    fireEvent.doubleClick(pet);
    expect(pet.getAttribute("data-presence-state")).toBe("petting");
    expect(host.setDialogueOpen).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button",{name:"播放完成"}));
    await openDialogue();
    fireEvent.click(screen.getByRole("button",{name:"分一块苹果派"}));
    expect(pet.getAttribute("data-presence-state")).toBe("sharing");
    expect(host.sendDialogue).not.toHaveBeenCalled();
    expect(host.runtimeStatus).not.toHaveBeenCalled();
  });
  it("keeps the editor in front, respects composition and takes custom focus settings", async () => {
    window.__APULUPIE_HOST__ = bridge();
    render(<App />);
    await openDialogue();
    fireEvent.keyDown(document,{key:"Escape",isComposing:true});
    expect(screen.getByRole("textbox")).toBeTruthy();
    expect(screen.queryByLabelText("专注分钟")).toBeNull();
    fireEvent.click(screen.getByRole("button",{name:"专注计时"}));
    fireEvent.change(screen.getByLabelText("专注分钟"),{target:{value:"7"}});
    expect(screen.getByRole("button",{name:"开始 7/5"})).toBeTruthy();
  });
  it("does not retain a latent celebration after duplicate completion notifications", async () => {
    let emit!: Parameters<HostAdapter["subscribeEvents"]>[0];
    window.__APULUPIE_HOST__ = bridge({ subscribeEvents: vi.fn(async (handler) => { emit = handler; return () => undefined; }) });
    render(<App />);
    await waitFor(() => expect(emit).toBeDefined());
    act(() => emit({ type: "codex.turn.started" }));
    act(() => emit({ type: "codex.turn.completed", status: "completed" }));
    fireEvent.click(screen.getByRole("button", { name: "播放完成" }));
    act(() => emit({ type: "codex.turn.completed", status: "completed" }));
    expect(screen.getByRole("button", { name: "测试桌宠" }).getAttribute("data-presence-state")).toBe("settled");
    await openDialogue();
    fireEvent.click(screen.getByRole("button", { name: "播放完成" }));
  });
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
    expect(pet.getAttribute("data-presence-state")).toBe("hovering");
    fireEvent.click(screen.getByRole("button", { name: "播放完成" }));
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

  it("folds and unfolds the chat 200 times without duplicate IPC, reconnecting or exiting", async () => {
    vi.useFakeTimers();
    const stop = vi.fn();
    const host = bridge({subscribeEvents: vi.fn(async () => stop)});
    const resize = vi.mocked(host.setDialogueOpen);
    window.__APULUPIE_HOST__ = host;
    const view = render(<App />);
    await act(async () => {});
    const pet = screen.getByText("测试桌宠");
    for (let round = 0; round < 200; round++) {
      fireEvent.click(pet);
      await act(async () => { vi.advanceTimersByTime(170); });
      const fold = view.container.querySelector<HTMLElement>('[aria-label="收起对话"]');
      expect(fold).toBeTruthy();
      if (round % 2 === 0) fireEvent.click(fold!);
      else fireEvent.keyDown(document, { key: "Escape" });
      await act(async () => {});
      expect(view.container.querySelector("textarea")).toBeNull();
      expect(resize.mock.calls.slice(-2)).toEqual([[true], [false]]);
    }
    expect(resize).toHaveBeenCalledTimes(400);
    expect(host.runtimeStatus).not.toHaveBeenCalled();
    expect(host.sendDialogue).not.toHaveBeenCalled();
    expect(host.subscribeEvents).toHaveBeenCalledTimes(1);
    expect(stop).not.toHaveBeenCalled();
    view.unmount();
    expect(stop).toHaveBeenCalledTimes(1);
  }, 60_000);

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
  it("discards a late preview after closing without revealing it on reopening", async () => {
    let finish!: (context: typeof PREVIEW) => void;
    const host = bridge({getForegroundContext:()=>new Promise(resolve=>{finish=resolve;})});
    window.__APULUPIE_HOST__ = host;
    render(<App />);
    await openDialogue();
    fireEvent.click(screen.getByRole("button",{name:"读取窗口预览"}));
    fireEvent.keyDown(document,{key:"Escape"});
    await act(async()=>finish(PREVIEW));
    expect(host.releaseContext).toHaveBeenCalledWith(PREVIEW.consentId);
    expect(screen.queryByRole("dialog")).toBeNull();
    await openDialogue();
    expect(screen.queryByText(PREVIEW.windowTitle)).toBeNull();
  });
  it("handles Escape at the preview before the dialogue", async () => {
    const host = bridge();
    window.__APULUPIE_HOST__ = host;
    render(<App />);
    await openDialogue();
    fireEvent.click(screen.getByRole("button",{name:"读取窗口预览"}));
    await screen.findByRole("dialog");
    fireEvent.keyDown(document,{key:"Escape"});
    expect(host.releaseContext).toHaveBeenCalledWith(PREVIEW.consentId);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("textbox")).toBeTruthy();
  });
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
