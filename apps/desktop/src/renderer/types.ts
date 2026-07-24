import type { ActivityState, DesktopContextSnapshot, PetForm } from "@apulupie/contracts";

export type FormId = PetForm;
export type ActivityId = ActivityState;
export type ForegroundContextPreview = DesktopContextSnapshot;

export interface DialogueRequest {
  form: FormId;
  text: string;
  context?: ForegroundContextPreview;
}

export interface RuntimeStatus {
  mode: "codex" | "openai" | "compatible" | "mock";
  connected: boolean;
  modelLabel?: string;
  detail?: string;
}

export type ProviderKind = "codex-app-server" | "openai-responses" | "openai-compatible";
export type ProviderProtocol = "responses" | "chat-completions" | "auto";

export interface ProviderProbeResult {
  ok: boolean;
  detail: string;
  resolvedProtocol?: ProviderProtocol;
  checkedAt: string;
}

export interface ProviderProfile {
  id: string;
  displayName: string;
  kind: ProviderKind;
  endpoint?: string;
  protocol: ProviderProtocol;
  enabled: boolean;
  credentialState: "missing" | "present";
  lastProbeResult?: ProviderProbeResult;
}

export interface DialogueRouting {
  activeProfileId: string;
  defaultModelId?: string;
  formModelOverrides: Partial<Record<FormId, string>>;
}

export interface ProviderSnapshot {
  profiles: ProviderProfile[];
  routing: DialogueRouting;
  busy: boolean;
}

export interface ProviderModelOption {
  id: string;
  label: string;
  isDefault: boolean;
}
