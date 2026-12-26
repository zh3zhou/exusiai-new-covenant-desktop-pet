import {
  parseHostPetMachineEvent,
  parseHostTrayAction,
  validateDesktopContextSnapshot,
  type HostBridgeEvent,
} from "@apulupie/contracts";
import type {
  DialogueRequest,
  ForegroundContextPreview,
  DialogueRouting,
  ProviderModelOption,
  ProviderProfile,
  ProviderSnapshot,
  RuntimeStatus,
} from "../renderer/types";
import type { WanderHost } from "../application/wander";

export interface HostAdapter extends WanderHost {
  /** Native window expansion can lag the initial render of the speech card. */
  readonly nativeShell?: boolean;
  runtimeStatus(): Promise<RuntimeStatus>;
  providerSnapshot(): Promise<ProviderSnapshot>;
  saveProviderProfile(profile: ProviderProfile): Promise<ProviderSnapshot>;
  deleteProviderProfile(profileId: string): Promise<ProviderSnapshot>;
  setDialogueRouting(routing: DialogueRouting): Promise<ProviderSnapshot>;
  listProviderModels(profileId: string): Promise<ProviderModelOption[]>;
  probeProvider(profileId: string): Promise<ProviderSnapshot>;
  promptProviderCredential(profileId: string): Promise<ProviderSnapshot>;
  deleteProviderCredential(profileId: string): Promise<ProviderSnapshot>;
  systemLocked(): Promise<boolean>;
  setAlwaysOnTop(enabled: boolean): Promise<void>;
  setClickThrough(enabled: boolean): Promise<void>;
  setDialogueOpen(open: boolean): Promise<void>;
  showWhenReady(): Promise<void>;
  moveWindowBy(deltaX: number, deltaY: number): Promise<void>;
  hideWindow(): Promise<void>;
  quit?(): Promise<void>;
  sendDialogue(request: DialogueRequest): Promise<unknown>;
  getForegroundContext(): Promise<ForegroundContextPreview>;
  releaseContext(consentId: string): Promise<void>;
  subscribeEvents(handler: (event: HostBridgeEvent) => void): Promise<() => void>;
}

export interface ApulupieHostBridge extends HostAdapter {}

declare global {
  interface Window {
    __APULUPIE_HOST__?: ApulupieHostBridge;
    /** One-release compatibility shim for the private 0.3.0 browser harness. */
    __REMIEL_HOST__?: ApulupieHostBridge;
  }
}

async function tauriInvoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(command, args);
}

function simulatedContext(): ForegroundContextPreview {
  const collectedAt = new Date();
  return {
    foregroundProcess: "browser-preview",
    windowTitle: document.title || "阿噗噜派！ Desktop Pet",
    collectedAt: collectedAt.toISOString(),
    consentId: crypto.randomUUID(),
    excludedFields: ["password", "keyboard", "clipboard", "screenshot"],
    expiresAt: new Date(collectedAt.getTime() + 5 * 60_000).toISOString(),
    simulated: true,
  };
}

const browserAdapter: HostAdapter = {
  async runtimeStatus() {
    return { mode: "mock", connected: false, detail: "浏览器预览：未连接 Codex App Server" };
  },
  async providerSnapshot() {
    return {
      profiles: [],
      routing: { activeProfileId: "mock", formModelOverrides: {} },
      busy: false,
    };
  },
  async saveProviderProfile() {
    return this.providerSnapshot();
  },
  async deleteProviderProfile() {
    return this.providerSnapshot();
  },
  async setDialogueRouting(routing) {
    return { profiles: [], routing, busy: false };
  },
  async listProviderModels() {
    return [];
  },
  async probeProvider() {
    return this.providerSnapshot();
  },
  async promptProviderCredential() {
    return this.providerSnapshot();
  },
  async deleteProviderCredential() {
    return this.providerSnapshot();
  },
  async systemLocked() {
    return false;
  },
  async setAlwaysOnTop() {},
  async setClickThrough() {},
  async setDialogueOpen() {},
  async showWhenReady() {},
  async moveWindowBy() {},
  async beginWander() { return 0; },
  async stepWander() { return false; },
  async cancelWander() {},
  async hideWindow() {},
  async sendDialogue() {
    return null;
  },
  async getForegroundContext() {
    return simulatedContext();
  },
  async releaseContext() {},
  async subscribeEvents() {
    return () => undefined;
  },
};

const tauriAdapter: HostAdapter = {
  nativeShell: true,
  async runtimeStatus() {
    return tauriInvoke<RuntimeStatus>("get_runtime_status");
  },
  async providerSnapshot() {
    return tauriInvoke<ProviderSnapshot>("get_provider_snapshot");
  },
  async saveProviderProfile(profile) {
    return tauriInvoke<ProviderSnapshot>("save_provider_profile", { profile });
  },
  async deleteProviderProfile(profileId) {
    return tauriInvoke<ProviderSnapshot>("delete_provider_profile", { profileId });
  },
  async setDialogueRouting(routing) {
    return tauriInvoke<ProviderSnapshot>("set_dialogue_routing", { routing });
  },
  async listProviderModels(profileId) {
    return tauriInvoke<ProviderModelOption[]>("list_provider_models", { profileId });
  },
  async probeProvider(profileId) {
    return tauriInvoke<ProviderSnapshot>("probe_provider", { profileId });
  },
  async promptProviderCredential(profileId) {
    return tauriInvoke<ProviderSnapshot>("prompt_provider_credential", { profileId });
  },
  async deleteProviderCredential(profileId) {
    return tauriInvoke<ProviderSnapshot>("delete_provider_credential", { profileId });
  },
  async systemLocked() {
    return tauriInvoke<boolean>("get_system_locked");
  },
  async setAlwaysOnTop(enabled) {
    await tauriInvoke("set_always_on_top", { enabled });
  },
  async setClickThrough(enabled) {
    await tauriInvoke("set_click_through", { enabled });
  },
  async setDialogueOpen(open) {
    await tauriInvoke("set_dialogue_open", { open });
  },
  async showWhenReady() {
    await tauriInvoke("show_when_ready");
  },
  async moveWindowBy(deltaX, deltaY) {
    await tauriInvoke("move_window_by", { deltaX, deltaY });
  },
  async beginWander(direction, speed) {
    return tauriInvoke<number>("begin_wander", { direction, speed });
  },
  async stepWander(session) {
    return tauriInvoke<boolean>("step_wander", { session });
  },
  async cancelWander(session) {
    await tauriInvoke("cancel_wander", { session: session ?? null });
  },
  async hideWindow() {
    await tauriInvoke("hide_window");
  },
  async quit() {
    await tauriInvoke("quit_companion");
  },
  async sendDialogue(request) {
    return tauriInvoke<unknown>("send_dialogue", { request });
  },
  async getForegroundContext() {
    const candidate = await tauriInvoke<unknown>("get_foreground_context");
    const validation = validateDesktopContextSnapshot(candidate);
    if (!validation.ok) throw new Error(`Invalid desktop context: ${validation.errors.join(", ")}`);
    return validation.value;
  },
  async releaseContext(consentId) {
    await tauriInvoke("release_context", { consentId });
  },
  async subscribeEvents(handler) {
    const { listen } = await import("@tauri-apps/api/event");
    const unlistenDomain = await listen<unknown>("apulupie://domain-event", ({ payload }) => {
      const event = parseHostPetMachineEvent(payload);
      if (event) handler(event);
    });
    const unlistenTray = await listen<unknown>("apulupie://tray-action", ({ payload }) => {
      const event = parseHostTrayAction(payload);
      if (event) handler(event);
    });
    return () => {
      unlistenDomain();
      unlistenTray();
    };
  },
};

export function createHostAdapter(): HostAdapter {
  if (window.__APULUPIE_HOST__) return window.__APULUPIE_HOST__;
  if (window.__REMIEL_HOST__) return window.__REMIEL_HOST__;
  if (!("__TAURI_INTERNALS__" in window)) return browserAdapter;
  return tauriAdapter;
}
